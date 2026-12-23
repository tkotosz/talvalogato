import { useEffect, useState } from 'react';
import type { WeekKey } from '../core/types.ts';
import { upcomingWeeks, weekOptionLabel } from '../core/weeks.ts';
import { MenuFileError } from '../menu-file/menu.ts';
import { Planner } from './Planner.tsx';
import { loadMenus, saveMenus } from './storage.ts';

/**
 * Holds the menus of the spreadsheets the user opened. The planner starts over with each opened file, on its week; what
 * was planned is saved.
 */
export function App() {
  const [opened, setOpened] = useState(loadMenus);
  const [latest, setLatest] = useState<{ week: WeekKey; count: number }>({ week: '', count: 0 });
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(id);
  }, [notice]);

  /** Reads a spreadsheet and shows its week. The reader is loaded only now, because it is larger than the app itself. */
  async function openFile(file: File): Promise<void> {
    const { readMenuFile } = await import('../menu-file/workbook.ts');
    const now = new Date();
    const { week, dishes } = readMenuFile(await file.arrayBuffer(), file.name, now);
    const label = weekOptionLabel(week, 'short');
    if (!upcomingWeeks([{ key: week }], now).length) throw new MenuFileError(`Erre a hétre már nem rendelhetsz: ${label}.`);
    const next = { ...opened, [week]: { openedAt: now.toISOString(), dishes } };
    const saved = saveMenus(next);
    setOpened(next);
    setLatest(({ count }) => ({ week, count: count + 1 }));
    setNotice(saved ? `Megnyitva: ${label}` : 'Az étlap megnyílt, de a böngésző nem tudta elmenteni.');
  }

  return (
    <>
      <Planner key={latest.count} menus={opened} startWeek={latest.week} onOpenFile={openFile} onNotice={setNotice} />
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </>
  );
}
