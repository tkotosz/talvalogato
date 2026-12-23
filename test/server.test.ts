import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { answerDetails } from '../src/server/api.ts';
import { createDetailsReader, dishKey } from '../src/server/details.ts';
import { inventedDishes } from './invented-dishes.ts';
import { startInventedTeletal } from './invented-teletal.ts';

const week = '2026-W48';
const teletal = await startInventedTeletal();
const folders: string[] = [];
async function newFolder() {
  const folder = await mkdtemp(join(tmpdir(), 'talvalogato-details-'));
  folders.push(folder);
  return folder;
}
beforeEach(() => {
  teletal.requests.length = 0;
  teletal.mostAtOnce = 0;
  teletal.failing.clear();
  teletal.hold = null;
});
after(async () => {
  teletal.close();
  for (const folder of folders) await rm(folder, { recursive: true });
});

test('a dish is read from its page once, and from this computer after that', async () => {
  const folder = await newFolder();
  const dish = inventedDishes(week).find(({ id }) => id === '1:F1')!;
  const details = await createDetailsReader(folder, teletal.url)({ week, day: 1, code: 'F1' });
  assert.equal(details.id, '1:F1');
  assert.equal(details.kcal, dish.kcal);
  assert.deepEqual(details.components?.[0]?.allergens, dish.components![0]!.allergens);
  assert.deepEqual(await readdir(join(folder, week)), ['1-F1.html']);

  // A restarted server has the page too.
  assert.deepEqual(await createDetailsReader(folder, teletal.url)({ week, day: 1, code: 'F1' }), details);
  assert.deepEqual(teletal.requests, ['2026-W48/1:F1']);
});

test('requests go one at a time, and a dish asked for twice at once is requested once', async () => {
  const read = createDetailsReader(await newFolder(), teletal.url);
  const codes = ['F1', 'F2', 'F1', 'F3', 'F2'];
  const answers = await Promise.all(codes.map(code => read({ week, day: 2, code })));
  assert.deepEqual(
    answers.map(answer => answer.id),
    codes.map(code => `2:${code}`),
  );
  assert.equal(teletal.requests.length, 3);
  assert.equal(teletal.mostAtOnce, 1);
});

test('a failed request or a page without a dish is not kept, and does not stop the next one', async () => {
  const folder = await newFolder();
  const read = createDetailsReader(folder, teletal.url);
  teletal.failing.add('F1');
  const [failed, unknown, next] = await Promise.allSettled([
    read({ week, day: 1, code: 'F1' }),
    read({ week, day: 1, code: 'F99' }),
    read({ week, day: 1, code: 'F2' }),
  ]);
  assert.deepEqual([failed.status, unknown.status, next.status], ['rejected', 'rejected', 'fulfilled']);
  assert.deepEqual(await readdir(join(folder, week)), ['1-F2.html']);
  teletal.failing.clear();
  assert.equal((await read({ week, day: 1, code: 'F1' })).id, '1:F1');
});

test('only an exact week, day and code make a dish', () => {
  const key = (values: Partial<Record<string, string>>) =>
    dishKey(new URLSearchParams({ week, day: '1', code: 'a1', ...(values as Record<string, string>) }));
  assert.deepEqual(key({}), { week, day: 1, code: 'A1' });
  for (const wrong of [
    { week: '2026-W60' },
    { week: '../2026-W48' },
    { day: '8' },
    { day: '1.5' },
    { code: '../../x' },
    { code: 'A1/..' },
    { code: '' },
  ])
    assert.equal(key(wrong), null, JSON.stringify(wrong));
});

test('the server answers the app only, and says when Teletál does not answer', async t => {
  t.mock.method(console, 'error', () => {});
  const params = new URLSearchParams({ week, day: '1', code: 'A1' });
  const read = async () => ({ id: '1:A1', kcal: 300 });
  const status = async (headers: Record<string, string>, query = params, reader: Parameters<typeof answerDetails>[2] = read) =>
    (await answerDetails(query, headers, reader)).status;
  assert.equal(await status({ host: '127.0.0.1:4173', 'sec-fetch-site': 'same-origin' }), 200);
  assert.equal(await status({ host: 'localhost:4173' }), 200);
  assert.equal(await status({ host: '127.0.0.1:4173', 'sec-fetch-site': 'cross-site' }), 403);
  assert.equal(await status({ host: 'example.test' }), 403);
  assert.equal(await status({ host: 'localhost:4173' }, new URLSearchParams()), 400);
  assert.equal(await status({ host: 'localhost:4173' }, params, () => Promise.reject(new Error('timeout'))), 502);
});
