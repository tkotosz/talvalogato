import assert from 'node:assert/strict';
import test from 'node:test';
import { inAllergenOrder } from '../src/core/allergens.ts';
import { allCourses } from '../src/core/courses.ts';
import { dayCandidates, dishCodePattern, menuDeck } from '../src/core/planning.ts';
import { inventedDishes } from './invented-dishes.ts';

test('a week of invented dishes is the same on every run and differs between weeks', () => {
  assert.deepEqual(inventedDishes('2026-W48'), inventedDishes('2026-W48'));
  assert.notDeepEqual(
    inventedDishes('2026-W48').map(dish => dish.name),
    inventedDishes('2026-W49').map(dish => dish.name),
  );
  assert.throws(() => inventedDishes('2026-W60'), RangeError);
});

test('every day offers both menu decks and every custom-day component', () => {
  const dishes = inventedDishes('2026-W48');
  for (const day of [1, 2, 3, 4, 5, 6, 7]) {
    const candidates = dayCandidates(dishes, day);
    assert.ok(
      candidates.some(dish => menuDeck(dish) === 'lunch'),
      `day ${day} has lunch menus`,
    );
    assert.ok(
      candidates.some(dish => menuDeck(dish) === 'fullDay'),
      `day ${day} has whole-day menus`,
    );
    for (const course of allCourses) {
      assert.ok(
        candidates.some(dish => dish.course === course),
        `day ${day} has ${course}`,
      );
    }
  }
  // Weekend days have their own whole-day lines and take everything else from Friday.
  assert.deepEqual(
    dishes.filter(dish => dish.day > 5).map(dish => [dish.day, dish.code]),
    [
      [6, 'Z10'],
      [6, 'Z11'],
      [7, 'Z10'],
      [7, 'Z11'],
    ],
  );
});

test('invented dishes are complete, without photos', () => {
  const dishes = inventedDishes('2026-W48');
  assert.equal(new Set(dishes.map(dish => dish.id)).size, dishes.length);
  for (const dish of dishes) {
    assert.match(dish.code, dishCodePattern);
    assert.ok(Number.isInteger(dish.price) && dish.price > 0, `${dish.id} has a price`);
    assert.ok(Number.isFinite(dish.kcal), `${dish.id} has calories`);
    assert.ok(!dish.photo);
    assert.ok(dish.components?.every(course => course.photo === null));
    if (!dish.course) assert.equal(dish.name.split(' / ').length, dish.components?.length);
  }
});

test('invented courses list their ingredients and allergens', () => {
  for (const dish of inventedDishes('2026-W48')) {
    for (const course of dish.components ?? []) {
      assert.ok(course.ingredients, `${dish.id} lists ingredients`);
      assert.ok(Array.isArray(course.allergens), `${dish.id} has known allergens`);
      assert.deepEqual(course.allergens, inAllergenOrder(course.allergens!), `${dish.id} lists allergens in order`);
    }
  }
});
