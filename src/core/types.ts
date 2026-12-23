/** Day of the delivery week: 1 is Monday, 7 is Sunday. */
export type Day = number;

/** ISO week key such as `2026-W48`. */
export type WeekKey = string;

export interface PublishedWeek {
  key: WeekKey;
}

/** One week's menu: every line that can be ordered. */
export interface MenuWeek {
  week: WeekKey;
  dishes: Dish[];
}

/** A component of a custom day: a main course or an add-on. */
export type CustomCourse = 'breakfast' | 'soup' | 'main' | 'cold' | 'pickle' | 'bread' | 'dessert' | 'drink';
export type CourseKind = 'soup' | 'main' | 'dessert' | 'side';

/** The 14 allergens EU law requires food sellers to declare. */
export type Allergen =
  | 'gluten'
  | 'crustaceans'
  | 'egg'
  | 'fish'
  | 'peanut'
  | 'soy'
  | 'milk'
  | 'nuts'
  | 'celery'
  | 'mustard'
  | 'sesame'
  | 'sulfites'
  | 'lupin'
  | 'mollusks';

/** One line of the weekly menu that can be ordered, as the spreadsheet has it. */
export interface CatalogDish {
  /** `day:code`, unique within a week. */
  id: string;
  day: Day;
  code: string;
  /** The dish, or a set menu's courses joined with " / ". */
  name: string;
  /** The spreadsheet has no name for this line, so `name` only stands in until the details bring it. */
  unnamed?: true;
  price: number;
  /** The group the line belongs to, such as "Levesek". */
  category: string;
  /** A set menu's own name, or a single dish's category. */
  menuName: string;
  /** The tray row this dish can fill, or null for a set menu. */
  course: CustomCourse | null;
}

export interface Course {
  name: string;
  kcal: number;
  kind?: CourseKind;
  photo: string | null;
  /**
   * The allergens Teletál declares for the course: its allergen list together with the ingredients it prints in bold.
   * Empty only when Teletál wrote "-" for none. Null when the course's allergens are unknown, and missing in data written
   * before allergens were read; both count as unknown.
   */
  allergens?: Allergen[] | null;
  /** The ingredient list as Teletál writes it, or null when it shows none. */
  ingredients?: string | null;
}

/** Nutrition and courses of one line, read from its page on Teletál. */
export interface DishDetails {
  id: string;
  kcal: number | null;
  components?: Course[];
  photo?: string | null;
}

/** A menu line together with its details, once they have loaded. */
export interface Dish extends CatalogDish {
  /** Null while the details have not loaded, or when Teletál lists no calories. */
  kcal: number | null;
  /** Missing until the details have loaded; empty when Teletál has none for the dish. */
  components?: Course[];
  photo?: string | null;
}

/** A card in a swipe deck, and what a day stores once it is picked. */
export interface MenuOption {
  id: string;
  /** A Teletál set menu, or a custom day made of single dishes. */
  kind: 'menu' | 'custom';
  dishes: Dish[];
  price: number;
  title: string;
  /** How a custom day was put together, so editing can restore it. */
  custom?: CustomChoice;
}

/** What a tray row holds: a Teletál set menu, lunch or full-day, or a dish of one course. */
export type TrayCourse = 'menu' | CustomCourse;

export interface CustomChoice {
  /** The tray's rows by what they hold, including rows saved without a dish. */
  courses: TrayCourse[];
}

/** Where a day's tray is: the tray itself, the deck or list of the row at this index, or an idea waiting to be kept. */
export type CustomStage = 'overview' | number | 'generated';

/** A row on a day's tray, with its dish once picked. A tray can have any number of rows of the same kind. */
export interface TrayRow {
  course: TrayCourse;
  dish?: Dish;
  /** Portions of the row's dish, from 2 up to `maxQuantity`; missing means one. */
  quantity?: number;
}

/** What an idea needs to continue: the random sequence, how often each dish was offered by dish ID, and its rows. */
export interface Generator {
  seed: number;
  shown: Record<string, number>;
  /** The indexes of the tray rows the idea fills, the rows that were empty when it started. */
  rows: number[];
}

/** A day being put together on its tray: rows of Teletál set menus and single dishes, each picked or still empty. */
export interface CustomDraft {
  /** The rows in menu order: breakfast first, then set menus, then the other courses. */
  rows: TrayRow[];
  stage: CustomStage;
  /** Row kinds whose decks and lists show dishes beyond the weekly spending limit. */
  overLimit: TrayCourse[];
  /** Set while an idea for the empty rows waits to be kept or replaced. */
  generator?: Generator;
}

export interface DayDraft {
  excluded: string[];
  deferred: string[];
}

export interface Plan {
  id: string;
  week: WeekKey;
  /** The day being planned, or null when every eligible day has a decision. */
  day: Day | null;
  selectedDays: Day[];
  /** A picked menu, or null when the day was skipped. Days without a decision have no entry. */
  slots: Record<Day, MenuOption | null>;
  /** Swipe history per day, shared by the set-menu decks and the course decks. */
  drafts: Record<Day, DayDraft>;
  /** Custom days in progress. */
  custom: Record<Day, CustomDraft>;
}

export interface Preferences {
  /** Keep the week's picks within `weeklyBudget`, in forints. */
  limitSpending: boolean;
  weeklyBudget: number;
  filterCodes: boolean;
  excludedCodes: string[];
  /** The days last chosen on the week screen, preselected for a week without a plan. */
  defaultDays: Day[];
}

export type MenuDeckId = 'lunch' | 'fullDay';

export interface CartLine {
  day: Day;
  code: string;
  name: string;
  quantity: number;
}
