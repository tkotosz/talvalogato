import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dishesWithoutDetails,
  initialPlanner,
  plannerView,
  reducePlanner,
  withPlannedDetails,
  type PlannerAction,
  type PlannerContext,
  type PlannerState,
} from '../src/core/planner.ts';
import { dishOption } from '../src/core/custom.ts';
import { newPreferences } from '../src/core/planning.ts';
import type { Day, Dish } from '../src/core/types.ts';

/** The week the tests plan. */
const w48 = '2026-W48';
// Saturday 21 November 2026 in Budapest: next week (W48) is recommended and W49 is also open.
const now = new Date('2026-11-21T10:00:00Z');
const weeks = [{ key: '2026-W48' }, { key: '2026-W49' }];

function menu(day: Day, code: string): Dish {
  return {
    id: `${day}:${code}`,
    day,
    code,
    name: `Menu ${code}`,
    price: 1500,
    category: 'Menü',
    menuName: `Menü ${code}`,
    course: null,
    kcal: 900,
  };
}
// Teletál already closed Monday and Tuesday, so the orderable days are Wednesday to Sunday.
const catalog: Dish[] = [3, 4, 5].map(day => menu(day, 'P'));
const context: PlannerContext = { weeks, catalog, now };
const pick = (day: Day) => dishOption(menu(Math.min(day, 5), 'P'));

function run(state: PlannerState, ...actions: PlannerAction[]): PlannerState {
  return actions.reduce((current, action) => reducePlanner(current, action, context), state);
}

test('the week screen recommends next week and opening it starts a plan on the first orderable day', () => {
  const start = initialPlanner({}, newPreferences);
  const view = plannerView(start, context);
  assert.equal(view.week, '2026-W48');
  assert.deepEqual(view.availableDays, [3, 4, 5, 6, 7]);

  const meals = run(start, { type: 'navigate', step: 'meals' });
  assert.equal(meals.step, 'meals');
  assert.equal(meals.plans[w48]?.week, '2026-W48');
  assert.equal(plannerView(meals, context).day, 3);
});

test('returning to the week screen and back resumes the same week', () => {
  let state = run(
    initialPlanner({}, newPreferences),
    { type: 'navigate', step: 'meals' },
    { type: 'decide', day: 3, action: 'right', option: pick(3) },
  );
  const planId = state.plans[w48]?.id;
  state = run(state, { type: 'navigate', step: 'week' });
  assert.equal(state.selectedWeek, '2026-W48');
  state = run(state, { type: 'navigate', step: 'meals' });
  assert.equal(state.plans[w48]?.id, planId);
  assert.equal(plannerView(state, context).day, 4);
});

test('each week keeps its own plan, so two weeks can be in progress at once', () => {
  let state = run(
    initialPlanner({}, newPreferences),
    { type: 'navigate', step: 'meals' },
    { type: 'decide', day: 3, action: 'right', option: pick(3) },
    { type: 'navigate', step: 'week' },
    { type: 'chooseWeek', week: '2026-W49' },
    { type: 'navigate', step: 'meals' },
  );
  assert.equal(state.step, 'meals');
  assert.deepEqual(Object.keys(state.plans).sort(), ['2026-W48', '2026-W49']);
  assert.deepEqual(state.plans['2026-W49']?.slots, {});
  assert.equal(state.plans[w48]?.slots[3]?.id, pick(3).id, 'the other week is untouched');
  assert.equal(plannerView(state, context).week, '2026-W49');

  state = run(state, { type: 'navigate', step: 'week' }, { type: 'chooseWeek', week: w48 });
  assert.equal(plannerView(state, context).hasSavedProgress, true);
  state = run(state, { type: 'resetWeek' });
  assert.deepEqual(state.plans[w48]?.slots, {});
  assert.ok(state.plans['2026-W49'], 'resetting one week keeps the other');
});

test('the overview opens after the last orderable day has a decision', () => {
  let state = run(initialPlanner({}, newPreferences), { type: 'navigate', step: 'meals' });
  for (const day of [3, 4, 5, 6]) state = run(state, { type: 'decide', day, action: 'right', option: pick(day) });
  assert.equal(state.step, 'meals');
  state = run(state, { type: 'decide', day: 7, action: 'skip' });
  assert.equal(state.step, 'overview');
  const { order } = plannerView(state, context);
  assert.deepEqual(
    order?.lines.map(({ day, code, quantity }) => [day, code, quantity]),
    [
      [3, 'P', 1],
      [4, 'P', 1],
      [5, 'P', 2],
    ],
  );
});

