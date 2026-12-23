import { dishCodePattern } from '../core/planning.ts';
import type { CustomCourse, Day, Dish, MenuWeek, WeekKey } from '../core/types.ts';
import { addDays, isoWeek, mondayOfWeek, todayInBudapest } from '../core/weeks.ts';

export type Cell = string | number | boolean | null | undefined;
/** The rows of the two sheets the app reads: the dishes ("Étlap") and the prices ("Árak"). */
export interface MenuSheets {
  dishes: Cell[][];
  prices: Cell[][];
}

/** A file that cannot be used, with a message for the user. */
export class MenuFileError extends Error {}

const dayNames = ['hetfo', 'kedd', 'szerda', 'csutortok', 'pentek', 'szombat', 'vasarnap'];
const setMenuCategory = 'Menük';
/** Set menus whose category in the file is no name: a shared "Menü", or a sentence about the menu. */
const setMenuNames = new Map([
  ['P', 'Menü 1'],
  ['Q', 'Menü 2'],
  ['ZR7', 'Zero menü'],
  ['SU1', 'Sulidő 1'],
  ['SU2', 'Sulidő 2'],
  ['Z11', '8/16 időszakos böjt menü'],
  ['IR', 'Inzulinrezisztens menü (85 g CH/nap)'],
  ['IRN', 'Inzulinrezisztens menü (160 g CH/nap)'],
]);
/** The tray row of a category, by a word in it. A category without any of these holds main courses. */
const categoryCourses: [RegExp, CustomCourse][] = [
  [/leves/, 'soup'],
  [/pekaru|zabkasa|reggeli/, 'breakfast'],
  [/hidegkonyha/, 'cold'],
  [/savanyusag/, 'pickle'],
  [/kenyer|cipo/, 'bread'],
  [/desszert|sutemeny/, 'dessert'],
  [/\bital/, 'drink'],
];

const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
/** A cell without the HTML tags some names contain; the line breaks stay. */
const cellText = (cell: Cell) => String(cell ?? '').replace(/<[^>]*>/g, '\n');
const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();
const codeOf = (row: Cell[] | undefined) => oneLine(cellText(row?.[0])).toUpperCase();
/** The dishes a cell of a set menu lists, each but the last ending in a comma. */
const coursesOf = (cell: Cell, separator: RegExp) =>
  cellText(cell)
    .split(separator)
    .map(course => oneLine(course).replace(/\s*,$/, ''))
    .filter(Boolean);

/** The column of each day, from the row that names the days. */
function dayColumns(row: Cell[] | undefined): Map<Day, number> {
  const columns = new Map<Day, number>();
  row?.forEach((cell, column) => {
    const day = dayNames.indexOf(plain(oneLine(cellText(cell)))) + 1;
    if (day && !columns.has(day)) columns.set(day, column);
  });
  return columns;
}

/**
 * The week the file is for. Its first cell has the week's number only; the year comes from the name Teletál gives the
 * file, such as Etlap_2027_1_hu.xls, or it is the one that puts the week nearest to today.
 */
function weekOf(cell: Cell, fileName: string, now: Date): WeekKey {
  const number = Number(/^\s*(\d{1,2})\s*\.\s*hét/i.exec(cellText(cell))?.[1]);
  const [, year, week] = /(20\d{2})_(\d{1,2})(?!\d)/.exec(fileName) ?? [];
  const key = (ofYear: number) => `${ofYear}-W${String(number).padStart(2, '0')}`;
  if (number && Number(week) === number && mondayOfWeek(key(Number(year)))) return key(Number(year));
  const today = todayInBudapest(now);
  const thisYear = Number(isoWeek(today).slice(0, 4));
  const distance = (monday: Date) => Math.abs(addDays(monday, 3).getTime() - today.getTime());
  const nearest = [thisYear - 1, thisYear, thisYear + 1]
    .flatMap(candidate => mondayOfWeek(key(candidate)) ?? [])
    .sort((a, b) => distance(a) - distance(b))[0];
  if (!nearest) throw new MenuFileError('Nem derül ki a fájlból, melyik hétre szól az étlap.');
  return isoWeek(nearest);
}

