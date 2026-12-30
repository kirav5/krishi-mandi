# Krishi Mandi

A demo web app for direct bulk deals between farmers and merchants: list a crop, find
merchants and crops, send offers to many farmers at once from a buying list, negotiate,
track each deal, see mandi rates, and estimate yield.

The app opens in Hindi by default and has an English button at the top right.

## Run it

Needs Node.js 22.5 or newer. There are no packages to install.

```bash
npm start
```

Then open http://localhost:4173. Demo data is created on the first start.
The login page has "Demo farmer" and "Demo merchant" buttons. A new account can be made
with any 10-digit number: no SMS is sent, the code is shown on screen.

```bash
npm test        # 14 server checks
npm run reset   # delete the demo data; it is created again on the next start
```

By default the server listens on every network interface, so a phone on the same Wi-Fi
can open it. To keep it to this computer only:

```bash
HOST=127.0.0.1 npm start
```

## Hosting

Live demo: https://krishi-mandi-eight.vercel.app/?lang=en (Vercel, project `krishi-mandi` under xatishayx's projects).

There are two ways to put it online.

**1. GitHub Pages (static, what the public demo link uses).** Live at https://kirav5.github.io/krishi-mandi/?lang=en, served from the `docs/` folder of this repository. To update it: `npm run build:static`, then replace `docs/` with the new `dist/` and push. `npm run build:static` writes `dist/`,
a copy that runs entirely in the browser: the same API code from `server/` runs in the page against
SQLite compiled to WebAssembly, and the data is stored in each visitor's own browser. Nothing is shared
between visitors, so a farmer on one phone and a merchant on another do not see each other. To try the
build locally: `node scripts/serve-static.mjs`, then open http://127.0.0.1:4190/krishi-mandi-demo/.
Add `?lang=en` to any link to open it in English, and `?reset=1` to start again with fresh demo data.

**2. A Node host (real shared data).** `render.yaml` is a ready blueprint for Render: sign in at
render.com with GitHub, choose New > Blueprint and pick this repository. On the free plan the demo data
is re-created on every restart.

## What is real and what is demo

| Part | Status |
|---|---|
| Identity check (KYC) | Mock. No real document is asked for. `server/kyc.js` has a small provider interface where DigiLocker could be added later. |
| Login code (OTP) | Demo. There is no SMS gateway. |
| People, crops, offers, deals | Dummy data (`server/seed.js`). |
| Mandi rates | Dummy figures. |
| MSP | Real: the government announcements for Kharif 2026-27 and Rabi 2027-28 (`server/crops.js`). |
| Crop recommendations (seed rate, spacing, NPK, yield) | From real sources, with the source listed per crop (`server/agronomy.js`). |
| Yield estimate maths | This app's own simple assumptions (`public/js/yield-model.js`). It is an estimate, not a forecast. |
| Payment | Only recorded (the farmer marks "payment received"); no money moves through the app. |

## Layout

- `server.js`, `server/`: Node's built-in HTTP server and SQLite (`node:sqlite`), no outside dependencies.
- `public/`: the frontend, plain ES modules with no build step. Styles are in `public/css/main.css`
  and the four colour themes in `public/css/themes.css` (`public/css/app.css` is the earlier design and is not loaded).
- `data/krishi.db`: the database file, created on first start.
