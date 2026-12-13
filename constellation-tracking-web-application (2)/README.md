# Asteria

An interactive, full-screen constellation atlas built with Next.js (App Router), React, TypeScript, Canvas 2D, PostgreSQL and Drizzle ORM. No NASA API key, external font service, or separate backend process is required.

## Where to run it

Use a terminal on your computer, such as **Terminal → New Terminal** in VS Code, with the extracted source folder open. The archive stores `package.json` and every other project file at its root (there is no wrapper directory), so extract it and run commands in that folder. This is a full-stack application, not an HTML file you can double-click.

### Prerequisites

- Node.js 22 LTS or newer, with npm: https://nodejs.org/
- A running PostgreSQL instance (PostgreSQL 16+ recommended): https://www.postgresql.org/download/ . A hosted PostgreSQL connection URL also works.
- A modern browser with Canvas 2D. Audio is optional and starts muted.

### First run

1. Create an empty PostgreSQL database called `asteria`. In pgAdmin, use **Databases → Create → Database**. If you already have the PostgreSQL CLI set up, run `createdb asteria` instead. The user you connect with must be able to create tables in this database.
2. Duplicate `.env.example` as `.env` next to `package.json`. Replace `DB_USER` and `DB_PASSWORD` in `DATABASE_URL` with your PostgreSQL username and password. URL-encode special characters in these fields. If you use a hosted database, set `DATABASE_URL` to the complete connection string provided by your host instead. Do not commit `.env` or put credentials in client code.
3. In the project terminal, run these commands in order:

   ```sh
   npm ci
   npx drizzle-kit push
   npm run dev
   ```

4. Open **http://localhost:3000**. If another program is using port 3000, use the local URL printed by Next.js. Keep the terminal and PostgreSQL running. Stop the dev server with Ctrl+C.

The archive layout is intentionally flat: `package.json`, `package-lock.json`, `public/`, `src/`, and `scripts/` are at the archive root, so `public/images/nebula.jpg` and `public/catalog.bin` keep the exact paths the app expects. After extracting, `cd` into the extracted folder (the one containing `package.json`).

After the first run, starting PostgreSQL and running `npm run dev` is enough. To run a production build, use `npm run build` followed by `npm start`. Deploy on a Node.js host with PostgreSQL and a server-side `DATABASE_URL`, not a static-only host. Apply the schema before launching a new deployment. Test the database connection using `/api/health`.

If you see a database error, check that the database exists, the URL in `.env` is correct, and you ran `npx drizzle-kit push`. Restart the server after changing environment variables.

## The lakeside

Asteria opens at night on a quiet lake. Drag the shoreline or use the arrow buttons to walk; the trees, reeds, mist and water react to a slow wind. **Lie down** widens the view into an unbroken star field with a live moon phase, and **Telescope** opens an eyepiece where you can pick a real star and jump straight into the atlas. Every atlas visit keeps its own controls and a **Lakeside** button so you can return to the shore.

The moon phase and the clock are computed from your device's local date and time. Stars twinkle, tree canopies sway, fireflies drift and the lake ripples continuously; **Motion effects** in Settings still turns the atlas animation down, and `prefers-reduced-motion` calms the shore too.

Shortcuts at the lake: `←`/`→` or `A`/`D` walk, `L` lies down or stands, `T` opens the eyepiece, `Enter` enters the atlas while lying down, and `Esc` closes the eyepiece.

## Deploying to Vercel (or any Node host)

The build no longer needs a database. The PostgreSQL client is created lazily on the first query, so `next build` succeeds even when `DATABASE_URL` is absent — which is why the earlier Vercel build stopped with `DATABASE_URL is required`.

1. Push this project to GitHub and import it in Vercel. The framework is detected as Next.js; keep the default build command (`next build`).
2. Create a PostgreSQL database. A serverless-friendly host such as Neon, Supabase or Vercel Postgres works well; use its **pooled** connection string for serverless functions.
3. In **Vercel → Project → Settings → Environment Variables**, add `DATABASE_URL` with the full connection string (for example `postgresql://user:pass@host/db?sslmode=require`). Apply it to Production, Preview and Development, then redeploy. `POSTGRES_URL` is also accepted as a fallback.
4. No migration step is required: `/api/sky` creates its `sky_items` table on first use. You can still run `npx drizzle-kit push` locally against the same database if you prefer.

Without `DATABASE_URL` the site still runs: the lakeside and atlas load normally, names and constellations are saved in the visitor's browser, and `/api/sky` returns `503` while `/api/health` reports `{"ok":true,"database":"not-configured"}`. Once the variable is set, saved items sync automatically on the next load. If you see `database:"unavailable"`, check the connection string, allow Vercel's IPs or SSL, and confirm the database is awake.

The downloadable source archive at `/asteria-source.zip` is a static file in `public/`, so it works on Vercel without a filesystem or ZIP route.

## Using Asteria

