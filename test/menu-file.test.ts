import assert from 'node:assert/strict';
import test from 'node:test';
import { menuDeck } from '../src/core/planning.ts';
import { menuFromSheets, MenuFileError, type Cell, type MenuSheets } from '../src/menu-file/menu.ts';
import { readMenuFile } from '../src/menu-file/workbook.ts';
import { workbook } from './invented-menu.ts';

// Every dish, price and week here is invented; only the layout is that of Teletál's weekly spreadsheet.
const now = new Date('2026-11-21T10:00:00Z');
const fileName = 'Etlap_2026_48_hu.xls';

/** A row of the dish sheet: code, category, meal, then each weekday's dish with its price next to it. */
const dishRow = (code: string, category: string, dishes: string[], meal = ''): Cell[] => [
  code,
  category,
  meal,
  ...dishes.flatMap(dish => [dish, '']),
];
const dishHeader: Cell[] = ['48. hét', '', '', 'Hétfő', '', 'Kedd', '', 'Szerda', '', 'Csütörtök', '', 'Péntek', ''];
const priceHeader: Cell[] = ['Kód', 'Heti', 'Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat', 'Vasárnap'];
const week = (name: string) => ['hétfői', 'keddi', 'szerdai', 'csütörtöki', 'pénteki'].map(day => `${day} ${name}`);
const weekdays = (price: number): Cell[] => ['', price, price, price, price, price];

function sheets(changes: Partial<MenuSheets> = {}): MenuSheets {
  return {
    dishes: [
      dishHeader,
      dishRow('A1', 'Levesek', week('répaleves')),
      dishRow('F1', 'Főételek\n5 napra: 9 500 Ft', week('tökfasírt,  rizs')),
      dishRow('P', 'Menü', week('almaleves,\nsült tök')),
    ],
    prices: [priceHeader, ['A1', ...weekdays(900)], ['F1', ...weekdays(1900)], ['P', ...weekdays(2100)]],
    ...changes,
  };
}
const read = (changes?: Partial<MenuSheets>, name = fileName) => menuFromSheets(sheets(changes), name, now);

test('each line with a price becomes a dish of that day, with its category and tray row', () => {
  const menu = read();
  assert.equal(menu.week, '2026-W48');
  assert.equal(menu.dishes.length, 15);
  assert.deepEqual(
    menu.dishes.filter(dish => dish.day === 1),
    [
      {
        id: '1:A1',
        day: 1,
        code: 'A1',
        name: 'hétfői répaleves',
        price: 900,
        category: 'Levesek',
        menuName: 'Levesek',
        course: 'soup',
        kcal: null,
      },
      {
        id: '1:F1',
        day: 1,
        code: 'F1',
        name: 'hétfői tökfasírt, rizs',
        price: 1900,
        category: 'Főételek',
        menuName: 'Főételek',
        course: 'main',
        kcal: null,
      },
      {
        id: '1:P',
        day: 1,
        code: 'P',
        name: 'hétfői almaleves / sült tök',
        price: 2100,
        category: 'Menük',
        menuName: 'Menü 1',
        course: null,
        kcal: null,
      },
    ],
  );
});

test('the category decides the tray row', () => {
  const categories = {
    B1: ['Pékáru és ZabKása', 'breakfast'],
    D1: ['Hidegkonyhai készítmények', 'cold'],
    W1: ['Savanyúság', 'pickle'],
    X: ['Kenyércipó', 'bread'],
    S1: ['Desszert és sütemény', 'dessert'],
    NF1: ['Italok', 'drink'],
    H1: ['Tésztás ételek', 'main'],
    TVE1: ['', 'soup'],
    TV2: ['', 'main'],
  } as const;
  const { dishes } = read({
    dishes: [dishHeader, ...Object.entries(categories).map(([code, [category]]) => dishRow(code, category, week(code)))],
    prices: [priceHeader, ...Object.keys(categories).map(code => [code, ...weekdays(1000)])],
  });
  assert.deepEqual(
    Object.fromEntries(dishes.map(dish => [dish.code, dish.course])),
    Object.fromEntries(Object.entries(categories).map(([code, [, course]]) => [code, course])),
  );
  assert.equal(dishes.find(dish => dish.code === 'TV2')?.category, 'Vega & vegán');
});

