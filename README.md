# WONDERVERSE

**[🌐 Live Demo — Explore WonderVerse](https://wonderverse-nej0.onrender.com)**

**Explore the seven wonders of the world on a live 3D globe, stand inside real panoramic photographs, then plan the trip.**

WonderVerse is a travel and exploration platform that runs in the browser. Visitors discover each wonder through real photography, guided stops and walkable 3D scenes. Travellers turn that interest into a bucket list, an itinerary and a booking enquiry. Staff run the whole site from a built-in admin dashboard.

It is a complete full-stack application with no runtime dependencies to install: a Node.js server, a SQLite database and a WebGL interface.

![The WonderVerse globe with pins on the seven wonders](docs/screenshots/globe.jpg)

## Contents

- [Key features](#key-features)
- [Screenshots](#screenshots)
- [Technologies](#technologies)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Database and persistence](#database-and-persistence)
- [Admin dashboard](#admin-dashboard)
- [Testing](#testing)
- [API reference](#api-reference)
- [Security](#security)
- [Deployment](#deployment)
- [Known limitations](#known-limitations)
- [Credits and licences](#credits-and-licences)

## Key features

### Explore

- **Interactive 3D globe.** Drag, zoom or jump to a continent, then pick one of seven pinned wonders.
- **Real photographs you can look around in.** The Taj Mahal, Great Wall, Petra and Colosseum are full 360° views. Chichén Itzá, Machu Picchu and Christ the Redeemer are wide panoramas.
- **Guided stops.** Every photo has five or six stops that turn your view and explain what you are looking at.
- **3D tours and free walking.** Fly through an illustrated model of each site, or walk around it with the keyboard or on-screen controls.
- **Any time of day.** One slider moves each 3D scene from dawn through noon to a starry night.
- **Scroll journey.** A single continuous scroll travels through all seven wonders.
- **History, architecture and culture** notes, UNESCO listing year and the best months to visit, for every destination.
- **Ambient sound**, generated in the browser and off by default.

### Plan

- **Search and filters** by name, country, continent, era and saved places.
- **Bucket list** saved to the traveller's account.
- **Itinerary builder** with stops, nights, running dates, reordering and distances, plus the route drawn on the globe.
- **Booking enquiries** with status tracking.
- **Ratings and reviews**, published only after an admin approves them.

### Manage

- **Admin dashboard** for destinations, enquiries and review moderation, with live totals.
- **Accounts and roles** for travellers and admins.

The interface adapts to phones, supports keyboard navigation and respects the reduced-motion setting.

## Screenshots

| | |
| --- | --- |
| ![Looking around Petra from a guided stop](docs/screenshots/panorama.jpg) **Inside a real 360° photo, with guided stops** | ![The Taj Mahal 3D scene at dusk](docs/screenshots/tour.jpg) **3D tour at any time of day** |
| ![Destination cards with search and filters](docs/screenshots/destinations.jpg) **Search, filter and save** | ![An itinerary with stops, nights and dates](docs/screenshots/trip.jpg) **Itinerary and booking enquiry** |
| ![Admin dashboard with totals and destination controls](docs/screenshots/admin.jpg) **Admin dashboard** | |

The accounts and trips shown are sample data. Photo credits are in [CREDITS.md](CREDITS.md).

## Technologies

| Layer | Technology |
| --- | --- |
| Interface | HTML, CSS and JavaScript, with no framework and no build step |
| 3D and panoramas | [Three.js](https://threejs.org) r128 (included in the repository), WebGL and custom shaders |
| Sound | Web Audio API |
| Server | Node.js built-in `http` module, ES modules |
| Database | SQLite through Node's built-in `node:sqlite` |
| Security | Node's built-in `crypto`: scrypt password hashing and random session tokens |
| Tests | Node's built-in test runner and [Playwright](https://playwright.dev) |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["Interface, globe and photo viewer<br/>public/app.js"]
    SC["3D scenes<br/>public/scenes.js"]
    UI --> SC
  end
  subgraph Server["Node.js server"]
    API["API, checks and file serving<br/>server/app.js"]
    AUTH["Passwords and sessions<br/>server/auth.js"]
    DBM["Tables<br/>server/db.js"]
    API --> AUTH
    API --> DBM
  end
  UI -- "JSON over /api" --> API
  DBM --> DB[("SQLite<br/>data/wonderverse.db")]
  CONTENT["Destination content<br/>public/data.js"] --> UI
  CONTENT --> DBM
```

One Node.js process serves both the interface and the API. Destination content has a single source, `public/data.js`. The database stores what people create and what admins can change.

| Path | Purpose |
| --- | --- |
| `server/index.js` | Reads the settings, starts the server and creates the first admin |
| `server/app.js` | API routes, validation, permissions and file serving |
| `server/auth.js` | Password hashing and sessions |
| `server/db.js` | SQLite tables and destination seeding |
| `public/index.html` | Page structure and styles |
| `public/app.js` | Interface, globe, photo viewer, trips and admin pages |
| `public/scenes.js` | The seven 3D scenes, drawn in code |
| `public/data.js` | Destination text, guided stops and photo credits |
| `public/land.js` | Land outlines for the globe |
| `public/img/` | Photographs |
| `test/`, `e2e/` | API tests and browser tests |
| `data/` | Your local database, created at first start and never committed |

## Getting started

### Requirements

- [Node.js](https://nodejs.org) 22.13 or newer
- A browser with WebGL. Without it, destinations and trips still work, but the 3D views do not.

### Install and run

```bash
git clone https://github.com/samiaabid06/WonderVerse.git
cd WonderVerse
npm start
```

Open <http://localhost:3000>.

There is nothing to install before `npm start`. `npm install` is only needed for the browser tests.

The first start creates the database and an admin account, and **prints the generated admin password once** in the terminal. Write it down, or choose your own before the first start:

```bash
cp .env.example .env
```

Then edit `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`. In Windows PowerShell, use `Copy-Item .env.example .env`.

Press `Ctrl+C` to stop the server. After changing files in `public/`, refresh the browser. After changing files in `server/` or `public/data.js`, restart the server.

### Commands

| Command | What it does |
| --- | --- |
| `npm start` | Starts the server |
| `npm run test:api` | Runs the API tests |
| `npm run test:e2e` | Runs the browser tests |
| `npm test` | Runs both |

## Environment variables

Every variable is optional. Set them in a `.env` file or in the environment. [`.env.example`](.env.example) is a template with placeholder values.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port the server listens on |
| `DB_FILE` | `data/wonderverse.db` | Location of the SQLite database |
| `ADMIN_EMAIL` | `admin@example.com` | Email of the first admin account |
| `ADMIN_PASSWORD` | Generated and printed once | Password of the first admin account. Use at least 10 characters |
| `COOKIE_SECURE` | `0` | Set to `1` when the site is served over HTTPS |

`ADMIN_EMAIL` and `ADMIN_PASSWORD` are read only while the database has no admin. Changing them later does not change an existing account.

For the browser tests, `CHROME_PATH` can point to a Chrome or Chromium you already have.

## Database and persistence

There is no database server to set up. On first start, WonderVerse creates the file, its tables and the seven destinations. Accounts, trips, enquiries and reviews survive restarts.

| Table | Holds |
| --- | --- |
| `users` | Names, emails, password hashes and roles |
| `sessions` | Hashed session tokens and expiry times |
| `destinations` | Short description and published state |
| `favourites` | Bucket lists |
| `trips`, `trip_stops` | Itineraries and their ordered stops |
| `enquiries` | Booking enquiries and their status |
| `reviews` | Ratings, text and approval state |

**Backups.** The database uses SQLite's write-ahead log, so recent changes may be in `wonderverse.db-wal` rather than in `wonderverse.db`. Stop the server with `Ctrl+C`, then copy the whole `data/` folder. Never delete the `-wal` file by hand.

**Starting again.** Stop the server and move the `data/` folder away. The next start creates an empty database and a new admin account.

The database holds personal data. `data/` and all database files are excluded by `.gitignore`.

## Admin dashboard

Sign in with an admin account and open **Admin** in the menu, or go to `/#admin`. From there, staff can:

- See live places, open enquiries, reviews waiting for a decision and total saves
- Publish or hide a destination, and edit its short description
- Read enquiries and mark them New, Contacted or Closed. Travellers see the status on their trip page
- Approve, unapprove or delete reviews. An edited review returns to the queue

The server checks the admin role on every admin request. Accounts created on the website are always travellers.

## Testing

```bash
npm install
npx playwright install chromium
npm test
```

`npm run test:api` needs no install. Every run uses its own temporary database and random passwords, so your data is never touched. The browser tests start their own server on port 3199.

| What is tested | Where |
| --- | --- |
| Accounts, permissions, validation, privacy between users, restarts | `test/api.test.js` |
| Full journey: explore, sign up, save, plan, enquire, review, admin reply | `e2e/flow.spec.js` |
| All seven photos, 3D tour, walking, scroll journey, guided tour | `e2e/flow.spec.js` |
| Phone layout and flow | `e2e/phone.spec.js` |

The browser tests draw 3D scenes in software, so they take a few minutes.

## API reference

Requests and responses are JSON. Except for the health check, every successful call returns the full current state for the person making it, in the same shape as `GET /api/state`. Errors return `{ "error": "message" }`.

| Method | Route | Access | Body |
| --- | --- | --- | --- |
| GET | `/api/health` | Everyone | |
| GET | `/api/state` | Everyone | |
| POST | `/api/auth/register` | Everyone | `name`, `email`, `password` (10 to 200 characters) |
| POST | `/api/auth/login` | Everyone | `email`, `password` |
| POST | `/api/auth/logout` | Everyone | `{}` |
| POST | `/api/favourites` | Signed in | `destination` |
| DELETE | `/api/favourites/:id` | Signed in | |
| PUT | `/api/trip` | Signed in | `name`, `start` (`YYYY-MM-DD`), `stops` (up to 20 of `{ id, nights }`) |
| POST | `/api/enquiries` | Signed in | `name`, `email`, `destination` (an id or `trip`), `month` (`YYYY-MM` or empty), `travellers`, `message` |
| POST | `/api/reviews` | Signed in | `destination`, `rating` (1 to 5), `text` |
| PATCH | `/api/admin/destinations/:id` | Admin | `tagline`, `published` |
| PATCH | `/api/admin/enquiries/:id` | Admin | `status` |
| PATCH | `/api/admin/reviews/:id` | Admin | `approved` |
| DELETE | `/api/admin/reviews/:id` | Admin | |

Destination ids are `taj`, `wall`, `petra`, `colosseum`, `chichen`, `machu` and `rio`.

| Status | Meaning |
| --- | --- |
| 400 | A value is missing or not valid |
| 401 | Not signed in, or wrong email or password |
| 403 | Not an admin, or the request came from another site |
| 404 | Not found, or the destination is hidden |
| 409 | An account with this email already exists |
| 413, 415 | Body over 20 KB, or not sent as JSON |
| 429 | Too many failed sign-ins. Try again in 15 minutes |

## Security

- Passwords are hashed with scrypt and a random salt. Only a digest of each session token is stored.
- Session cookies are `HttpOnly` and `SameSite=Lax`, and last seven days.
- Write requests from other sites are refused, and a Content Security Policy limits what pages can load.
- Every value is checked on the server, and all database queries that use visitor input are parameterised.
- Sign-in pauses after eight failed attempts for the same address and email.

## Deployment

WonderVerse needs a host that runs a long-lived Node.js process and keeps files on disk, such as a virtual server or a container with a persistent volume. Static hosting such as GitHub Pages cannot run it, and hosts that erase the disk on each deploy will lose the database.

1. Install Node.js 22.13 or newer and copy the project to the server. There is no build step and no production dependency to install.
2. Create `.env` with your own `ADMIN_EMAIL`, a strong `ADMIN_PASSWORD` and `COOKIE_SECURE=1`. Point `DB_FILE` at persistent storage.
3. Run `npm start` from the project folder under a process manager, such as systemd, so it restarts after a crash or reboot. Run a single instance.
4. Put an HTTPS reverse proxy in front of it. The proxy must pass on the original `Host` header, because the server uses it to refuse requests from other sites. For nginx:

   ```nginx
   location / {
     proxy_pass http://127.0.0.1:3000;
     proxy_set_header Host $http_host;
   }
   ```

5. Block outside access to the app's own port in the firewall. The server listens on all network interfaces.
6. Add a sign-in rate limit at the proxy. Behind a proxy, the built-in limit sees only the proxy's address.
7. Schedule backups, as described in [Database and persistence](#database-and-persistence), and use `/api/health` for uptime checks.

## Known limitations

- Email is not connected. Enquiries appear on the admin dashboard, and staff reply from their own mailbox.
- There is no email verification or password reset, and no page for managing user accounts.
- Enquiries are requests, not bookings. No payments or live availability are included.
- Each account has one trip.
- The 3D scenes are illustrated models, simplified and not to survey scale. The Christ the Redeemer scene leaves out the statue until image rights are confirmed.
- The history and architecture text was written from general knowledge and should be reviewed by an expert before commercial use.
- Fonts load from Google Fonts. Without a connection, the site uses system fonts.

## Credits and licences

The photographs come from Wikimedia Commons under Creative Commons licences. Photographers, sources and licences are listed in [CREDITS.md](CREDITS.md) and shown inside the app. Keep these credits visible if you reuse the photos.

Land outlines are from Natural Earth (public domain). Three.js is used under the [MIT licence](public/vendor/three.LICENSE.txt). Marcellus and Figtree are loaded from Google Fonts.

No open-source licence has been chosen for the WonderVerse source code yet.

Created by [Samia Abid](https://github.com/samiaabid06).
