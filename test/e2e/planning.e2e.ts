// Walks through the planner in Chrome at phone width: on spreadsheets with invented dishes. A site on this
// computer answers for Teletál; nothing here contacts the real one. Run with `npm run test:e2e`. Set TALVALOGATO_CHROME to
// use a browser other than the installed Chrome.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { addDays, isoWeek, todayInBudapest } from '../../src/core/weeks.ts';
import { inventedSpreadsheet, workbook } from '../invented-menu.ts';
import { startInventedTeletal, type InventedTeletal } from '../invented-teletal.ts';

// Another port lets two runs, each on some of the tests, go at the same time.
const port = Number(process.env.TALVALOGATO_TEST_PORT ?? 4198);
const base = `http://127.0.0.1:${port}/`;
const screenshots = new URL('./screenshots/', import.meta.url).pathname;
let server: ChildProcess;
let browser: Browser;
let teletal: InventedTeletal;
let detailsFolder: string;

/** The week `offset` weeks from now. */
const weekFromNow = (offset: number) => isoWeek(addDays(todayInBudapest(), offset * 7));

before(async () => {
  teletal = await startInventedTeletal();
  detailsFolder = await mkdtemp(join(tmpdir(), 'talvalogato-e2e-'));
  server = await startServer(port);
  await mkdir(screenshots, { recursive: true });
  const executablePath = process.env.TALVALOGATO_CHROME;
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
});

/** Starts the app's server and waits until it answers. */
async function startServer(serverPort: number): Promise<ChildProcess> {
  const started = spawn(process.execPath, ['scripts/serve.mjs'], {
    env: {
      ...process.env,
      TALVALOGATO_PORT: String(serverPort),
      TALVALOGATO_TELETAL: teletal.url,
      TALVALOGATO_DETAILS_DIR: detailsFolder,
    },
    stdio: 'ignore',
  });
  for (let attempt = 0; attempt < 100; attempt++) {
    const response = await fetch(`http://127.0.0.1:${serverPort}/`).catch(() => null);
    if (response?.ok) break;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  return started;
}

after(async () => {
  await browser?.close();
  server?.kill();
  teletal?.close();
  if (detailsFolder) await rm(detailsFolder, { recursive: true, force: true });
});

/** Opens the app in a browser of its own, with the next two weeks' spreadsheets opened unless `empty` is set. */
async function openPlanner({ empty = false, userAgent = undefined as string | undefined } = {}): Promise<{
  page: Page;
  errors: string[];
}> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'hu-HU',
    timezoneId: 'Europe/Budapest',
    ...(userAgent ? { userAgent, hasTouch: true } : {}),
  });
  await context.route('https://www.teletal.hu/**', route => route.fulfill({ path: 'public/meal-placeholder-main.webp' }));
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(base);
  await page.locator('.menu-file').waitFor();
  // The week opened last is the one shown.
  if (!empty) for (const offset of [2, 1]) await openSpreadsheet(page, weekFromNow(offset));
  return { page, errors };
}

async function openSpreadsheet(page: Page, week: string) {
  const { name, data } = inventedSpreadsheet(week);
  await chooseFile(page, name, data);
  await page.locator('.menu-updated').waitFor();
  await page.waitForFunction(week => document.querySelector<HTMLSelectElement>('#week')?.value === week, week);
}
const chooseFile = (page: Page, name: string, data: ArrayBuffer) =>
  page.locator('.menu-file input').setInputFiles({ name, mimeType: 'application/vnd.ms-excel', buffer: Buffer.from(data) });

const waitForWeek = (page: Page) =>
  page.waitForFunction(() => !document.querySelector<HTMLButtonElement>('.step-bar button.primary')?.disabled, null, {
    timeout: 30_000,
  });
const waitForDeck = (page: Page) => page.locator('.swipe-card, .placeholder-card').first().waitFor();
const currentDay = (page: Page) => page.locator('.week-progress [aria-current="step"]').getAttribute('aria-label');

