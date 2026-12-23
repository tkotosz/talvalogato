import { useState } from 'react';
import { Wallet } from 'lucide-react';
import { restorePreferences, validWeeklyBudget } from '../../core/planning.ts';
import type { CatalogDish, Preferences } from '../../core/types.ts';
import { money } from '../format.ts';
import { CodeFilter } from './CodeFilter.tsx';

/** Preferences while being edited: the number field can be empty. */
type Draft = Omit<Preferences, 'weeklyBudget'> & {
  weeklyBudget: number | '';
};

const numberValue = (input: HTMLInputElement) => (input.value === '' ? '' : input.valueAsNumber);

export function PreferencesForm({
  preferences,
  catalog,
  onSave,
}: {
  preferences: Preferences;
  /** The active week's dishes, which list the menu codes, or null without a menu. */
  catalog: CatalogDish[] | null;
  onSave(preferences: Preferences): void;
}) {
  const [draft, setDraft] = useState<Draft>(preferences);
  const change = <Key extends keyof Draft>(key: Key, value: Draft[Key]) => setDraft(current => ({ ...current, [key]: value }));
  const validSpending = validWeeklyBudget(draft);
  const canSave = !draft.limitSpending || validSpending;
  return (
    <form
      className="preferences-form"
      onSubmit={event => {
        event.preventDefault();
        if (canSave) onSave(restorePreferences(draft));
      }}
    >
      <label className="preference-toggle">
        <input type="checkbox" checked={draft.limitSpending} onChange={event => change('limitSpending', event.target.checked)} />
        Heti költségkeret
      </label>
      {draft.limitSpending && (
        <>
          <div className="number-fields">
            <label htmlFor="weekly-budget">
              Egy hétre legfeljebb
              <span className="field-wrap">
                <input
                  id="weekly-budget"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  required
                  value={draft.weeklyBudget}
                  onChange={event => change('weeklyBudget', numberValue(event.target))}
                />
                <span>Ft</span>
              </span>
            </label>
          </div>
          {validSpending ? (
            <div className="budget-note">
              <Wallet size={19} aria-hidden="true" />
              <strong>
                Hetente legfeljebb {money(draft.weeklyBudget as number)}. A kereten felüli ételeket kérésre megmutatjuk.
              </strong>
            </div>
          ) : (
            <p className="form-error" role="status">
              Adj meg egy pozitív egész összeget forintban.
            </p>
          )}
        </>
      )}
      <label className="preference-toggle">
        <input type="checkbox" checked={draft.filterCodes} onChange={event => change('filterCodes', event.target.checked)} />
        Teletál-kódok szűrése
      </label>
      {draft.filterCodes &&
        (catalog ? (
          <CodeFilter catalog={catalog} excludedCodes={draft.excludedCodes} onChange={codes => change('excludedCodes', codes)} />
        ) : (
          <p role="status">A kódlista az étlap megnyitása után jelenik meg.</p>
        ))}
      <div className="modal-actions">
        <button type="submit" className="button primary" disabled={!canSave}>
          Mentés
        </button>
      </div>
    </form>
  );
}
