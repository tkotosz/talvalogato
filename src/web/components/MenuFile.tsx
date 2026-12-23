import { useState, type DragEvent } from 'react';
import { ExternalLink, FileSpreadsheet } from 'lucide-react';
import { MenuFileError } from '../../menu-file/menu.ts';

/** Opens the weekly spreadsheet, chosen or dropped here, and says where to get it. */
export function MenuFile({ onOpen }: { onOpen(file: File): Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  async function open(file: File | undefined) {
    if (!file || busy) return;
    setBusy(true);
    setError('');
    try {
      await onOpen(file);
    } catch (problem) {
      setError(
        problem instanceof MenuFileError
          ? problem.message
          : 'Ezt a fájlt nem sikerült megnyitni. Frissítsd az oldalt, és próbáld újra.',
      );
    }
    setBusy(false);
  }

  // Without preventDefault on both, the browser would open the dropped file instead of the app.
  const over = (event: DragEvent, inside: boolean) => {
    event.preventDefault();
    setDragging(inside);
  };

  return (
    <section
      className={dragging ? 'menu-file dragging' : 'menu-file'}
      aria-label="Étlap megnyitása"
      onDragOver={event => over(event, true)}
      onDragLeave={event => over(event, false)}
      onDrop={event => {
        over(event, false);
        void open(event.dataTransfer.files[0]);
      }}
    >
      <p>
        Töltsd le a hét étlapját a{' '}
        <a href="https://www.teletal.hu/etlap" target="_blank" rel="noreferrer">
          Teletál oldaláról <ExternalLink size={13} aria-hidden="true" />
        </a>{' '}
        a <b>Letöltés / Nyomtatás</b> gombbal, aztán nyisd meg itt. A fájl nem hagyja el a böngésződet.
      </p>
      {!TALVALOGATO_DETAILS && (
        <p>
          A fájlban nincsenek fotók, kalóriák és allergének. Ha ezeket is látni szeretnéd,{' '}
          <a href="https://github.com/tkotosz/talvalogato#run-it-on-your-computer" target="_blank" rel="noreferrer">
            futtasd az appot a saját gépeden <ExternalLink size={13} aria-hidden="true" />
          </a>
          .
        </p>
      )}
      <label className="button secondary wide menu-file-button">
        <FileSpreadsheet size={18} aria-hidden="true" />
        {busy ? 'Megnyitás…' : 'Étlap megnyitása'}
        <input
          type="file"
          accept=".xls,.xlsx"
          disabled={busy}
          onChange={event => {
            void open(event.target.files?.[0]);
            // The same file can be chosen again after an error.
            event.target.value = '';
          }}
        />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