/** Moves on with Következő nap and waits until the day strip shows the next day. */
async function nextDay(page: Page) {
  const day = (await currentDay(page))?.split(',')[0] ?? '';
  await page.locator('.step-bar').getByRole('button', { name: 'Következő nap' }).click();
  await page.waitForFunction(
    before => !document.querySelector('.week-progress [aria-current]')?.getAttribute('aria-label')?.startsWith(before),
    day,
  );
}

/** Adds empty rows to the day's tray with its add buttons. */
async function addRows(page: Page, ...rows: string[]) {
  for (const row of rows) await page.locator('.tray-add').getByRole('button', { name: row, exact: true }).click();
}

/**
 * Adds a Teletál menü row, picks the top set menu of its deck, and moves on to the next day when there is one, which saves
 * the day; on the last day, leaving it later saves it. Or only moves on, leaving the day without a decision.
 */
async function decide(page: Page, decision: 'Kiválasztom' | 'Következő nap') {
  if (decision === 'Következő nap') return nextDay(page);
  const day = (await currentDay(page))?.split(',')[0] ?? '';
  await addRows(page, 'Teletál menü');
  await page.locator('.tray-row button', { hasText: 'Teletál menü' }).first().click();
  await waitForDeck(page);
  await page.getByRole('button', { name: 'Kiválasztom' }).click();
  await page.locator('.custom-summary', { hasText: 'Teletál menü' }).waitFor();
  if ((await page.locator('.step-bar').getByRole('button', { name: 'Következő nap' }).count()) === 0) return;
  await nextDay(page);
  await page.locator(`.week-progress button[aria-label="${day}, étel kiválasztva"]`).waitFor({ timeout: 5_000 });
}

test('a whole week across both decks reaches the overview and the cart link', async () => {
  const { page, errors } = await openPlanner();
  await page.screenshot({ path: `${screenshots}week.png`, fullPage: true });
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();
  const days = await page.locator('.week-progress button:not(:disabled)').count();
  assert.ok(days > 0, 'the week has orderable days');
  await page.screenshot({ path: `${screenshots}tray-empty.png`, fullPage: true });

  for (let index = 0; index < days; index++) {
    if (index === 1) await decide(page, 'Következő nap');
    else await decide(page, 'Kiválasztom');
    if (index === 0) await page.screenshot({ path: `${screenshots}deck.png`, fullPage: true });
  }

  await page.locator('.step-progress').getByRole('button', { name: 'Áttekintés' }).click();
  await page.locator('.review').waitFor();
  assert.equal(await page.locator('.review-row').count(), days);
  assert.equal(await page.locator('.review-row', { hasText: 'Nincs választás' }).count(), 1);
  await page.screenshot({ path: `${screenshots}overview.png`, fullPage: true });
  await page.getByRole('button', { name: 'Kosárhoz adás' }).click();
  const link = page.locator('dialog[open] a.button.primary');
  await link.waitFor({ timeout: 30_000 });
  const encoded = (await link.getAttribute('href'))!.split('#talvalogato=')[1]!;
  const lines: [number, string, number][] = JSON.parse(Buffer.from(encoded, 'base64url').toString()).lines;
  assert.ok(lines.length > 0);
  for (const [day, code] of lines) {
    if (['Z10', 'Z11', 'IRN'].includes(code)) assert.ok(day >= 6, `${code} on a weekend uses the weekend line`);
  }
  await page.screenshot({ path: `${screenshots}cart.png`, fullPage: true });
  // Desktop Chrome on Linux has no share sheet, so the link is copied instead.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await page.getByRole('button', { name: 'Link küldése' }).click();
  await page.locator('dialog[open] [role=status]', { hasText: 'Link kimásolva' }).waitFor();
  await page.screenshot({ path: `${screenshots}cart-share.png` });
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await link.getAttribute('href'));
  assert.deepEqual(errors, []);
});

