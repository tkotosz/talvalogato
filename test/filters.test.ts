import assert from 'node:assert/strict';
import test from 'node:test';
import { activeFilters, dishAllergens, dishIssue, optionAllergens } from '../src/core/filters.ts';
import { newPreferences } from '../src/core/planning.ts';
import type { Course, Dish } from '../src/core/types.ts';

function course(name: string, fields: Partial<Course> = {}): Course {
  return { name, kcal: 300, photo: null, allergens: [], ingredients: null, ...fields };
}

function dish(fields: Partial<Dish> = {}): Dish {
  return {
    id: '3:P',
    day: 3,
    code: 'P',
    name: 'Rakott zöldség',
    price: 1500,
    category: 'Főételek',
    menuName: 'Főételek',
    course: 'main',
    kcal: 600,
    components: [course('Rakott zöldség')],
    ...fields,
  };
}

const allergens = (...list: Course['allergens'][]) =>
  dish({ components: list.map((value, index) => course(`F${index}`, { allergens: value })) });

test("a dish's allergens join its courses, and any unknown course makes them unknown", () => {
  assert.deepEqual(dishAllergens(allergens(['milk', 'gluten'], ['gluten', 'egg'], [])), ['gluten', 'egg', 'milk']);
  assert.equal(dishAllergens(allergens(['milk'], null)), null);
  assert.equal(
    dishAllergens(dish({ components: [{ name: 'Régi adat', kcal: 300, photo: null }] })),
    null,
    'data read before allergens',
  );
  assert.equal(dishAllergens(dish({ components: undefined, kcal: null })), null, 'a dish without details');
  assert.deepEqual(optionAllergens({ dishes: [allergens(['milk']), allergens(['soy'])] }), ['soy', 'milk']);
  assert.equal(optionAllergens({ dishes: [allergens(['milk']), allergens(null)] }), null);
});

test('excluded codes leave their dishes out, and the active filters are listed by name', () => {
  const excluding = { ...newPreferences, filterCodes: true, excludedCodes: ['P'] };
  assert.equal(dishIssue(dish(), excluding), 'Kizárt Teletál-kód');
  assert.equal(dishIssue(dish({ code: 'Q' }), excluding), null);
  assert.equal(dishIssue(dish(), { ...excluding, filterCodes: false }), null, 'filter switched off');
  assert.deepEqual(activeFilters({ ...excluding, limitSpending: true }), ['heti költségkeret', 'kizárt Teletál-kódok']);
  assert.deepEqual(activeFilters({ ...excluding, excludedCodes: [] }), []);
});
