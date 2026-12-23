import { CalendarDays, Check, ChevronDown, SlidersHorizontal, Soup, Utensils } from 'lucide-react';
import { activeFilters } from '../../core/filters.ts';
import type { PlannerAction, PlannerView } from '../../core/planner.ts';
import type { Preferences, PublishedWeek, WeekKey } from '../../core/types.ts';
import { weekOptionLabel } from '../../core/weeks.ts';
import { DayChoices } from '../components/DayChoices.tsx';
import { MenuFile } from '../components/MenuFile.tsx';
import { sinceLabel } from '../format.ts';
import { useMediaQuery } from '../useMediaQuery.ts';

/** Step 1: choose the delivery week and its days. The step bar's Tovább button submits this form. */
export function WeekScreen({
  view,
  weeks,
  openedAt,
  demo,
  onOpenFile,
  dispatch,
  preferences,
  onOpenSettings,
}: {
  view: PlannerView;
  weeks: PublishedWeek[];
  /** When the week's spreadsheet was opened, or null for an invented week. */
  openedAt: string | null;
  /** The menu is invented, so the notice does not attribute it to Teletál. */
  demo: boolean;
  onOpenFile(file: File): Promise<void>;
  dispatch(action: PlannerAction): void;
  preferences: Preferences;
  onOpenSettings(): void;
}) {
  const { week, availableDays, selectedDays, eligible } = view;
  // Measured: full month names fit the selector from about 420px; phones get short ones.
  const wide = useMediaQuery('(min-width: 480px)');
  const selectWeek = (key: WeekKey) => dispatch({ type: 'chooseWeek', week: key });
  return (
    <main className="setup">
      <div className="setup-grid">
        <section className="welcome">
          <div className="welcome-copy">
            <h1>Tervezd meg a heti menüdet!</h1>
            <p>
              Napról napra válassz egy Teletál-menüt, vagy állítsd össze a sajátodat fogásonként – a végén egyben a kosárba
              teheted.
            </p>
          </div>
          <div className="deck-art" aria-hidden="true">
            <div className="art-card art-card-left">
              <Soup size={40} strokeWidth={1.4} />
            </div>
            <div className="art-card art-card-right">
              <CalendarDays size={42} strokeWidth={1.4} />
            </div>
            <div className="art-card art-card-front">
              <span className="art-plate">
                <Utensils size={44} strokeWidth={1.55} />
              </span>
              <span className="art-lines">
                <i />
                <i />
              </span>
              <span className="art-check">
                <Check size={23} strokeWidth={2.5} />
              </span>
            </div>
          </div>
        </section>
        <form
          id="week-selection"
          className="settings-card week-card"
          onSubmit={event => {
            event.preventDefault();
            if (eligible.length) dispatch({ type: 'navigate', step: 'meals' });
          }}
        >
          <div className="settings-heading">
            <span className="section-icon">
              <CalendarDays size={21} />
            </span>
            <h2>Hét kiválasztása</h2>
          </div>
          <MenuFile onOpen={onOpenFile} />
          <label htmlFor="week">Kiszállítás hete</label>
          <div className="select-wrap">
            <CalendarDays size={18} aria-hidden="true" />
            <select id="week" value={week} disabled={!weeks.length} onChange={event => selectWeek(event.target.value)}>
              {!week && <option value="">Nincs megnyitott étlap</option>}
              {weeks.map(({ key }) => (
                <option key={key} value={key}>
                  {weekOptionLabel(key, wide ? 'long' : 'short')}
                </option>
              ))}
            </select>
            <ChevronDown size={18} aria-hidden="true" />
          </div>
          {openedAt && <p className="menu-updated">Étlap megnyitva: {sinceLabel(openedAt)}</p>}
          {week && (
            <DayChoices
              label="Rendelési napok"
              selected={selectedDays}
              available={availableDays}
              onChange={days => dispatch({ type: 'setWeekDays', days })}
            />
          )}
          <FilterSummary preferences={preferences} onOpenSettings={onOpenSettings} />
          {!week && <p role="status">Nyisd meg a következő hét étlapját.</p>}
          {week && !eligible.length && (
            <p role="status">
              {availableDays.length ? 'Válassz legalább egy rendelhető napot.' : 'Erre a hétre már nem rendelhetsz.'}
            </p>
          )}
        </form>
      </div>
      <p className="unofficial-notice">
        Nem hivatalos alkalmazás, nem áll kapcsolatban a <span>Teletál Ételfutár Kft.-vel</span>.
        {!demo && ' Az étlap a Teletál tulajdona.'}
      </p>
    </main>
  );
}

/** The filters the settings turn on, so a first-time user finds the settings and a returning one sees what applies. */
function FilterSummary({ preferences, onOpenSettings }: { preferences: Preferences; onOpenSettings(): void }) {
  const filters = activeFilters(preferences);
  return (
    <div className="filter-summary">
      <SlidersHorizontal size={18} aria-hidden="true" />
      <p>
        {filters.length ? (
          <>
            <b>Szűrők:</b> {filters.join('; ')}.
          </>
        ) : (
          'Heti költségkeretet adhatsz meg, és Teletál-kódokat zárhatsz ki.'
        )}
      </p>
      <button type="button" className="text-button" onClick={onOpenSettings}>
        {filters.length ? 'Módosítás' : 'Beállítás'}
      </button>
    </div>
  );
}