test('a card touched on its way out still counts, and two fingers decide nothing', async () => {
  const { page, errors } = await openPlanner();
  await waitForWeek(page);
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();
  await addRows(page, 'Leves');
  await page.locator('.tray-row button', { hasText: 'Leves' }).first().click();
  const card = page.locator('.swipe-card');
  const box = (await card.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  const session = await page.context().newCDPSession(page);
  const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', ...fingers: number[]) => {
    await session.send('Input.dispatchTouchEvent', { type, touchPoints: fingers.map((x, id) => ({ x, y, id })) });
    await page.waitForTimeout(40); // the card moves once a frame
  };
  await touch('touchStart', x);
  await touch('touchMove', x + 60);
  await touch('touchMove', x + 120);
  await page.locator('.swipe-intent').waitFor();
  await touch('touchStart', x + 120, x - 40);
  await touch('touchMove', x + 160, x - 80);
  await touch('touchEnd');
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.swipe-intent').count(), 0);
  assert.ok(Math.abs((await card.boundingBox())!.x - box.x) < 1, 'the card came back');

  await page.keyboard.press('ArrowRight');
  await page.mouse.move(x, y);
  await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.swipe-card')!).opacity) < 1);
  await page.mouse.down();
  await page.mouse.up();
  await page.locator('.custom-summary', { hasText: 'Leves' }).waitFor({ timeout: 5_000 });
  assert.deepEqual(errors, []);
  await page.context().close();
});

test('settings, editing from the overview, resuming, and a second week planned alongside', async () => {
  const { page, errors } = await openPlanner();
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();
  const firstDay = (await currentDay(page))?.split(',')[0] ?? '';
  await decide(page, 'Kiválasztom');

  await page.getByRole('button', { name: 'Beállítások' }).click();
  // The lunch menu just picked, one of four codes, is excluded.
  await page.getByLabel('Teletál-kódok szűrése').check();
  await page.getByRole('checkbox', { name: 'Menük' }).uncheck();
  await page.screenshot({ path: `${screenshots}settings.png`, fullPage: true });
  await page.getByRole('button', { name: 'Mentés' }).click();
  await page.locator('dialog[open]').waitFor({ state: 'detached' });
  await page.locator('.step-progress').getByRole('button', { name: 'Áttekintés' }).click();
  await page.locator('.review').waitFor();
  assert.match(await page.locator('.review-row').first().innerText(), /Kizárt Teletál-kód/);

  await page.locator('.review-row').first().click();
  assert.ok((await currentDay(page))?.startsWith(firstDay));
  // Editing opens the day's tray with its set menu.
  await page.getByRole('button', { name: 'Nap szerkesztése' }).click();
  await page.locator('.custom-summary', { hasText: 'Teletál menü' }).waitFor();

  await page.reload();
  await waitForWeek(page);
  assert.equal(await page.locator('.step-bar').getByRole('button', { name: 'Újrakezdés' }).count(), 1);
  await page.getByRole('button', { name: 'Folytatás' }).click();
  assert.match((await currentDay(page)) ?? '', /étel kiválasztva/);

  await page.getByRole('button', { name: 'Hét', exact: true }).click();
  const weeks = await page
    .locator('#week option')
    .evaluateAll(options => options.map(option => (option as HTMLOptionElement).value));
  if (weeks.length > 1) {
    await page.locator('#week').selectOption(weeks[1]!);
    await waitForWeek(page);
    // Another week starts its own plan; the first week keeps its progress.
    await page.getByRole('button', { name: 'Válogatás indítása' }).click();
    assert.equal(await page.locator('dialog[open]').count(), 0);
    await page.locator('.custom-step').waitFor();
    await page.locator('.step-progress').getByRole('button', { name: 'Hét' }).click();
    await page.locator('#week').selectOption(weeks[0]!);
    await waitForWeek(page);
    await page.getByRole('button', { name: 'Folytatás' }).click();
    assert.match((await currentDay(page)) ?? '', /étel kiválasztva/);
  }
  assert.deepEqual(errors, []);
});

/** Opens a core course from the day's tray, picks its top dish in the deck, and waits for the tray again. */
async function pickFromOverview(page: Page, component: string) {
  await page.locator('.custom-summary button', { hasText: component }).first().click();
  await waitForDeck(page);
  await page.getByRole('button', { name: 'Kiválasztom' }).click();
  await page.locator('.custom-summary').waitFor();
}

/** Adds an extra's empty row, opens it, taps the first dish of its list, and waits for the tray again. */
async function addExtra(page: Page, extra: string) {
  await page.locator('.tray-add').getByRole('button', { name: extra }).click();
  await page.locator('.tray-row button', { hasText: extra }).first().click();
  await page.locator('.extra-list button').first().click();
  await page.locator('.custom-summary').waitFor();
}

