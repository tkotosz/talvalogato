import { restorePlans, restorePreferences, type PreferenceInput } from '../core/planning.ts';
import type { Dish, Plan, Preferences, WeekKey } from '../core/types.ts';
import { addDays, mondayOfWeek, todayInBudapest } from '../core/weeks.ts';

const plansKey = 'talvalogato.menu-plans.v1';
/**
 * The plans for the invented menus. They are kept apart, because an invented dish can have the code of a real one, and must
 * never reach a cart as that one.
 */
const demoPlansKey = 'talvalogato.plans.v3';
const menusKey = 'talvalogato.menus.v1';
const preferencesKey = 'talvalogato.preferences.v1';

/** A week's menu from a spreadsheet, and when it was opened; an invented menu has no time. */
export interface OpenedMenu {
  openedAt: string | null;
  dishes: Dish[];
}

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSaved(demo: boolean): { plans: Record<WeekKey, Plan>; preferences: Preferences } {
  return {
    plans: restorePlans(read(demo ? demoPlansKey : plansKey)),
    preferences: restorePreferences(read(preferencesKey) as PreferenceInput | null),
  };
}

/** Saves the plans and preferences; returns false when the browser refuses. */
export function save(demo: boolean, plans: Record<WeekKey, Plan>, preferences: Preferences): boolean {
  return write(preferencesKey, preferences) && write(demo ? demoPlansKey : plansKey, plans);
}

/** The opened menus without the weeks that have ended, or null when no file was ever opened. */
export function loadMenus(now = new Date()): Record<WeekKey, OpenedMenu> | null {
  const stored = read(menusKey);
  if (!stored || typeof stored !== 'object') return null;
  const today = todayInBudapest(now);
  return Object.fromEntries(
    Object.entries(stored as Record<WeekKey, OpenedMenu>).filter(([week, menu]) => {
      const monday = mondayOfWeek(week);
      return monday && addDays(monday, 6) >= today && Array.isArray(menu?.dishes);
    }),
  );
}

/** Saves the opened menus; returns false when the browser refuses. */
export const saveMenus = (menus: Record<WeekKey, OpenedMenu>): boolean => write(menusKey, menus);
