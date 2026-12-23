import type { Dish } from './types.ts';

/** Calories added up over dishes, some of which may not have their details yet. */
export interface CalorieSum {
  /** The calories of the dishes that have them. */
  kcal: number;
  known: number;
  missing: number;
}

export function calorieSum(dishes: Pick<Dish, 'kcal'>[]): CalorieSum {
  const values = dishes.map(dish => dish.kcal).filter(value => Number.isFinite(value));
  const kcal = values.reduce<number>((sum, value) => sum + value!, 0);
  return { kcal: Math.round(kcal * 10) / 10, known: values.length, missing: dishes.length - values.length };
}