interface Line {
  category: string;
  menuName: string;
  course: CustomCourse | null;
}

/** What the line of `code` is, from its category cell. A set menu's cell also has its weekly price under the name. */
function lineOf(code: string, cell: Cell): Line {
  const name = oneLine(cellText(cell).replace(/\n\s*(5 napra\b.*|\d[\d .]*)$/s, ''));
  const key = plain(name);
  if (setMenuNames.has(code) || /menu\b/.test(key)) {
    return { category: setMenuCategory, menuName: setMenuNames.get(code) ?? name, course: null };
  }
  // The vegetarian and vegan lines have no category of their own; the first of them is the soup.
  if (/^TVE?\d/.test(code)) {
    const category = 'Vega & vegán';
    return { category, menuName: category, course: code === 'TVE1' ? 'soup' : 'main' };
  }
  const course = categoryCourses.find(([word]) => word.test(key))?.[1] ?? 'main';
  return { category: name || 'Egyéb', menuName: name || 'Egyéb', course };
}

/**
 * The name of the dish in `column`: of a set menu, its courses joined with " / ". The full-day and the 8/16 menu have a row
 * for each meal, the later ones without a code. The insulin-resistance menus have every meal in their first cell, in tags,
 * and the rows below repeat them; there a single line break is inside a dish, and a blank line comes between two.
 */
function nameOf(rows: Cell[][], index: number, column: number, isMenu: boolean): string {
  const cell = rows[index]![column];
  if (!isMenu) return oneLine(cellText(cell));
  if (/<ebed>/i.test(String(cell))) return coursesOf(String(cell).replace(/<[^>]*>/g, '\n\n'), /\n\s*\n/).join(' / ');
  const courses = coursesOf(cell, /\n/);
  for (let next = index + 1; rows[next] && !codeOf(rows[next]) && oneLine(cellText(rows[next]![2])); next++)
    courses.push(...coursesOf(rows[next]![column], /\n/));
  return courses.join(' / ');
}

/** The week's menu from Teletál's weekly spreadsheet. A line can be ordered on a day when the file has a price for it. */
export function menuFromSheets({ dishes: rows, prices }: MenuSheets, fileName: string, now = new Date()): MenuWeek {
  const week = weekOf(rows[0]?.[0], fileName, now);
  const nameColumns = dayColumns(rows[0]);
  const priceColumns = dayColumns(prices[0]);
  if (!nameColumns.size || !priceColumns.size) throw new MenuFileError('A fájlban nem találhatók a hét napjai.');

  const priceRows = new Map<string, Cell[]>();
  for (const row of prices.slice(1)) if (codeOf(row) && !priceRows.has(codeOf(row))) priceRows.set(codeOf(row), row);

  const dishes: Dish[] = [];
  const seen = new Set<string>();
  rows.forEach((row, index) => {
    const code = codeOf(row);
    const priceRow = priceRows.get(code);
    if (!index || !priceRow || seen.has(code) || !dishCodePattern.test(code)) return;
    seen.add(code);
    const line = lineOf(code, row[1]);
    for (const [day, priceColumn] of priceColumns) {
      const price = Number(priceRow[priceColumn]);
      if (!Number.isFinite(price) || price <= 0) continue;
      const column = nameColumns.get(day);
      const name = column === undefined ? '' : nameOf(rows, index, column, line.course === null);
      const dish: Dish = { id: `${day}:${code}`, day, code, name: name || line.menuName, price, ...line, kcal: null };
      // The file has prices for the weekend, but no dishes.
      if (!name) dish.unnamed = true;
      dishes.push(dish);
    }
  });
  if (!dishes.length) throw new MenuFileError('A fájlban nincs rendelhető étel.');
  return { week, dishes: dishes.sort((a, b) => a.day - b.day) };
}
