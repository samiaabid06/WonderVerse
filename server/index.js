import { openDb } from './db.js';
import { createApp } from './app.js';
import { ensureAdmin } from './auth.js';

const { PORT = 3000, DB_FILE = 'data/wonderverse.db', ADMIN_EMAIL, ADMIN_PASSWORD, COOKIE_SECURE } = process.env;
const db = openDb(DB_FILE), made = await ensureAdmin(db, { email: ADMIN_EMAIL || undefined, password: ADMIN_PASSWORD || undefined });
if (made) console.log(`\nFirst admin account (shown once, write it down)\n  Email:    ${made.email}\n  Password: ${made.password}\n`);
const server = createApp(db, { secure: COOKIE_SECURE === '1' }).listen(PORT, () => console.log(`WONDERVERSE is running at http://localhost:${PORT}`));
const stop = () => server.close(() => { db.close(); process.exit(0); }); process.on('SIGINT', stop); process.on('SIGTERM', stop);
