import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Day, DishDetails, WeekKey } from '../core/types.ts';
import { dishCodePattern } from '../core/planning.ts';
import { mondayOfWeek } from '../core/weeks.ts';
import { isDishPage, readDishPage, teletal } from '../details/dish-page.ts';

/** One line of a week's menu. */
export interface DishKey {
  week: WeekKey;
  day: Day;
  code: string;
}

/** The dish a request asks for, or null unless every part has its exact form: they become a file name and a request. */
export function dishKey(params: URLSearchParams): DishKey | null {
  const week = params.get('week') ?? '';
  const day = params.get('day') ?? '';
  const code = params.get('code') ?? '';
  if (!/^\d{4}-W\d{2}$/.test(week) || !mondayOfWeek(week) || !/^[1-7]$/.test(day) || !dishCodePattern.test(code)) return null;
  return { week, day: Number(day), code: code.toUpperCase() };
}

async function fetchPage(site: string, { week, day, code }: DishKey): Promise<string> {
  const [year, number] = week.split('-W');
  const url = new URL('/ajax/kodinfo', site);
  // Every line of the weekly menu has type 1.
  url.search = String(new URLSearchParams({ ev: year!, het: String(Number(number)), tipus: '1', nap: String(day), kod: code }));
  const response = await fetch(url, {
    headers: { 'Accept-Language': 'hu-HU,hu;q=0.9', 'X-Requested-With': 'XMLHttpRequest' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Teletál returned HTTP ${response.status}`);
  const page = await response.text();
  if (!isDishPage(page)) throw new Error('Teletál returned a page without a dish');
  return page;
}

/**
 * Reads dishes' details from their pages on Teletál, sparing its site: one request at a time, a dish asked for twice at
 * once is requested once, and every page is kept in `folder`, so it is never requested again.
 */
export function createDetailsReader(folder: string, site = teletal): (key: DishKey) => Promise<DishDetails> {
  const running = new Map<string, Promise<DishDetails>>();
  let lastRequest: Promise<unknown> = Promise.resolve();

  async function read(key: DishKey): Promise<DishDetails> {
    const id = `${key.day}:${key.code}`;
    const file = join(folder, key.week, `${key.day}-${key.code}.html`);
    const kept = await readFile(file, 'utf8').catch(() => null);
    // The unknown allergen words of a kept page were reported when it was new.
    if (kept !== null) return readDishPage(id, kept, () => {});

    const request = lastRequest.then(() => fetchPage(site, key));
    lastRequest = request.catch(() => {});
    const page = await request;
    await mkdir(join(folder, key.week), { recursive: true });
    // Renamed into place, so a stopped server leaves no half page behind.
    await writeFile(`${file}.new`, page);
    await rename(`${file}.new`, file);
    return readDishPage(id, page);
  }

  return key => {
    const name = `${key.week}/${key.day}-${key.code}`;
    const current = running.get(name) ?? read(key).finally(() => running.delete(name));
    running.set(name, current);
    return current;
  };
}
