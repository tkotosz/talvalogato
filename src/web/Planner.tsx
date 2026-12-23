import { useEffect, useMemo, useState } from 'react';
import { Info, SlidersHorizontal, Smartphone, Utensils } from 'lucide-react';
import {
  dishesWithoutDetails,
  initialPlanner,
  plannerView,
  reducePlanner,
  withPlannedDetails,
  type PlannerAction,
  type PlannerContext,
} from '../core/planner.ts';
import { withDetails } from '../core/planning.ts';
import type { WeekKey } from '../core/types.ts';
import { upcomingWeeks } from '../core/weeks.ts';
import { CartDialogContent } from './components/CartDialog.tsx';
import { InstallButton } from './components/InstallButton.tsx';
import { Modal } from './components/Modal.tsx';
import { PreferencesForm } from './components/PreferencesForm.tsx';
import { StepBar, StepProgress, type DayAction } from './components/Steps.tsx';
import { appName } from './format.ts';
import { MealsScreen } from './screens/MealsScreen.tsx';
import { OverviewScreen } from './screens/OverviewScreen.tsx';
import { WeekScreen } from './screens/WeekScreen.tsx';
import { loadSaved, save, type OpenedMenu } from './storage.ts';
import { DetailsContext, useDetails, useWantedPlan } from './useDetails.ts';

type Dialog = 'preferences' | 'resetPlan' | 'install' | 'cart';

