import { ChevronRight, Flame, Truck, Wallet } from 'lucide-react';
import { calorieSum, type CalorieSum } from '../../core/calories.ts';
import { emptyTray, pickedDishes, totalPrice, trayCourseNames } from '../../core/custom.ts';
import type { PlannerAction } from '../../core/planner.ts';
import { days, moneyLeft, selectionIssue } from '../../core/planning.ts';
import type { CustomDraft, Day, Dish, Plan, Preferences, WeekKey } from '../../core/types.ts';
import { CustomMenuCard } from '../components/CustomMenuCard.tsx';
import { MealCard } from '../components/MealCard.tsx';
import { WeekProgress } from '../components/WeekProgress.tsx';
import { caloriesTotal, money } from '../format.ts';
import { CustomDay } from './CustomDay.tsx';

/** Step 2: one day at a time, on the day's tray. A finished day shows its decision. */
export function MealsScreen({
  plan,
  day,
  eligible,
  catalog,
  preferences,
  done,
  custom,
  teletalWeek,
  dispatch,
  onOpenSettings,
}: {
  plan: Plan;
  day: Day;
  eligible: Day[];
  catalog: Dish[];
  preferences: Preferences;
  done: boolean;
  /** The day's tray in progress, or null before its first row. */
  custom: CustomDraft | null;
  /** The week whose Teletál menu the cards link to, or null for no links, as in the demo. */
  teletalWeek: WeekKey | null;
  dispatch(action: PlannerAction): void;
  onOpenSettings(): void;
}) {
  const picked = plan.slots[day];
  const issue = done && picked && selectionIssue(picked, day, eligible, catalog, preferences);
  const dayMoney = moneyLeft(plan, day, eligible, preferences);
  // The open tray counts in place of the day's saved pick, so the lines follow every change on it.
  const dayDishes = custom ? pickedDishes(custom) : (picked?.dishes ?? []);
  // The breadcrumb, while the tray has opened a row or an idea.
  const crumbs: { label: string; onClick?: () => void }[] = [];
  if (custom?.generator) {
    crumbs.push({ label: 'A nap menüje', onClick: () => dispatch({ type: 'cancelGenerated', day }) });
    crumbs.push({ label: 'Ötlet' });
  } else if (custom && typeof custom.stage === 'number' && custom.rows[custom.stage]) {
    crumbs.push({ label: 'A nap menüje', onClick: () => dispatch({ type: 'openStage', day, stage: 'overview' }) });
    crumbs.push({ label: trayCourseNames[custom.rows[custom.stage]!.course] });
  }

  return (
    <main className="picker" aria-label={`Napi válogatás · ${days[day - 1]}`}>
      <WeekProgress plan={{ ...plan, day }} eligible={eligible} onSelect={value => dispatch({ type: 'openDay', day: value })} />
      {dayDishes.length > 0 && <DayCalories sum={calorieSum(dayDishes)} />}
      {dayMoney !== null && (
        <WeekSpending spent={preferences.weeklyBudget - dayMoney + totalPrice(dayDishes)} limit={preferences.weeklyBudget} />
      )}
      {!done && crumbs.length > 0 && (
        <nav className="day-steps" aria-label="A napi válogatás lépései">
          <ol>
            {crumbs.map(({ label, onClick }, index) => {
              const current = index === crumbs.length - 1;
              return (
                <li key={label} aria-current={current ? 'step' : undefined}>
                  {index > 0 && <ChevronRight size={15} aria-hidden="true" />}
                  {current || !onClick ? (
                    <span>{label}</span>
                  ) : (
                    <button type="button" onClick={onClick}>
                      {label}
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      )}
      {/* Teletál delivers weekend meals with Friday's delivery. */}
      {day > 5 && (
        <p className="info-note" role="note">
          <Truck size={18} aria-hidden="true" />
          <span>A {day === 6 ? 'szombati' : 'vasárnapi'} ételek pénteken érkeznek, mert a Teletál hétvégén nem szállít.</span>
        </p>
      )}
      {done ? (
        <>
          <div className="deck">
            {picked?.kind === 'custom' ? (
              <CustomMenuCard option={picked} />
            ) : picked ? (
              <MealCard option={picked} teletalWeek={teletalWeek} />
            ) : (
              <div className="placeholder-card">
                <h2>Kihagytad ezt a napot</h2>
              </div>
            )}
          </div>
          {issue && <p className="selection-issue completed-day-issue">{issue}</p>}
        </>
      ) : (
        <CustomDay
          plan={plan}
          day={day}
          draft={custom ?? emptyTray()}
          catalog={catalog}
          preferences={preferences}
          money={dayMoney}
          teletalWeek={teletalWeek}
          dispatch={dispatch}
          onOpenSettings={onOpenSettings}
        />
      )}
    </main>
  );
}

/** The day's calories so far. */
function DayCalories({ sum }: { sum: CalorieSum }) {
  return (
    <p className="day-calories" aria-live="polite">
      <Flame size={17} aria-hidden="true" />
      <span>Ma {caloriesTotal(sum)}</span>
    </p>
  );
}

/** What the week's orderable days cost so far, against the weekly spending limit. */
function WeekSpending({ spent, limit }: { spent: number; limit: number }) {
  const over = spent > limit;
  return (
    <p className={over ? 'week-spending over' : 'week-spending'} aria-live="polite">
      <Wallet size={17} aria-hidden="true" />
      <span>
        Eddig {money(spent)} ·{' '}
        {over ? `${money(spent - limit)}-tal a heti keret felett` : `még ${money(limit - spent)} a heti keretből`}
      </span>
    </p>
  );
}