test('a full-day menu joins the rows of its meals, and the insulin-resistance menu has them all in one cell', () => {
  const tagged = '<ebed>zöldborsóleves,\n\ntöltött\ntök,</ebed><vacsora>padlizsánkrém</vacsora>';
  const { dishes } = read({
    dishes: [
      dishHeader,
      dishRow('Z10', 'Full Day menü', week('zabkása'), 'Reggeli'),
      dishRow('', '', week('lencsefőzelék'), 'Ebéd'),
      dishRow('', '', week('körtés túró'), 'Vacsora'),
      dishRow('IR', 'Inzulinrezisztens étrend', Array<string>(5).fill(tagged), 'Ebéd'),
      dishRow('', '', week('ismétlés'), 'Vacsora'),
    ],
    prices: [priceHeader, ['Z10', ...weekdays(4000)], ['IR', ...weekdays(3500)]],
  });
  const [fullDay, insulin] = dishes;
  assert.equal(fullDay!.name, 'hétfői zabkása / hétfői lencsefőzelék / hétfői körtés túró');
  assert.equal(menuDeck(fullDay!), 'fullDay');
  assert.equal(insulin!.name, 'zöldborsóleves / töltött tök / padlizsánkrém');
  assert.equal(insulin!.menuName, 'Inzulinrezisztens menü (85 g CH/nap)');
  assert.equal(menuDeck(insulin!), 'lunch');
});

test('names lose the HTML some cells contain', () => {
  const { dishes } = read({
    dishes: [dishHeader, dishRow('F1', 'Főételek', week('<b>tökfasírt</b>, <br> rizs'))],
    prices: [priceHeader, ['F1', ...weekdays(1900)]],
  });
  assert.equal(dishes[0]!.name, 'hétfői tökfasírt , rizs');
});

test('a line without a price cannot be ordered that day, and a weekend line has a price but no name', () => {
  const { dishes } = read({
    dishes: [dishHeader, dishRow('Z10', 'Full Day menü', week('zabkása')), dishRow('O3', 'Régi ajánlat', week('vendégváró'))],
    prices: [priceHeader, ['Z10', '', 4000, '', 0, 4000, 4000, 4100, 4200], ['G9', ...weekdays(1000)]],
  });
  assert.deepEqual(
    dishes.map(({ day, code, price, unnamed }) => [day, code, price, unnamed]),
    [
      [1, 'Z10', 4000, undefined],
      [4, 'Z10', 4000, undefined],
      [5, 'Z10', 4000, undefined],
      [6, 'Z10', 4100, true],
      [7, 'Z10', 4200, true],
    ],
  );
  assert.equal(dishes.at(-1)!.name, 'Full Day menü');
});

test('the year comes from the file name, or is the one nearest to today', () => {
  const header = (number: number): Cell[] => [`${number}. hét`, ...dishHeader.slice(1)];
  const weekIn = (number: number, name: string, today: string) =>
    menuFromSheets(sheets({ dishes: [header(number), ...sheets().dishes.slice(1)] }), name, new Date(today)).week;
  assert.equal(weekIn(1, 'Etlap_2027_1_hu.xls', '2026-12-23T10:00:00Z'), '2027-W01');
  assert.equal(weekIn(1, 'etlap.xls', '2026-12-23T10:00:00Z'), '2027-W01');
  assert.equal(weekIn(53, 'etlap.xls', '2027-01-02T10:00:00Z'), '2026-W53');
  assert.equal(weekIn(48, 'Etlap_2027_1_hu.xls', '2026-11-21T10:00:00Z'), '2026-W48', 'a name for another week is ignored');
});

test('a spreadsheet without a week, days or prices is refused with a message', () => {
  assert.throws(() => read({ dishes: [['Étlap'], ...sheets().dishes.slice(1)] }), MenuFileError);
  assert.throws(() => read({ dishes: [['48. hét'], ...sheets().dishes.slice(1)] }), /nem találhatók a hét napjai/);
  assert.throws(() => read({ prices: [priceHeader] }), /nincs rendelhető étel/);
});

test('an Excel file is read like its sheets', () => {
  const { dishes, prices } = sheets();
  assert.deepEqual(readMenuFile(workbook({ Étlap: dishes, Megrendelőlap: [['név']], Árak: prices }), fileName, now), read());
});

test('another spreadsheet or another kind of file is refused with a message', () => {
  assert.throws(() => readMenuFile(workbook({ Munka1: [['x']] }), 'x.xls', now), MenuFileError);
  const text = new TextEncoder().encode('<!doctype html><title>Nem étlap</title>').buffer as ArrayBuffer;
  assert.throws(() => readMenuFile(text, 'x.xls', now), MenuFileError);
});