test('a set menu with an extra, a day built course by course with a removed row, and an edit', async () => {
  const { page, errors } = await openPlanner();
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();

  // The day opens on an empty tray; a set menu goes onto it, and an extra joins it from a list.
  assert.equal(await page.locator('.custom-summary').count(), 0);
  await addRows(page, 'Teletál menü');
  await page.locator('.tray-row button', { hasText: 'Teletál menü' }).first().click();
  await waitForDeck(page);
  await page.getByRole('button', { name: 'Kiválasztom' }).click();
  await page.locator('.custom-summary', { hasText: 'Teletál menü' }).waitFor();
  await addRows(page, 'Reggeli');
  assert.match(await page.locator('.tray-row').first().innerText(), /Reggeli/, 'breakfast comes first');
  await page.getByRole('button', { name: 'Reggeli eltávolítása' }).click();
  await page.locator('.tray-add').getByRole('button', { name: 'Savanyúság' }).click();
  await page.locator('.tray-row button', { hasText: 'Savanyúság' }).first().click();
  await page.locator('.extra-list').waitFor();
  await page.screenshot({ path: `${screenshots}tray-extra-list.png`, fullPage: true });
  await page.locator('.extra-list button').first().click();
  await page.locator('.custom-summary', { hasText: 'Savanyúság' }).waitFor();
  // Two portions of the pickle: its row's stepper, then the total and the finished day count both.
  const pickleRow = page.locator('.tray-row', { hasText: 'Savanyúság' });
  const totalBefore = await page.locator('.custom-total strong').innerText();
  await pickleRow.getByRole('button', { name: 'Eggyel több adag' }).click();
  await pickleRow.locator('output', { hasText: '2' }).waitFor();
  assert.notEqual(await page.locator('.custom-total strong').innerText(), totalBefore, 'the total counts both portions');
  await page.screenshot({ path: `${screenshots}tray-menu.png`, fullPage: true });
  const firstDay = (await currentDay(page))?.split(',')[0] ?? '';
  await page.getByRole('button', { name: 'Kész', exact: true }).click();
  await page.getByRole('button', { name: 'Nap szerkesztése' }).waitFor();
  assert.ok((await currentDay(page))?.startsWith(`${firstDay}, étel kiválasztva`), 'Kész saves and stays on the day');
  assert.match(await page.locator('.meal-card h2').innerText(), /kiegészítőkkel/);
  assert.match(await page.locator('.meal-card .course-list').innerText(), /2 × /);
  await nextDay(page);

  // Course by course: soup and main rows are added, an extra too, and the soup row is emptied and removed. Going to
  // the overview without Kész saves the day.
  await addRows(page, 'Leves', 'Főétel');
  assert.equal(await page.locator('.custom-summary .custom-empty').count(), 2);
  assert.equal(await page.getByRole('button', { name: 'Kész', exact: true }).isDisabled(), true);
  await pickFromOverview(page, 'Leves');
  await pickFromOverview(page, 'Főétel');
  await addExtra(page, 'Desszert');
  // A filled row is emptied first, and an empty row can be removed.
  await page.getByRole('button', { name: 'Leves ürítése' }).click();
  assert.equal(await page.locator('.tray-row').count(), 3, 'the emptied soup row stays');
  await page.getByRole('button', { name: 'Leves eltávolítása' }).click();
  assert.equal(await page.locator('.tray-row').count(), 2, 'main and dessert');
  await page.screenshot({ path: `${screenshots}tray-courses.png`, fullPage: true });

  await page.locator('.step-progress').getByRole('button', { name: 'Áttekintés' }).click();
  await page.locator('.review').waitFor();
  const withExtra = page.locator('.review-row', { hasText: 'kiegészítőkkel' });
  // The set menu's courses each get a line, like a day of only a set menu, then the pickle.
  const extraItems = await withExtra.locator('.review-item').allInnerTexts();
  assert.ok(extraItems.length >= 3, 'the set menu courses and the pickle');
  assert.ok(
    extraItems.every(item => !item.includes(' / ')),
    'no courses joined on one line',
  );
  const custom = page.locator('.review-row', { hasText: 'Saját menü' });
  assert.equal(await custom.locator('.review-item').count(), 2, 'main and dessert');

  // Editing swaps the main, and leaving the day saves it.
  await custom.click();
  await page.getByRole('button', { name: 'Nap szerkesztése' }).click();
  const mainBefore = await page.locator('.custom-summary button', { hasText: 'Főétel' }).first().innerText();
  await page.locator('.custom-summary button', { hasText: 'Főétel' }).first().click();
  await waitForDeck(page);
  await page.getByRole('button', { name: 'Passz' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Kiválasztom' }).click();
  await page.locator('.custom-summary').waitFor();
  assert.notEqual(await page.locator('.custom-summary button', { hasText: 'Főétel' }).first().innerText(), mainBefore);

  await page.locator('.step-progress').getByRole('button', { name: 'Áttekintés' }).click();
  await page.getByRole('button', { name: 'Kosárhoz adás' }).click();
  const link = page.locator('dialog[open] a.button.primary');
  await link.waitFor({ timeout: 30_000 });
  const encoded = (await link.getAttribute('href'))!.split('#talvalogato=')[1]!;
  const cartLinks: [number, string, number][] = JSON.parse(Buffer.from(encoded, 'base64url').toString()).lines;
  assert.equal(cartLinks.length, 4, 'a set menu and three dishes');
  assert.deepEqual(cartLinks.map(([, , quantity]) => quantity).sort(), [1, 1, 1, 2], 'the pickle goes to the cart twice');
  assert.deepEqual(errors, []);
});

test('a weekly spending limit shows what is left, hides what does not fit, and still lets the week go to the cart', async () => {
  const { page, errors } = await openPlanner();
  const text = async (selector: string) => (await page.locator(selector).innerText()).replace(/\s/g, '');
  await page.getByRole('button', { name: 'Beállítások' }).click();
  await page.getByLabel('Heti költségkeret').check();
  // Every invented soup costs at least 850 Ft and every main at least 1,690 Ft, so no main fits next to a soup.
  await page.locator('#weekly-budget').fill('2500');
  await page.getByRole('button', { name: 'Mentés' }).click();
  await page.locator('dialog[open]').waitFor({ state: 'detached' });
  assert.match(await text('.filter-summary'), /hetiköltségkeret/);
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();
  assert.match(await text('.week-spending'), /^Eddig0Ft·még2500Ftahetikeretből$/);

  await addRows(page, 'Leves', 'Főétel');
  await pickFromOverview(page, 'Leves');
  await page.locator('.custom-summary button', { hasText: 'Főétel' }).first().click();
  await waitForDeck(page);
  await page.getByRole('heading', { name: 'Nincs a keretbe férő választás' }).waitFor();
  assert.match(await text('.placeholder-card'), /hetiköltségkeretedből/);
  await page.getByRole('button', { name: 'Mutasd a kereten felülieket is' }).click();
  await waitForDeck(page);
  assert.equal(await page.locator('.swipe-card .price-badge.over-target').count(), 1);
  await page.screenshot({ path: `${screenshots}spending-deck.png`, fullPage: true });
  await page.getByRole('button', { name: 'Kiválasztom' }).click();
  await page.locator('.custom-summary').waitFor();
  assert.match(await text('.week-spending'), /Ft-talahetikeretfelett$/);

  await page.locator('.step-progress').getByRole('button', { name: 'Áttekintés' }).click();
  await page.locator('.review').waitFor();
  assert.match(await text('.review-spending'), /hetiköltségkereted\(2500Ft\)felettvagy/);
  await page.screenshot({ path: `${screenshots}spending-overview.png`, fullPage: true });
  assert.equal(await page.getByRole('button', { name: 'Kosárhoz adás' }).isDisabled(), false);
  assert.deepEqual(errors, []);
});

test('an idea fills soup and main, and a kept idea stays on the tray', async () => {
  const { page, errors } = await openPlanner();
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();

  await addRows(page, 'Leves', 'Főétel');
  await page.getByRole('button', { name: 'Dobj egy ötletet' }).click();
  const card = page.locator('.swipe-card');
  await card.waitFor();
  assert.match(await card.innerText(), /Ötlet a napodhoz/);
  assert.equal(await card.locator('.course-list li').count(), 2, 'soup and main');
  await page.screenshot({ path: `${screenshots}generated.png`, fullPage: true });

  // Each rejected menu is replaced by another one.
  const menus = new Set<string>();
  for (let round = 0; round < 4; round++) {
    const text = (await card.locator('.course-list').textContent()) ?? '';
    menus.add(text);
    await page.getByRole('button', { name: 'Másikat kérek' }).click();
    await page.waitForFunction(before => document.querySelector('.swipe-card .course-list')?.textContent !== before, text);
  }
  assert.equal(menus.size, 4);

  // Vissza returns to the empty tray; a new idea and Kiválasztom keep it on the tray, where an extra can join.
  await page.locator('.step-bar').getByRole('button', { name: 'Vissza' }).click();
  assert.equal(await page.locator('.custom-summary .custom-empty').count(), 2);
  await page.getByRole('button', { name: 'Dobj egy ötletet' }).click();
  await card.waitFor();
  const accepted = await card.locator('.course-list').innerText();
  await page.getByRole('button', { name: 'Kiválasztom' }).click();
  await page.locator('.custom-summary').waitFor();
  assert.equal(await page.locator('.tray-row').count(), 2);
  await addExtra(page, 'Ital');
  await page.locator('.step-progress').getByRole('button', { name: 'Áttekintés' }).click();
  const row = page.locator('.review-row', { hasText: 'Saját menü' });
  await row.waitFor();
  assert.equal(await row.locator('.review-item').count(), 3);
  for (const line of accepted.split('\n').filter(part => /^[A-Z0-9]+$/.test(part.trim()))) {
    assert.match(await row.innerText(), new RegExp(line.trim()));
  }
  await page.screenshot({ path: `${screenshots}generated-overview.png`, fullPage: true });
  assert.deepEqual(errors, []);
});

test('a card links to its line on Teletál, and ordering reminds to check allergens', async () => {
  const { page, errors } = await openPlanner();
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();
  await addRows(page, 'Főétel');
  await page.locator('.custom-summary button', { hasText: 'Főétel' }).first().click();
  await waitForDeck(page);
  const card = page.locator('.meal-card').first();
  await card.locator('.meal-ingredients').waitFor();
  assert.match(await card.locator('.meal-allergens').innerText(), /^Allergének a Teletál szerint: (?!nincs adat|betöltés)/);
  await card.locator('.meal-ingredients summary').click();
  const teletal = card.getByRole('link', { name: /Ellenőrzés a Teletálon/ });
  assert.match((await teletal.getAttribute('href'))!, /^https:\/\/www\.teletal\.hu\/etlap\/\d+#V?F\d_\d$/);
  await page.screenshot({ path: `${screenshots}card.png`, fullPage: true });
  await page.getByRole('button', { name: 'Kiválasztom' }).click();
  await page.locator('.custom-summary').waitFor();

  // Before ordering, the overview and the cart dialog both ask to check the allergens and prices on Teletál.
  await page.locator('.step-progress').getByRole('button', { name: 'Áttekintés' }).click();
  await page.locator('.review .order-reminder', { hasText: 'allergénjeit és árait' }).waitFor();
  await page.getByRole('button', { name: 'Kosárhoz adás' }).click();
  const reminder = page.locator('dialog[open] .order-reminder');
  await reminder.waitFor({ timeout: 30_000 });
  const openMenu = page.locator('dialog[open] a.button.primary');
  assert.ok((await reminder.boundingBox())!.y < (await openMenu.boundingBox())!.y, 'the reminder sits above the cart button');
  assert.deepEqual(errors, []);
});

test('details load for the card on screen and the next three, and a failed dish can be picked or asked for again', async () => {
  const { page, errors } = await openPlanner();
  const week = weekFromNow(3);
  await openSpreadsheet(page, week);
  await page.getByRole('button', { name: 'Válogatás indítása' }).click();
  await addRows(page, 'Főétel');
  const before = teletal.requests.length;
  const requests = () => teletal.requests.slice(before);
  const until = async (count: number) => {
    for (let attempt = 0; attempt < 50 && requests().length < count; attempt++) await page.waitForTimeout(50);
    // Long enough for one more request to show up.
    await page.waitForTimeout(250);
    assert.equal(requests().length, count, requests().join(' '));
  };

  const answers = Promise.withResolvers<void>();
  teletal.hold = answers.promise;
  teletal.failing.add('F2');
  await page.locator('.custom-summary button', { hasText: 'Főétel' }).first().click();
  const card = page.locator('.meal-card').first();
  await card.getByText('Részletek betöltése…').waitFor();
  await page.screenshot({ path: `${screenshots}card-loading.png`, fullPage: true });
  await until(1);
  // Leaving the deck drops the cards that have not been requested yet.
  await page.locator('.step-bar').getByRole('button', { name: 'Vissza' }).click();
  teletal.hold = null;
  answers.resolve();
  await until(1);
  await page.locator('.custom-summary button', { hasText: 'Főétel' }).first().click();
  await until(4);
  assert.deepEqual(
    requests(),
    ['F1', 'F2', 'F3', 'F4'].map(code => `${week}/1:${code}`),
  );
  assert.equal(teletal.mostAtOnce, 1);
  assert.match(await card.locator('.calorie-badge').innerText(), /^[\d,\s]+kcal$/);
  assert.equal(await card.locator('img:not(.course-placeholder)').count(), 1, 'the photo has replaced the drawing');

  // The next card's dish failed; it can be picked without its details, and the day says that its calories are incomplete.
  await page.getByRole('button', { name: 'Passz' }).click();
  await card.getByText('A részletek nem töltődtek be.').waitFor();
  await page.screenshot({ path: `${screenshots}card-failed.png`, fullPage: true });
  await until(5);
  await page.getByRole('button', { name: 'Kiválasztom' }).click();
  await addRows(page, 'Leves');
  await pickFromOverview(page, 'Leves');
  await page.locator('.day-calories', { hasText: 'legalább' }).waitFor();
  const dayCalories = async () =>
    Number(/[\d,]+/.exec((await page.locator('.day-calories').innerText()).replace(/\s/g, ''))![0].replace(',', '.'));
  const soupOnly = await dayCalories();
  teletal.failing.clear();
  await page.getByRole('button', { name: 'Újra', exact: true }).click();
  await page.locator('.day-calories', { hasText: /^Ma \d+/ }).waitFor();
  assert.ok((await dayCalories()) > soupOnly, 'the main course is added to the soup');
  assert.equal(await page.locator('.details-status').count(), 0);

  // The plan keeps the details of its dishes.
  await page.reload();
  await page.locator('#week').selectOption(week);
  const total = teletal.requests.length;
  await page.getByRole('button', { name: 'Folytatás' }).click();
  await page.locator('.day-calories', { hasText: /^Ma \d+/ }).waitFor();
  assert.equal(teletal.requests.length, total);
  // The browser reports the failed request itself.
  assert.deepEqual(
    errors.filter(error => !error.includes('502')),
    [],
  );
});

test('without a spreadsheet the app only asks for one, and an opened week shows up', async () => {
  const { page, errors } = await openPlanner({ empty: true });
  assert.equal(await page.locator('#week, .menu-updated, .filter-summary').count(), 0);
  assert.ok(await page.getByRole('button', { name: 'Válogatás indítása' }).isDisabled());
  await page.screenshot({ path: `${screenshots}no-week.png`, fullPage: true });
  for (const step of ['Ételek', 'Áttekintés']) {
    await page.locator('.step-progress').getByRole('button', { name: step }).click();
    await page.locator('.placeholder-card', { hasText: 'Előbb nyisd meg a hét étlapját' }).waitFor();
  }
  assert.ok(await page.getByRole('button', { name: 'Kosárhoz adás' }).isDisabled());

  await page.locator('.step-progress').getByRole('button', { name: 'Hét' }).click();
  await openSpreadsheet(page, weekFromNow(1));
  assert.equal(await page.locator('#week option').count(), 1);
  assert.ok(await page.getByRole('button', { name: 'Válogatás indítása' }).isEnabled());
  assert.deepEqual(errors, []);
});

test('a spreadsheet can be dropped on the page, stays open after a reload, and a wrong file says what is wrong', async () => {
  const { page, errors } = await openPlanner({ empty: true });
  const alert = page.locator('.menu-file [role=alert]');
  await chooseFile(page, 'x.xls', workbook({ Munka1: [['x']] }));
  await alert.filter({ hasText: 'Ez nem a Teletál heti étlapja' }).waitFor();
  const { name, data } = inventedSpreadsheet(weekFromNow(-1));
  await chooseFile(page, name, data);
  await alert.filter({ hasText: 'Erre a hétre már nem rendelhetsz' }).waitFor();
  await page.screenshot({ path: `${screenshots}wrong-file.png`, fullPage: true });
  assert.equal(await page.locator('#week').count(), 0, 'no week was opened');

  const dropped = inventedSpreadsheet(weekFromNow(1));
  const transfer = await page.evaluateHandle(
    ({ name, bytes }) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(bytes)], name));
      return transfer;
    },
    { name: dropped.name, bytes: [...new Uint8Array(dropped.data)] },
  );
  await page.locator('.menu-file').dispatchEvent('drop', { dataTransfer: transfer });
  await page.locator('.menu-updated', { hasText: 'Étlap megnyitva: ma' }).waitFor();
  await page.reload();
  await page.locator('.menu-updated').waitFor();
  assert.equal(await page.locator('#week option').count(), 1);
  assert.deepEqual(errors, []);
});