- Drag to look around. Scroll, pinch, or use the zoom buttons. The coordinate readout shows the center of the chart. The crosshair returns to Orion.
- Choose a star to inspect it. **Fly to star** opens a close-up. Visit the next, previous, or a random star there, or return to the chart. On phones, tap the title of the compact card to expand it.
- Search for a common name, a HIP, HR or HYG number, your personal names, or a constellation. Click **Explore** while already in Explore mode to browse all 88 constellations.
- Select **Name star**, then a plotted star. A nickname appears only in your sky; the original catalog name or identifier is preserved. Edit or remove a nickname using the pencil beside it.
- Select **Draw**, then select at least two different stars in order. Tap the first star again to close a shape if you like. Undo or redo points before saving. Choose a name and line color. Open the drawing from **My Sky** to edit its name or color or to delete it.
- Bookmark stars and constellations to keep them in **My Sky**. Open **Settings** to adjust layers and animation, see controls and data credits, or download the source.
- Shortcuts: `/` to search, arrow keys to pan, `+`/`-` to zoom, `H` to recenter, `N` to name, `D` to draw, Backspace or Ctrl/Cmd+Z to undo, `Esc` to exit, `?` for help.

### Storage and privacy

My Sky saves a copy in this browser first, then syncs to PostgreSQL. A name is therefore kept even if the database is briefly unavailable, and unsynced names are pushed up the next time the library loads. The API also creates its `sky_items` table on first use, so the app works on a fresh database without a separate migration step.

My Sky is per browser and origin. A cryptographically random access key lives in local storage; its hash identifies the owner's rows in PostgreSQL. Clearing browser storage, switching browsers, or changing the site address makes the previous sky inaccessible. Private browsing or blocked storage may limit saving to the current session. There is no public user directory, account login, or cross-device syncing. Use HTTPS when deploying. The source archive excludes `.env`, browser keys, database contents, dependencies, and generated build files.

## Chart data

The chart uses J2000 equatorial coordinates, not a live local horizon or a satellite feed. It contains 119,625 catalog entries beyond the Sun, 464 common names and 88 constellation figures. The nebula, glow, visual star sizes, colors, surfaces and travel effects are illustrations, not photographs or scale models. Tiny decorative specks are distinct from the selectable catalog stars. Distances are catalog-based estimates; `ly` means light-years. Magnitudes are apparent visual magnitudes.

The bundled data is ready to use offline and ships inside the source archive. The archive is a **prebuilt static file at `public/asteria-source.zip`**, served at `/asteria-source.zip`; it includes all three original illustrations, the complete `public/catalog.bin`, `src/sky/chart.json`, every component and stylesheet, the database schema, and `.env.example`. It never reads the project tree at request time. `scripts/catalog.py` rebuilds the two compressed representations from the public source catalogs with Python 3.10+ (standard library only). This optional step requires internet access and is **not part of setup**. Data sources, changes, and licenses are listed in [public/credits.txt](public/credits.txt): David Nash/Astronexus HYG v4.1 (CC BY-SA 4.0), NASA HEASARC BSC5P (Hoffleit and Warren), and IAU constellation figures via Dominic Ford (CC BY 4.0 for the IAU figures).

## Source archive and asset verification

The archive is generated from an explicit source/public/script walk, stored without recompressing images or the catalogue, and checked again after creation. To rebuild it after changing source files, run:

```sh
node scripts/build-source-zip.mjs
```

That writes the downloadable `public/asteria-source.zip` (also copied to the project root for convenience). It exits with an error if any pinned asset is missing, empty, altered, or not a valid JPEG, or if the catalogue no longer contains the complete set of star records. Pinned sizes and SHA-256 digests live in `scripts/source-assets.json`:

| Asset | Bytes | Purpose |
| --- | ---: | --- |
| `public/images/nebula.jpg` | 290,262 | Original generated nebula backdrop |
| `public/images/rigel.jpg` | 279,270 | Original generated blue-star illustration |
| `public/images/betelgeuse.jpg` | 231,550 | Original generated warm-star illustration |
| `public/catalog.bin` | 2,842,704 | 118,446 streamed faint stars, 24 bytes each |

The lakeside also ships two original generated backdrops, `public/images/lake-night.jpg` and `public/images/lake-reflection.jpg`; they are included in the archive and are not part of the pinned four-asset catalogue audit.

To audit any downloaded copy, including one produced by your host or by a generic project export, run:

```sh
node scripts/verify-source-zip.mjs asteria-source.zip
```

It uses only Node.js built-ins, so it works **before** `npm ci`. It reports each required asset with its size and digest, and fails if anything is missing or altered. The archive also contains `ASSET-CHECKSUMS.txt`, a manifest of every packaged file. The archive intentionally omits its own `public/asteria-source.zip` copy to avoid nesting an archive inside itself; rerun the build script in the extracted project if you need that endpoint locally. The illustrations must be preserved byte-for-byte to keep their original appearance; do not recompress them. If an editing tool renames or strips binary assets, use this verified archive instead.

`/asteria-source.zip` is served directly from `public/`, so no ZIP route or filesystem access is needed in the app. If you add new source files, they are picked up automatically when you rerun the build script. Delete `public/asteria-source.zip`, the download links, and this section before publishing a private fork. Never place secrets in a bundled file.

## Project layout

- `src/app` — Next.js entry point, styling and API routes.
- `src/components` — navigation, library, naming and drawing dialogs, detail cards.
- `src/sky` — catalog loader, sky projection, rendering, animation, audio and browser state.
- `src/db` and `drizzle.config.ts` — PostgreSQL connection and the `sky_items` table.
- `public/catalog.bin`, `src/sky/chart.json`, `public/images` — local data and original artwork.
- `public/asteria-source.zip` — the verified downloadable source archive.
- `scripts/catalog.py` — optional offline catalogue builder; `scripts/build-source-zip.mjs` and `scripts/verify-source-zip.mjs` — archive tooling.

Development checks: `npm run lint`, `npx next typegen`, `npm exec tsc -- --noEmit`, `npm run build`.
