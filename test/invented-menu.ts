import { utils, write } from 'xlsx';
import { inventedDishes } from './invented-dishes.ts';
import type { CustomCourse, Dish, WeekKey } from '../src/core/types.ts';
import type { Cell } from '../src/menu-file/menu.ts';

const categories: Record<CustomCourse, string> = {
  breakfast: 'Reggeli',
  soup: 'Levesek',
  main: 'Főételek',
  cold: 'Hidegkonyha',
  pickle: 'Savanyúság',
  bread: 'Kenyér',
  dessert: 'Desszertek',
  drink: 'Italok',
};

/** Sheets by name saved as an old Excel file, the format Teletál publishes. */
export function workbook(sheets: Record<string, Cell[][]>): ArrayBuffer {
  const book = utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) utils.book_append_sheet(book, utils.aoa_to_sheet(rows), name);
  return write(book, { type: 'array', bookType: 'biff8' }) as ArrayBuffer;
}

/** A spreadsheet in Teletál's layout with a week of invented dishes, and the name Teletál would give the file. */
export function inventedSpreadsheet(week: WeekKey): { name: string; data: ArrayBuffer } {
  const [year, number] = week.split('-W').map(Number);
  const menu = inventedDishes(week);
  const byCode = [...new Set(menu.map(dish => dish.code))].map(code => ({
    code,
    dishes: menu.filter(dish => dish.code === code),
  }));
  const dayCells = (dishes: Dish[], days: number[], cell: (dish: Dish) => Cell[], empty: Cell[]) =>
    days.flatMap(day => {
      const dish = dishes.find(dish => dish.day === day);
      return dish ? cell(dish) : empty;
    });
  const weekdays = [1, 2, 3, 4, 5];
  const rows = byCode.map(({ code, dishes }) => [
    code,
    dishes[0]!.course ? categories[dishes[0]!.course] : dishes[0]!.menuName,
    '',
    ...dayCells(dishes, weekdays, dish => [dish.name.split(' / ').join(',\n'), dish.price], ['', '']),
  ]);
  const prices = byCode.map(({ code, dishes }) => [code, '', ...dayCells(dishes, [...weekdays, 6, 7], d => [d.price], [''])]);
  const names = ['Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat', 'Vasárnap'];
  return {
    name: `Etlap_${year}_${number}_hu.xls`,
    data: workbook({
      Étlap: [[`${number}. hét`, '', '', ...names.slice(0, 5).flatMap(name => [name, ''])], ...rows],
      Megrendelőlap: [['Név']],
      Árak: [['Kód', 'Heti', ...names], ...prices],
    }),
  };
}
