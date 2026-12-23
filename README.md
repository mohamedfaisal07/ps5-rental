# PS5RENTAL.EXPRESS — Real-Time PS5 Rental Platform (Trichy)

Full-stack PS5 rental storefront & real-time booking system built with React, Vite, Tailwind CSS v4, Express, and dual-mode persistence (**Neon Postgres** on Vercel serverless, **SQLite `node:sqlite`** locally).

## Features
- **Interactive 360° hero showcase** with 4 switchable colorways and real Sony PS5 + DualSense transparent cutout (`public/images/ps5-cutout.png`).
- **All 12 official game covers** bundled locally under `public/images/` (GTA 6, Mortal Kombat 1, EA FC 25 / FIFA, Spider-Man 2, God of War Ragnarök, Tekken 8, RDR2, Gran Turismo 7, Call of Duty, It Takes Two, Hogwarts Legacy, Ghost of Tsushima).
- **Real-time availability sync**
  - Locally: instant **Server-Sent Events (`SSE`)** push across tabs/devices backed by `node:sqlite`.
  - On Vercel: **Neon Postgres** (`pg_advisory_xact_lock` atomic locking) + **4s smart polling** + **`BroadcastChannel`** instant cross-tab sync.
- **Anti-double-booking protection**: overlapping bookings return HTTP `409 Conflict` with `"already booked by someone until <time>"`.
- **Owner Admin Dashboard** (default PIN: `2026`, changeable in Settings or via `ADMIN_PIN`).

## Local Development
```bash
npm install
npm run build
npm start
```
Open `http://localhost:4000`.

## Deploying on Vercel + Neon Postgres
1. Push this repo to GitHub and import it into Vercel (or deploy directly via Vercel).
2. In your Vercel project → **Storage** → attach a **Neon Postgres** database (automatically injects `DATABASE_URL`).
3. Optional env var: set `ADMIN_PIN` (defaults to `2026`).
4. Redeploy — schema tables, both PS5 consoles, all 12 games, and 2 demo bookings auto-seed on first load!
