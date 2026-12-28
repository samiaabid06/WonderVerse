import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import vm from 'node:vm';

// Destination content has one source: public/data.js. The database adds what admins can change.
export const PLACES = vm.runInNewContext(readFileSync(new URL('../public/data.js', import.meta.url), 'utf8') + ';PLACES');

export function openDb(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, pass TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'Traveller' CHECK(role IN('Traveller','Admin')), created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS destinations(id TEXT PRIMARY KEY, tagline TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS favourites(user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, destination_id TEXT NOT NULL REFERENCES destinations, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id,destination_id));
    CREATE TABLE IF NOT EXISTS trips(user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL, start TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS trip_stops(user_id INTEGER NOT NULL REFERENCES trips ON DELETE CASCADE, position INTEGER NOT NULL, destination_id TEXT NOT NULL REFERENCES destinations, nights INTEGER NOT NULL CHECK(nights BETWEEN 1 AND 30), PRIMARY KEY(user_id,position));
    CREATE TABLE IF NOT EXISTS enquiries(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL, email TEXT NOT NULL, destination TEXT NOT NULL, month TEXT NOT NULL, travellers INTEGER NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'New' CHECK(status IN('New','Contacted','Closed')), created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, destination_id TEXT NOT NULL REFERENCES destinations, rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5), text TEXT NOT NULL, approved INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(user_id,destination_id));`);
  const add = db.prepare('INSERT OR IGNORE INTO destinations(id,tagline) VALUES(?,?)');
  for (const p of PLACES) add.run(p.id, p.line);
  return db;
}