test('a finished day opens from the overview and is replaced only when the user confirms', () => {
  let state = run(
    initialPlanner({}, newPreferences),
    { type: 'navigate', step: 'meals' },
    { type: 'decide', day: 3, action: 'right', option: pick(3) },
    { type: 'navigate', step: 'overview' },
    { type: 'openDay', day: 3 },
  );
  assert.equal(state.step, 'meals');
  assert.equal(plannerView(state, context).dayDone, true);

  state = run(state, { type: 'openDay', day: 3, edit: true });
  const editing = plannerView(state, context);
  assert.equal(editing.editing, true);
  assert.equal(editing.dayDone, false);
  state = run(state, { type: 'decide', day: 3, action: 'left', option: pick(3) });
  assert.equal(state.plans[w48]?.slots[3]?.id, pick(3).id);

  state = run(state, { type: 'decide', day: 3, action: 'skip' });
  assert.equal(state.plans[w48]?.slots[3], null);
  assert.equal(state.editingDay, null);
});

test('Vissza targets: the meal picker returns to the week screen and the overview reopens the first day', () => {
  let state = run(
    initialPlanner({}, newPreferences),
    { type: 'navigate', step: 'meals' },
    { type: 'decide', day: 3, action: 'skip' },
    { type: 'decide', day: 4, action: 'skip' },
    { type: 'navigate', step: 'overview' },
  );
  state = run(state, { type: 'navigate', step: 'meals' });
  assert.equal(plannerView(state, context).day, 3);
  assert.equal(run(state, { type: 'navigate', step: 'week' }).step, 'week');
});

test('decisions for a day that is no longer current or orderable are ignored', () => {
  const state = run(initialPlanner({}, newPreferences), { type: 'navigate', step: 'meals' });
  assert.equal(run(state, { type: 'decide', day: 4, action: 'skip' }), state);
  const late = { ...context, now: new Date('2026-11-24T23:30:00Z') };
  assert.equal(reducePlanner(state, { type: 'decide', day: 3, action: 'skip' }, late).plans[w48]?.day, 3);
  assert.equal(run(state, { type: 'decide', day: 3, action: 'right' }), state);
});

test('day choices apply to the plan of the same week and are kept per week otherwise', () => {
  let state = run(
    initialPlanner({}, newPreferences),
    { type: 'navigate', step: 'meals' },
    { type: 'navigate', step: 'week' },
    { type: 'setWeekDays', days: [3, 5] },
  );
  assert.deepEqual(state.plans[w48]?.selectedDays, [3, 5]);
  state = run(state, { type: 'chooseWeek', week: '2026-W49' }, { type: 'setWeekDays', days: [1, 2] });
  assert.deepEqual(state.weekDays['2026-W49'], [1, 2]);
  assert.deepEqual(state.plans[w48]?.selectedDays, [3, 5]);
  assert.deepEqual(plannerView(state, context).selectedDays, [1, 2]);
});

test('the last day choice with any day in it is preselected for weeks without a plan', () => {
  let state = run(initialPlanner({}, newPreferences), { type: 'setWeekDays', days: [2, 4] });
  assert.deepEqual(state.preferences.defaultDays, [2, 4]);
  state = run(state, { type: 'chooseWeek', week: '2026-W49' });
  assert.deepEqual(plannerView(state, context).selectedDays, [2, 4]);
  state = run(state, { type: 'setWeekDays', days: [] });
  assert.deepEqual(state.preferences.defaultDays, [2, 4]);
  assert.deepEqual(plannerView(state, context).selectedDays, []);
});

test('resetting the week keeps its day choices, clears its decisions and returns to the week screen', () => {
  const state = run(
    initialPlanner({}, newPreferences),
    { type: 'navigate', step: 'meals' },
    { type: 'decide', day: 3, action: 'skip' },
    { type: 'navigate', step: 'week' },
    { type: 'setWeekDays', days: [3, 4] },
    { type: 'resetWeek' },
  );
  assert.deepEqual(state.plans[w48]?.slots, {});
  assert.deepEqual(state.plans[w48]?.selectedDays, [3, 4]);
  assert.equal(plannerView(state, context).hasSavedProgress, false);
  assert.equal(state.step, 'week');

  const fromOverview = run(
    initialPlanner({}, newPreferences),
    { type: 'navigate', step: 'meals' },
    { type: 'decide', day: 3, action: 'skip' },
    { type: 'navigate', step: 'overview' },
    { type: 'resetWeek' },
  );
  assert.equal(fromOverview.step, 'week');
  assert.deepEqual(fromOverview.plans[w48]?.slots, {});
});

