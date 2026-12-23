import { allergenNames, inAllergenOrder } from './allergens.ts';
import type { Allergen, Dish, MenuOption, Preferences } from './types.ts';

/** The allergens of all of a dish's courses, or null when the dish has no courses or any course's allergens are unknown. */
export function dishAllergens(dish: Pick<Dish, 'components'>): Allergen[] | null {
  const courses = dish.components ?? [];
  if (!courses.length) return null;
  const found: Allergen[] = [];
  for (const course of courses) {
    if (!Array.isArray(course.allergens)) return null;
    found.push(...course.allergens);
  }
  return inAllergenOrder(found);
}

/** The allergens of all dishes of a card, such as a custom day, or null when any of them is unknown. */
export function optionAllergens(option: Pick<MenuOption, 'dishes'>): Allergen[] | null {
  const found: Allergen[] = [];
  for (const dish of option.dishes) {
    const allergens = dishAllergens(dish);
    if (!allergens) return null;
    found.push(...allergens);
  }
  return inAllergenOrder(found);
}

/** Allergen names for running text, such as "glutén, tej". */
export function allergenList(allergens: Allergen[]): string {
  return allergens.map(allergen => allergenNames[allergen].toLocaleLowerCase('hu')).join(', ');
}

/**
 * Why the settings leave `dish` out, or null when they allow it. The weekly spending limit is checked where what is left
 * of it is known.
 */
export function dishIssue(dish: Pick<Dish, 'code'>, preferences: Preferences): string | null {
  return preferences.filterCodes && preferences.excludedCodes.includes(dish.code) ? 'Kizárt Teletál-kód' : null;
}

/** The settings that leave dishes out, as the interface names them. */
export function activeFilters(preferences: Preferences): string[] {
  const filters: string[] = [];
  if (preferences.limitSpending) filters.push('heti költségkeret');
  if (preferences.filterCodes && preferences.excludedCodes.length) filters.push('kizárt Teletál-kódok');
  return filters;
}
