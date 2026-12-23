import { read, utils } from 'xlsx';
import type { MenuWeek } from '../core/types.ts';
import { menuFromSheets, MenuFileError, type Cell } from './menu.ts';

const sheetNames = { dishes: 'Étlap', prices: 'Árak' };

/** Reads the weekly spreadsheet as downloaded from Teletál. Throws a MenuFileError when the file is something else. */
export function readMenuFile(data: ArrayBuffer, fileName: string, now = new Date()): MenuWeek {
  let sheets;
  try {
    sheets = read(data, { sheets: Object.values(sheetNames) }).Sheets;
  } catch (error) {
    throw new MenuFileError('Ezt a fájlt nem sikerült megnyitni. A Teletál heti étlapját Excel-fájlként töltsd le.', {
      cause: error,
    });
  }
  const rowsOf = (name: string) => {
    const sheet = sheets[name];
    if (!sheet) throw new MenuFileError(`Ez nem a Teletál heti étlapja: nincs benne „${name}” nevű munkalap.`);
    return utils.sheet_to_json<Cell[]>(sheet, { header: 1, defval: '' });
  };
  return menuFromSheets({ dishes: rowsOf(sheetNames.dishes), prices: rowsOf(sheetNames.prices) }, fileName, now);
}
