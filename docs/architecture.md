# Architecture

Tálválogató is a React single-page app with a small server for the user's own computer. It has five parts in one package:
- a platform-neutral core
- a reader for the weekly spreadsheet Teletál offers for download
- invented menus, for trying the app without a spreadsheet
- the web app
- a local server that adds the dishes' details from Teletál

esbuild bundles the web app into static files. `npm start` serves them on the user's computer together with the details. Cloudflare Pages serves the same app without a server and without details.

```
Teletál's weekly spreadsheet (downloaded by the user)
      │ opened or dropped
      ▼
browser                                          the user's computer
┌───────────────────────────────────────┐        ┌──────────────────────────┐
│ src/menu-file ── a week's menu ──┐    │        │ src/server               │
│ src/demo ── invented menus ──────┤    │        │ one request at a time    │     teletal.hu
│                                  ▼    │  /api  │        │                 │     ┌───────────┐
│ src/web:  App ── Planner ── screens ──┼───────▶│ src/details ◀────────────┼─────│ dish page │
│                     │                 │        │        │                 │     └───────────┘
│                     ▼                 │        │        ▼                 │
│ src/core: reducer, rules              │        │ local/details: kept pages│
│ localStorage: menus, plans, settings  │        └──────────────────────────┘
└───────────────────────────────────────┘
```

## Core

`src/core` holds plain types and functions with no browser or Node dependencies.
- `weeks.ts` handles ISO weeks and Budapest dates.
- `planning.ts` holds the rules for decks, the spending limit, decisions, and cart lines.
- `filters.ts` holds the rule of the code exclusions, which every deck, pick and order check uses, and joins the allergens of a card's dishes.
- `calories.ts` adds up calories and counts the dishes that have none.
- `custom.ts` holds the rules for a day's tray: rows of Teletál set menus and single dishes, each added empty and then filled.
- `planner.ts` holds the planning flow as `reducePlanner(state, action, context)`, with `plannerView(state, context)` deriving everything the screens show. The context carries what the core cannot know itself: the weeks with a menu, the active week's dishes, and the current time.

## Menus

`src/menu-file/workbook.ts` opens the spreadsheet with SheetJS and passes two of its sheets to `menu.ts` as rows: `Étlap` with the dishes, and `Árak` with a price for every line and day. A line can be ordered on a day when it has a price. The line's category decides which tray row it fills. The week's number is in the file; the year comes from the file's name, or is the one nearest to today.

The sheet has names for weekdays only. Weekend lines have prices without a name and are marked `unnamed`.

`src/demo/menu.ts` invents menus in the same shape, with calories, ingredients and allergens but no photos, for the current week and the three after it. A week's menu depends only on its key.

## Details

A dish's calories, photo, ingredients and allergens are on a page Teletál shows for one line of the menu; week, day and code are enough to ask for it. A browser may not read it from another site, so the local server does.

- `src/details/dish-page.ts` reads the page with cheerio.
- `src/server/details.ts` requests pages one at a time and keeps each on disk as Teletál sent it, so a better reader also applies to pages already there. A failed answer is not kept.
- `src/server/api.ts` answers `/api/details?week=…&day=…&code=…` for the app's own page only.
- `src/web/details-queue.ts` decides what to ask for next: first the cards on screen, then dishes on the plan. Each list replaces the one before, so leaving a deck drops what has not started.

## Web app

`App.tsx` holds the menus. It shows the invented ones until the first spreadsheet is opened, and loads the reader only when it is needed. `Planner.tsx` owns the planner state for one set of menus and passes `dispatch` and the derived view to one screen per step; it starts over with each opened file, on that file's week.

Loaded details are joined to the week's dishes and to the planned ones when they are shown, so a dish can be picked before its details arrive. Saved plans keep them.

Menus, plans, one per week, and settings are saved to `localStorage` after every change. The plans for the invented menus have a key of their own. Picks go to Teletál through a bookmark that runs on teletal.hu and updates its cart; with invented menus the cart is left out.

## Key decisions

- **Folders instead of workspaces.** One app and one build; the folder boundary keeps the core platform-neutral without package wiring.
- **The planning flow is a reducer in the core.** The flow's rules are unit tested without a browser, and screens stay thin.
- **The user brings the menu.** Teletál's legal notice does not allow republishing its menu without written permission, and it has no public API. Its spreadsheet is one download per week, holds every orderable line with its price, and never leaves the user's browser.
- **Details load as they are seen.** A week has over three hundred lines, and a person looks at a few dozen. Loading only those keeps the load on Teletál's site close to that of someone browsing it.
- **The server runs on the user's own computer.** Keeping Teletál's pages for oneself is allowed, republishing them is not. That is why the published site has no details.
- **Filters use only what the spreadsheet has.** Prices and codes are known for every line. Calories and allergens are known only for the dishes seen so far, so there is no calorie limit, diet or allergen filter; the calories that are known are added up.
- **Invented and real plans are stored apart.** The two can use the same codes, and an invented dish must never reach the cart as a real one.
- **SheetJS for the old Excel format.** Teletál publishes `.xls`, a binary format few libraries read. SheetJS reads it in the browser; it is a chunk of its own, because it is larger than the rest of the app.
- **Cart handoff through a bookmark.** Only a script running on teletal.hu can use the signed-in Teletál session.
- **Data stays in the browser.** There are no accounts, and the local server keeps nothing but Teletál's pages.
- **TypeScript checked by `tsc`, run directly by Node.** esbuild strips types for the bundle, and Node runs the `.ts` server and tests without a build step.
