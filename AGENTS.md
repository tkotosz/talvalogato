# Tálválogató

A Teletál weekly meal planner: a React app that runs on the weekly spreadsheet the user downloads from Teletál, or on invented dishes until they open one. The user interface is Hungarian; code, comments and docs are American English.

## Commands

- `npm run dev`: local server with live reload on http://127.0.0.1:4173 (`TALVALOGATO_PORT` changes the port)
- `npm run format`: Prettier; `npm run lint` fails on unformatted files
- `npm run lint`, `npm run typecheck`, `npm test`: run all three before committing; CI runs them on every pull request
- `npm run test:e2e`: browser walkthrough on spreadsheets with invented dishes, run after UI or flow changes; it needs Chrome (or `TALVALOGATO_CHROME`)
- `npm run build:pages`: the static site CI deploys

## Layout

- `src/core/`: platform-neutral types and rules (`types.ts`, `weeks.ts`, `planning.ts`, `courses.ts`, `allergens.ts`, `calories.ts`, `filters.ts`, `custom.ts`, `generate.ts`) and the planning flow as a reducer (`planner.ts`). Imports nothing from the other folders.
- `src/menu-file/`: turns Teletál's spreadsheet into a week's menu. `workbook.ts` opens the file with SheetJS, `menu.ts` reads its rows.
- `src/demo/`: the invented menus.
- `src/details/`: reads the page Teletál shows for one dish: calories, photo, ingredients and allergens (`dish-page.ts`, with the allergen words in `allergens.ts`). The app does not ask for these pages yet.
- `src/web/`: the React app. `App.tsx` holds the menus and opens files; `Planner.tsx` wires the reducer and dialogs for one set of menus; `screens/` has one file per step; `components/` the shared parts; `cart-shortcut.ts` the cart bookmark.
- `test/`: unit tests (`*.test.ts`), the end-to-end walkthrough (`e2e/`), and the spreadsheets with invented dishes they open (`invented-menu.ts`).
- `scripts/`: the esbuild build and the dev server. `public/`: static files and the service worker.

## Rules that are easy to break

- **Flow changes go through the reducer.** Add an action to `reducePlanner` and a unit test in `test/planner.test.ts`; screens only dispatch actions and render `plannerView`. The reducer has no randomness: generated menus come from a seed the starting action carries, continued in the day's draft, so the same seed gives the same menus.
- **The cart bookmark runs on teletal.hu.** `importOnTeletal` is serialized with `toString()`, so it must not use imports or anything outside its own body. The link carries `{ v, id, year, week, lines }` as base64url after `#talvalogato=`. A change the saved bookmark cannot handle raises `cartLinkVersion` and the bookmark's `supportedVersion` together, so an old bookmark asks to be saved again; say so in the pull request. Keep the bookmark's own constants in step with the exported ones, and cover changes in `test/cart-shortcut.test.ts`.
- **Weekend days.** Teletál delivers on weekdays only; weekend meals arrive with Friday's delivery and follow Friday's ordering deadline. A weekend day offers the lines Teletál publishes for that day and Friday's lines for codes without a weekend line (`dayCandidates`). Cart lines keep the real day.
- **Availability comes from the spreadsheet.** A day is orderable when its date allows it (Budapest time, not today or tomorrow) and a line can be ordered on it when the `Árak` sheet has a price for that day. A line of the `Étlap` sheet without one is a closed day or left over from an earlier promotion. Do not add time-of-day deadlines without checking Teletál's ordering terms.
- **Teletál's data stays out of the repository.** Its legal notice does not allow republishing its menu without written permission. Never commit a real spreadsheet, or real dish names, prices or photo links, in code, tests, screenshots or pull requests; `*.xls` and `local/` are git-ignored. Tests build their spreadsheets from invented dishes, and no test contacts Teletál.
- **Invented dishes never reach the cart.** Their codes can match real ones, so their plans have their own storage key and the cart is left out while they are shown. Keep the two apart.
- **The spreadsheet reader is tolerant about dishes and strict about the file.** An unknown category is a main course rather than an error, but a file without the week, the days or any price is refused with a `MenuFileError`, whose message is shown to the user. After changing it, compare its result with a few real weeks.
- **Allergens fail closed.** A course's `allergens` is an empty list only when Teletál wrote `-`. A missing or empty list, a part of the course without its own list, or an allergen name or bold ingredient that matches no allergen makes it `null`, and `null` or a missing field counts as unknown. Keep it that way: a wrong "none" can harm someone. Unknown words are reported as warnings; add them to the word table in `src/details/allergens.ts` with a test.
- **Every filter goes through `dishIssue`** (`src/core/filters.ts`): the decks, the lists, generated menus, picks and the overview all ask it. Only filter by what the spreadsheet has: details are not known for every dish. A new filter is added there, not in one deck.
- **Allergen wording stays careful.** The interface never calls a dish allergen-free or safe; it shows allergens "a Teletál szerint" and asks to check them on Teletál. The overview and the cart dialog always ask to check the allergens and the prices on Teletál before ordering, in one note. Keep the README's Allergens section in step.
- **Saved data.** `src/web/storage.ts` has the `localStorage` keys: the opened menus, their plans, the invented menus' plans and the preferences. Weeks that have ended are dropped. Changing a saved shape needs a new key or a migration in `restorePlans`, `restorePlan` and `restorePreferences`.
- **SheetJS comes from its own address.** The `xlsx` package on npm is an old version with known vulnerabilities, so `package.json` has the address of the current one, and `.npmrc` allows it. Dependabot does not update it.
- **TypeScript 6.** typescript-eslint does not support TypeScript 7 yet; keep `typescript` on 6.x until it does.