/** The planning flow over one set of menus: the opened ones, or the invented ones. */
export function Planner({
  demo,
  menus,
  startWeek,
  onOpenFile,
  onNotice,
}: {
  /** The menus are invented, so nothing may reach the Teletál cart. */
  demo: boolean;
  menus: Record<WeekKey, OpenedMenu>;
  /** The week to start on, or empty for the recommended one. */
  startWeek: WeekKey;
  onOpenFile(file: File): Promise<void>;
  onNotice(message: string): void;
}) {
  const [state, setPlanner] = useState(() => {
    const saved = loadSaved(demo);
    return { ...initialPlanner(saved.plans, saved.preferences), selectedWeek: startWeek };
  });
  const [calendarNow, setCalendarNow] = useState(() => new Date());
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const weekKeys = Object.keys(menus).map(key => ({ key }));
  const weeks = upcomingWeeks(weekKeys, calendarNow);
  // The catalog depends on the active week, which does not depend on the catalog.
  const { week } = plannerView(state, { weeks, catalog: null, now: calendarNow });
  const details = useDetails(week, TALVALOGATO_DETAILS && !demo);
  const { detailsOf } = details;
  const planner = useMemo(() => withPlannedDetails(state, detailsOf), [state, detailsOf]);
  const dishes = menus[week]?.dishes;
  const catalog = useMemo(
    () =>
      dishes?.map(dish => {
        const loaded = detailsOf(week, dish.id);
        return loaded ? withDetails(dish, loaded) : dish;
      }) ?? null,
    [dishes, week, detailsOf],
  );
  const view = plannerView(planner, { weeks, catalog, now: calendarNow });
  const { step, preferences } = planner;
  const { day, eligible, availableDays, order } = view;
  const showPicker = step === 'meals' && day !== undefined && catalog !== null;
  const closeDialog = () => setDialog(null);
  useWantedPlan(details, dishesWithoutDetails(view.plan));

  function dispatch(action: PlannerAction) {
    const now = new Date();
    const context: PlannerContext = { weeks: upcomingWeeks(weekKeys, now), catalog, now };
    setCalendarNow(now);
    setPlanner(current => reducePlanner(current, action, context));
  }

  useEffect(() => {
    const update = () => setCalendarNow(new Date());
    const timer = setInterval(update, 60_000);
    window.addEventListener('focus', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);

  useEffect(() => {
    if (!save(demo, planner.plans, planner.preferences)) onNotice('A böngésző nem tudta menteni a változtatásokat.');
  }, [demo, planner.plans, planner.preferences, onNotice]);

  const pickerDay = step === 'meals' ? day : null;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step, week, pickerDay]);

  const customStage = showPicker && !view.dayDone ? view.custom?.stage : undefined;
  // A row's deck or list is open: the stage is the row's index.
  const inCourseDeck = typeof customStage === 'number';
  const canReset = view.hasSavedProgress;
  const dayAction: DayAction | null = !showPicker
    ? step !== 'meals' && canReset
      ? { label: 'Újrakezdés', onClick: () => setDialog('resetPlan') }
      : null
    : view.dayDone
      ? { label: 'Nap szerkesztése', onClick: () => dispatch({ type: 'openDay', day, edit: true }) }
      : inCourseDeck
        ? { label: 'Nem kérek', onClick: () => dispatch({ type: 'clearCourse', day }) }
        : null;

  // The meal picker moves through the days in calendar order; a row's deck or list, or an idea, returns to the tray first.
  const { previousDay, nextDay } = view;
  const mealsNext =
    nextDay !== undefined
      ? { label: 'Következő nap', go: () => dispatch({ type: 'openDay', day: nextDay }) }
      : { label: 'Áttekintés', go: () => dispatch({ type: 'navigate', step: 'overview' }) };
  const mealsBack =
    customStage !== undefined && customStage !== 'overview'
      ? { label: 'Vissza', go: backInCustomDay }
      : previousDay !== undefined
        ? { label: 'Előző nap', go: () => dispatch({ type: 'openDay', day: previousDay }) }
        : { label: 'Vissza', go: () => dispatch({ type: 'navigate', step: 'week' }) };

  function backInCustomDay() {
    if (customStage === 'generated') return dispatch({ type: 'cancelGenerated', day: day! });
    dispatch({ type: 'openStage', day: day!, stage: 'overview' });
  }

  const screens = (
    <>
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <span className="brand-icon">
              <Utensils size={20} />
            </span>
            <span className="brand-text">
              <span>{appName}</span>
              <span className="brand-version">{TALVALOGATO_VERSION}</span>
            </span>
          </div>
          <div className="header-actions">
            <button type="button" className="quiet-button" aria-label="Beállítások" onClick={() => setDialog('preferences')}>
              <SlidersHorizontal size={17} />
              <span>Beállítások</span>
            </button>
            <InstallButton onAppleHelp={() => setDialog('install')} />
          </div>
        </div>
      </header>
      {demo && (
        <p className="demo-banner" role="note">
          <Info size={18} aria-hidden="true" />
          <span>
            <b>Bemutató étlap.</b> Az ételek kitaláltak, ezért a kosárba küldés ki van kapcsolva. A saját hetedhez nyisd meg a
            Teletál étlapját a Hét lépésben.
          </span>
        </p>
      )}
      <StepProgress step={step} onNavigate={target => dispatch({ type: 'navigate', step: target })} />
      {step === 'week' ? (
        <WeekScreen
          view={view}
          weeks={weeks}
          openedAt={menus[week]?.openedAt ?? null}
          demo={demo}
          onOpenFile={onOpenFile}
          dispatch={dispatch}
          preferences={preferences}
          onOpenSettings={() => setDialog('preferences')}
        />
      ) : order ? (
        <OverviewScreen
          view={view}
          preferences={preferences}
          onNotice={onNotice}
          onViewDay={value => dispatch({ type: 'openDay', day: value })}
        />
      ) : showPicker ? (
        <MealsScreen
          key={week + ':' + day + ':' + view.editing}
          plan={view.plan}
          day={day}
          eligible={eligible}
          catalog={catalog}
          preferences={preferences}
          done={view.dayDone}
          custom={view.custom}
          // The demo's dishes are invented, so they do not link to Teletál.
          teletalWeek={demo ? null : week}
          dispatch={dispatch}
          onOpenSettings={() => setDialog('preferences')}
        />
      ) : (
        <main className={step === 'overview' ? 'review' : 'picker'}>
          <div className="placeholder-card" role="status">
            <h2>
              {availableDays.length > 0 && !eligible.length
                ? 'Válassz rendelési napokat a Hét lépésben.'
                : 'Erre a hétre már nem rendelhetsz.'}
            </h2>
          </div>
        </main>
      )}
      <StepBar
        nextLabel={
          step === 'week' ? (canReset ? 'Folytatás' : 'Válogatás indítása') : step === 'meals' ? mealsNext.label : undefined
        }
        step={step}
        dayAction={dayAction}
        nextHidden={demo && step === 'overview'}
        backLabel={step === 'meals' ? mealsBack.label : undefined}
        onBack={() => (step === 'meals' ? mealsBack.go() : dispatch({ type: 'navigate', step: 'meals' }))}
        onNext={() =>
          step === 'overview'
            ? setDialog('cart')
            : step === 'meals'
              ? mealsNext.go()
              : dispatch({ type: 'navigate', step: 'overview' })
        }
        disabled={step === 'week' ? !eligible.length : step === 'overview' && !order?.lines.length}
      />
      {dialog === 'preferences' && (
        <Modal name="Beállítások" onClose={closeDialog} className="preferences-dialog">
          <PreferencesForm
            preferences={preferences}
            catalog={catalog}
            onSave={value => {
              dispatch({ type: 'savePreferences', preferences: value });
              closeDialog();
            }}
          />
        </Modal>
      )}
      {dialog === 'resetPlan' && (
        <Modal name="Újrakezded a heti válogatást?" onClose={closeDialog}>
          <p>A hét mentett választásai és válogatási előzményei törlődnek.</p>
          <div className="modal-actions">
            <button type="button" className="button secondary" onClick={closeDialog}>
              Mégse
            </button>
            <button
              type="button"
              className="button primary"
              onClick={() => {
                dispatch({ type: 'resetWeek' });
                closeDialog();
              }}
            >
              Újrakezdés
            </button>
          </div>
        </Modal>
      )}
      {dialog === 'install' && (
        <Modal name={`A ${appName} telepítése`} onClose={closeDialog}>
          <p>
            <Smartphone size={19} className="inline-icon" /> iPhone-on nyisd meg az oldalt a Safariban, és a Megosztás menüben
            válaszd a <b>Hozzáadás a Főképernyőhöz</b> lehetőséget. Ha megjelenik, kapcsold be a <b>Megnyitás webappként</b>{' '}
            beállítást.
          </p>
        </Modal>
      )}
      {dialog === 'cart' && !demo && (
        <Modal name="Ételek küldése a Teletál-kosárba" onClose={closeDialog}>
          {catalog && <CartDialogContent plan={view.plan} catalog={catalog} preferences={preferences} />}
        </Modal>
      )}
    </>
  );
  return details.context ? <DetailsContext value={details.context}>{screens}</DetailsContext> : screens;
}