test("Telepítés: hidden without an offer, one tap with Chrome's offer, instructions on an iPhone", async () => {
  const { page, errors } = await openPlanner();
  const install = page.getByRole('button', { name: 'Telepítés' });
  assert.equal(await install.count(), 0, 'no button before the browser offers installing');
  // Chrome's offer, as Chrome sends it once the site has been used for a while.
  await page.evaluate(() => {
    const offer = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt(): Promise<void> };
    offer.prompt = async () => void ((window as Window & { prompted?: boolean }).prompted = true);
    window.dispatchEvent(offer);
  });
  await install.click();
  assert.equal(await page.evaluate(() => (window as Window & { prompted?: boolean }).prompted), true);
  await install.waitFor({ state: 'detached' });
  await page.context().close();

  const iphone =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const apple = await openPlanner({ userAgent: iphone });
  await apple.page.getByRole('button', { name: 'Telepítés' }).click();
  await apple.page.getByRole('dialog').getByText('Hozzáadás a Főképernyőhöz').waitFor();
  await apple.page.context().close();
  assert.deepEqual([...errors, ...apple.errors], []);
});

test('with the server down, the app comes from its current cache, and the first versions’ caches are removed', async () => {
  // A server of its own, so it can be stopped like a server that went away.
  const ownPort = port + 1;
  const ownBase = `http://127.0.0.1:${ownPort}/`;
  const ownServer = await startServer(ownPort);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  // Caches made before the service worker installs, so they are older than its own: one named like the first versions'
  // caches, which activation removes, and one it does not know, which the fallback must not read.
  await page.goto(`${ownBase}manifest.webmanifest`);
  await page.evaluate(async () => {
    const page = (text: string) => new Response(`<p id="old">${text}</p>`, { headers: { 'Content-Type': 'text/html' } });
    await (await caches.open('meal-deck-old')).put('/', page('First version'));
    await (await caches.open('unknown-old')).put('/', page('Unknown cache'));
  });
  await page.goto(ownBase);
  await page.evaluate(() => navigator.serviceWorker.ready);
  for (let attempt = 0; attempt < 50; attempt++) {
    if (!(await page.evaluate(() => caches.keys())).includes('meal-deck-old')) break;
    await page.waitForTimeout(100);
  }
  assert.ok(!(await page.evaluate(() => caches.keys())).includes('meal-deck-old'), 'the first versions’ cache is removed');

  ownServer.kill();
  await new Promise(resolve => ownServer.once('exit', resolve));
  await page.reload();
  assert.equal(await page.locator('#old').count(), 0, 'the page comes from the current cache');
  await page.locator('.app-header').waitFor();
  await context.close();
});
