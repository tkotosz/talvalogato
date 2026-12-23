# Tálválogató

Tálválogató is an installable planner for Teletál. Open the week's menu, the spreadsheet Teletál offers for download, then put each day together on a tray: Teletál menus, soups, mains, and extras such as bread, dessert or a drink, as many of each as you like. Menus, soups and mains are picked by swiping through them, extras from a list, or an idea fills the empty rows. Review the week and send it to the Teletál cart, which shows the final prices.

The settings dialog saves a weekly spending limit and menu-code exclusions across weeks. The limit hides what does not fit what is left, and shows the rest when asked; going over it is pointed out but still goes to the cart. Each Teletál menu, and each dish of your own menu, uses one order line; a row can order up to nine portions of its dish.

Tálválogató is an unofficial app and is not affiliated with Teletál Ételfutár Kft. It comes without Teletál's menu: you open the spreadsheet yourself.

## Run it on your computer

This is the way to see photos, calories, ingredients and allergens: `npm start` loads them from Teletál while you browse, with nothing to set up. The [published site](https://talvalogato.pages.dev) shows names and prices only.

It needs [Node.js](https://nodejs.org/) 26.

```sh
git clone https://github.com/tkotosz/talvalogato.git
cd talvalogato
npm ci
npm start
```

Open the printed address, http://127.0.0.1:4173. The app answers only on your own computer. Ctrl+C stops it; next time, `npm start` is enough. After pulling a newer version, run `npm ci` again.

## Open a week's menu

1. On [Teletál's menu page](https://www.teletal.hu/etlap), choose the week and download its menu with **Letöltés / Nyomtatás**.
2. On the app's first screen, open the file with **Étlap megnyitása**, or drop it there.

Files of further weeks can be opened next to it, and opening a week again replaces its menu. The file is read in the browser and is not sent anywhere. The browser keeps the menu until the week is over.

## Photos, calories and allergens

The spreadsheet has the dishes and their prices only. When the app runs on your computer, it loads the rest from Teletál as you go: for the card on screen and the next three, for the dishes of an open list, and for the dishes you picked. This is the page Teletál itself shows for a dish. The app requests one at a time and keeps each in `local/details/`, so no dish is requested twice; delete that folder to read them again.

A dish can be picked before its details arrive, or without them. The day's calories then say that they are incomplete.

The published site has no server, so there these stay unknown.

## Allergens

Tálválogató shows allergens only as Teletál lists them, and says so when it has none. Traces of an allergen are possible even when it is not listed: Teletál itself says that some of its dishes share a kitchen with the others, so cross-contamination cannot be excluded. Check every dish on Teletál before ordering.

## Development

`npm run dev` serves the app like `npm start` does, and reloads the page when a file in `src/` or `public/` changes. `TALVALOGATO_PORT` sets another port for both.

| Command | What it does |
| --- | --- |
| `npm run format` | Formats the code with Prettier |
| `npm run lint` | Checks formatting, then runs ESLint |
| `npm run typecheck` | TypeScript, for the app and the tests |
| `npm test` | Unit tests for the planning rules, the spreadsheet reader and the details |
| `npm run test:e2e` | Plans a week in Chrome on spreadsheets with invented dishes, without contacting Teletál; screenshots go to `test/e2e/screenshots/` |
| `npm run build:pages` | Builds the published static site into `pages-dist/` |

`AGENTS.md` describes the layout and the rules that are easy to break, and `docs/architecture.md` the structure.

## Send picks to Teletál

The cart dialog walks through saving a reusable browser bookmark. Run it on the Teletál week opened by the meal picker. After confirmation it adds the selected quantities to the current Teletál cart and opens the cart for review. Sign in on Teletál when prompted. The weekly review also has a copyable list of meal codes. Weekend days use the Saturday and Sunday lines of the spreadsheet, and Friday's lines for the rest. Teletál delivers them on Friday.

## Deploy on Cloudflare Pages

The published site is the same app as static files, without details. Pull requests to `main` check formatting and lint, run the type check and the unit tests, build the Pages bundle, and run CodeQL and dependency review. A successful CI run for a push to `main` deploys that commit to the Pages `preview` branch. The **Deploy** workflow can also be run manually on `main` to refresh the preview.

To try a pull request, the repository owner comments `/preview` on it once CI has passed on its latest commit. The **PR preview** workflow builds that commit and publishes it to `https://pr-<number>.talvalogato.pages.dev`, then links it in a comment on the pull request. Commenting `/preview` again publishes a newer commit, `/preview delete` removes the preview, and closing the pull request removes it too. Only pull requests to `main` from branches in this repository get a preview.

Publishing a GitHub Release runs CI on the tag's commit and deploys it to the Pages production branch, `main`.

```sh
gh release create v0.1.0 --target main --generate-notes
```

The Cloudflare project is a [Direct Upload Pages project](https://developers.cloudflare.com/pages/get-started/direct-upload/) named `talvalogato`, with `main` as its production branch. GitHub Actions uses two [repository secrets](https://github.com/tkotosz/talvalogato/settings/secrets/actions).

- `CLOUDFLARE_ACCOUNT_ID` holds the ID of the account that owns the Pages project.
- `CLOUDFLARE_API_TOKEN` holds a token with **Account → Cloudflare Pages → Edit** on that account. [Cloudflare token setup](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/#generate-an-api-token)

To run the built site locally, build it and start Wrangler.

```sh
npm run build:pages
npx --yes wrangler@4.156.2 pages dev pages-dist
```
