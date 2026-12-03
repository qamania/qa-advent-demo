# QA Advent Returns Desk

A small stand for reproducing QA Advent examples. The static browser app and the local HTTP API use the same return rules, synthetic orders and fixed test date, 2026-12-01.

## Run locally

Use Node.js 24 or newer and npm.

```sh
npm ci
npm run dev
```

Open <http://127.0.0.1:5173/>. The app saves confirmed returns to browser storage. **Reset demo** restores all three samples on that origin after confirmation.

To preview the production build at the GitHub Pages project path, run `npm run build` and `npm run preview`, then open <http://127.0.0.1:4173/qa-advent-demo/>.

## Day 03 · duplicate return

Append `?scenario=duplicate-return&order=QA-1001` to the Returns Desk URL. Select **Ceramic mug**, choose quantity 1 and double-click **Confirm return**. The training scenario keeps the button active for one second after the first click and processes both submissions. **Return history** shows two different return IDs for one mug at EUR 20.00 each. This scenario uses its own browser history. **Reset demo** clears it so you can repeat the exercise.

## Run the HTTP API

```sh
npm run api
```

The API listens on `127.0.0.1:3000` by default. It keeps its own history in memory. Restart the process or call `POST /reset` to restore the seed state.

```sh
curl -fsS http://127.0.0.1:3000/orders
curl -fsS http://127.0.0.1:3000/orders/QA-1001
curl -fsS http://127.0.0.1:3000/returns \
  -H 'Content-Type: application/json' \
  -d '{"orderId":"QA-1001","itemId":"MUG","quantity":1}'
curl -fsS -X POST http://127.0.0.1:3000/reset
```

See the [OpenAPI contract](openapi.yaml), [returns rules and fixture catalogue](docs/returns.md), and [day 01 requirements-review story](examples/day-01/story.md).

## Verify the pilot

Run `npm test` for the HTTP integration checks. Run `npm run build` to type-check and package the static app. See [the smoke scenarios](docs/pilot-smoke.md) for the browser checks and expected results.

## GitHub Pages

At series launch, set the Pages source to **GitHub Actions** in `qamania/qa-advent-demo` and manually run the **Deploy demo to GitHub Pages** workflow from `main`. It tests the API, builds the site and deploys `dist/` at `/qa-advent-demo/`. After deployment, run the browser checks against the URL reported by the workflow. [GitHub Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