test("the previous and next days are the orderable days around the picker's day", () => {
  let state = run(initialPlanner({}, newPreferences), { type: 'navigate', step: 'meals' });
  assert.equal(plannerView(state, context).previousDay, undefined);
  assert.equal(plannerView(state, context).nextDay, 4);
  state = run(state, { type: 'openDay', day: 5 });
  assert.equal(plannerView(state, context).previousDay, 4);
  assert.equal(plannerView(state, context).nextDay, 6);
  state = run(state, { type: 'openDay', day: 7 });
  assert.equal(plannerView(state, context).previousDay, 6);
  assert.equal(plannerView(state, context).nextDay, undefined);
});

test('clearing a day removes its choice and any custom draft, and keeps the day open', () => {
  let state = run(
    initialPlanner({}, newPreferences),
    { type: 'navigate', step: 'meals' },
    { type: 'decide', day: 3, action: 'right', option: pick(3) },
    { type: 'openDay', day: 3, edit: true },
    { type: 'clearDay', day: 3 },
  );
  assert.equal(Object.hasOwn(state.plans[w48]!.slots, 3), false);
  assert.equal(state.editingDay, null);
  const view = plannerView(state, context);
  assert.equal(view.day, 3);
  assert.equal(view.dayDone, false);

  state = run(state, { type: 'addCourse', day: 3, course: 'soup' }, { type: 'clearDay', day: 3 });
  assert.equal(state.plans[w48]!.custom[3], undefined);
  assert.equal(run(state, { type: 'clearDay', day: 5 }), state, 'only the open day can be cleared');
});

test('saved picks are checked against the current menu and settings', () => {
  const excluding = { ...newPreferences, filterCodes: true, excludedCodes: ['P'] };
  let state = run(
    initialPlanner({}, newPreferences),
    { type: 'navigate', step: 'meals' },
    { type: 'decide', day: 3, action: 'right', option: pick(3) },
    { type: 'navigate', step: 'overview' },
  );
  assert.deepEqual(plannerView(state, context).order?.issues, {});
  const reopened = catalog.filter(dish => dish.day !== 3);
  assert.equal(plannerView(state, { ...context, catalog: reopened }).order?.issues[3], 'Már nem rendelhető');
  state = run(state, { type: 'savePreferences', preferences: excluding });
  assert.equal(plannerView(state, context).order?.issues[3], 'Kizárt Teletál-kód');
});

test('a card the settings filter out cannot be picked', () => {
  const excluding = { ...newPreferences, filterCodes: true, excludedCodes: ['P'] };
  const state = run(initialPlanner({}, excluding), { type: 'navigate', step: 'meals' });
  assert.equal(run(state, { type: 'decide', day: 3, action: 'right', option: pick(3) }), state);
});

test('a dish picked before its details loaded gets them on its saved day and on a tray', () => {
  const bare = { ...menu(6, 'Z10'), name: 'Full Day menü', unnamed: true as const, kcal: null };
  let state = run(
    initialPlanner({}, newPreferences),
    { type: 'navigate', step: 'meals' },
    { type: 'openDay', day: 4 },
    { type: 'addCourse', day: 4, course: 'menu' },
  );
  const plan = state.plans[w48]!;
  const tray = { ...plan.custom[4]!, rows: [{ course: 'menu' as const, dish: { ...menu(4, 'P'), kcal: null }, quantity: 2 }] };
  state = { ...state, plans: { [w48]: { ...plan, slots: { 6: dishOption(bare) }, custom: { 4: tray } } } };
  assert.deepEqual(
    dishesWithoutDetails(state.plans[w48]!).map(dish => dish.id),
    ['4:P', '6:Z10'],
  );
  assert.equal(
    withPlannedDetails(state, () => undefined),
    state,
    'nothing has loaded',
  );

  const detailed = withPlannedDetails(state, (week, id) => ({
    id,
    kcal: 500,
    components: [{ name: `${week} ${id}`, kcal: 500, photo: null }],
  })).plans[w48]!;
  assert.equal(detailed.slots[6]!.dishes[0]!.kcal, 500);
  assert.equal(detailed.slots[6]!.title, '2026-W48 6:Z10', 'a line without a name is named after its courses');
  assert.equal(detailed.custom[4]!.rows[0]!.dish!.kcal, 500);
  assert.equal(detailed.custom[4]!.rows[0]!.quantity, 2);
  assert.deepEqual(dishesWithoutDetails(detailed), []);
});
