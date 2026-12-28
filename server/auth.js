import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt), WEEK = 7 * 864e5;

export async function hashPassword(p) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(p, salt, 64)).toString('hex')}`;
}
const DUMMY = await hashPassword(randomBytes(12).toString('hex'));
// An unknown email still costs one hash, so response time does not reveal who has an account.
export async function checkPassword(p, stored) {
  const [salt, key] = (stored || DUMMY).split(':').map(x => Buffer.from(x, 'hex'));
  return timingSafeEqual(await derive(p, salt, 64), key) && !!stored;
}
const digest = t => createHash('sha256').update(t).digest('hex'); // only the digest is stored
export function newSession(db, userId) {
  const token = randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token), userId, Date.now() + WEEK);
  return token;
}
export const endSession = (db, token) => db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token));
export const sessionUser = (db, token) => token ? db.prepare('SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?').get(digest(token), Date.now()) : undefined;
export const cookie = (token, secure) => `wv=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? WEEK / 1000 : 0}${secure ? '; Secure' : ''}`;

export async function ensureAdmin(db, { email = 'admin@example.com', password }) {
  if (db.prepare("SELECT 1 FROM users WHERE role='Admin'").get()) return null;
  const made = !password, pass = password || randomBytes(9).toString('base64url');
  db.prepare("INSERT INTO users(name,email,pass,role) VALUES('Admin',?,?,'Admin')").run(email, await hashPassword(pass));
  return made ? { email, password: pass } : null;
}
