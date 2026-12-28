import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPassword, cookie, endSession, hashPassword, newSession, sessionUser } from './auth.js';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8' };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

class Fail extends Error { constructor(status, message) { super(message); this.status = status; } }
const need = (ok, message, status = 400) => { if (!ok) throw new Fail(status, message); };
const text = (v, label, max, min = 1) => { need(typeof v === 'string', `${label} is missing.`); v = v.trim(); need(v.length >= min, min > 1 ? `${label} needs at least ${min} characters.` : `${label} is missing.`); need(v.length <= max, `${label} is too long.`); return v; };
const email = v => { v = text(v, 'Email', 120).toLowerCase(); need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'That email address does not look right.'); return v; };
const int = (v, label, min, max) => { need(Number.isInteger(v) && v >= min && v <= max, `${label} must be a whole number from ${min} to ${max}.`); return v; };
const date = v => { need(typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v), 'Choose a valid start date.'); return v; };

export function createApp(db, { secure = false } = {}) {
  const get = (q, ...a) => db.prepare(q).get(...a), all = (q, ...a) => db.prepare(q).all(...a), run = (q, ...a) => db.prepare(q).run(...a);
  const tries = new Map();
  const place = (id, live = true) => { const p = typeof id === 'string' && get('SELECT * FROM destinations WHERE id=?', id); need(p && (!live || p.published), 'That destination is not available.', 404); return p; };
  const tripOf = id => { const t = get('SELECT name,start FROM trips WHERE user_id=?', id); return t && { ...t, stops: all('SELECT destination_id id,nights FROM trip_stops WHERE user_id=? ORDER BY position', id) }; };

  // Everything the page needs for this visitor, and nothing they may not see
  const state = u => ({
    user: u ? { name: u.name, email: u.email, role: u.role } : null,
    destinations: all('SELECT id,tagline,published FROM destinations'),
    reviews: all('SELECT r.id,r.destination_id place,r.rating,r.text,u.name author FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.approved=1 ORDER BY r.id DESC'),
    saved: u ? all('SELECT destination_id id FROM favourites WHERE user_id=? ORDER BY created,rowid', u.id).map(x => x.id) : [],
    trip: (u && tripOf(u.id)) || null,
    enquiries: u ? all('SELECT id,destination,month,travellers,status,created FROM enquiries WHERE user_id=? ORDER BY id DESC', u.id) : [],
    admin: u?.role === 'Admin' ? {
      enquiries: all('SELECT id,name,email,destination,month,travellers,message,status,created FROM enquiries ORDER BY id DESC LIMIT 500'),
      reviews: all('SELECT r.id,r.destination_id place,r.rating,r.text,r.approved,u.name author FROM reviews r JOIN users u ON u.id=r.user_id ORDER BY r.approved,r.id DESC LIMIT 500'),
      saves: get('SELECT count(*) n FROM favourites').n, users: get('SELECT count(*) n FROM users').n } : null
  });

  const open = { }, signed = { }, admin = { };
  open['GET /api/state'] = c => state(c.user);
  open['GET /api/health'] = () => ({ ok: true });
  open['POST /api/auth/register'] = async c => {
    const name = text(c.body.name, 'Name', 40), mail = email(c.body.email), pass = c.body.password;
    need(typeof pass === 'string' && pass.length >= 10 && pass.length <= 200, 'Use a password of 10 to 200 characters.');
    const hash = await hashPassword(pass); need(!get('SELECT 1 FROM users WHERE email=?', mail), 'An account with this email already exists. Sign in instead.', 409);
    c.login(run('INSERT INTO users(name,email,pass) VALUES(?,?,?)', name, mail, hash).lastInsertRowid); return state(c.user);
  };
  open['POST /api/auth/login'] = async c => {
    const mail = email(c.body.email), key = `${c.ip} ${mail}`, t = tries.get(key), now = Date.now(); if (tries.size > 5000) tries.clear();
    need(!(t && t.n >= 8 && now < t.until), 'Too many attempts. Try again in 15 minutes.', 429);
    const u = get('SELECT * FROM users WHERE email=?', mail);
    if (!await checkPassword(typeof c.body.password === 'string' ? c.body.password.slice(0, 200) : '', u?.pass)) { tries.set(key, { n: (t && now < t.until ? t.n : 0) + 1, until: now + 9e5 }); throw new Fail(401, 'Email or password is wrong.'); }
    tries.delete(key); c.login(u.id); return state(c.user);
  };
  open['POST /api/auth/logout'] = c => { if (c.token) endSession(db, c.token); c.res.setHeader('Set-Cookie', cookie('', secure)); return state(null); };

  signed['POST /api/favourites'] = c => { run('INSERT OR IGNORE INTO favourites(user_id,destination_id) VALUES(?,?)', c.user.id, place(c.body.destination).id); return state(c.user); };
  signed['DELETE /api/favourites/:id'] = c => { run('DELETE FROM favourites WHERE user_id=? AND destination_id=?', c.user.id, c.id); return state(c.user); };
  signed['PUT /api/trip'] = c => {
    const name = text(c.body.name, 'Trip name', 60), start = date(c.body.start), stops = c.body.stops; need(Array.isArray(stops) && stops.length <= 20, 'A trip can have up to 20 stops.');
    const rows = stops.map(s => [place(s?.id, false).id, int(s.nights, 'Nights', 1, 30)]);
    db.exec('BEGIN'); try { run('INSERT INTO trips VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET name=excluded.name,start=excluded.start', c.user.id, name, start); run('DELETE FROM trip_stops WHERE user_id=?', c.user.id); rows.forEach((r, i) => run('INSERT INTO trip_stops VALUES(?,?,?,?)', c.user.id, i, ...r)); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    return state(c.user);
  };
  signed['POST /api/enquiries'] = c => {
    const b = c.body, month = b.month || ''; need(/^(\d{4}-(0[1-9]|1[0-2]))?$/.test(month), 'Choose a valid month.'); if (b.destination !== 'trip') place(b.destination);
    run('INSERT INTO enquiries(user_id,name,email,destination,month,travellers,message) VALUES(?,?,?,?,?,?,?)', c.user.id, text(b.name, 'Name', 60), email(b.email), b.destination, month, int(b.travellers, 'Travellers', 1, 30), text(b.message ?? '', 'Message', 600, 0)); return state(c.user);
  };
  signed['POST /api/reviews'] = c => { // one per person per place; an edited review is checked again
    run('INSERT INTO reviews(user_id,destination_id,rating,text) VALUES(?,?,?,?) ON CONFLICT(user_id,destination_id) DO UPDATE SET rating=excluded.rating,text=excluded.text,approved=0', c.user.id, place(c.body.destination).id, int(c.body.rating, 'Rating', 1, 5), text(c.body.text, 'Review', 400)); return state(c.user);
  };

  const changed = r => need(r.changes, 'That item no longer exists.', 404);
  admin['PATCH /api/admin/destinations/:id'] = c => { const p = place(c.id, false), b = c.body; if (b.published !== undefined) need(typeof b.published === 'boolean', 'Published must be true or false.'); run('UPDATE destinations SET tagline=?,published=? WHERE id=?', b.tagline === undefined ? p.tagline : text(b.tagline, 'Description', 90), b.published === undefined ? p.published : +b.published, p.id); return state(c.user); };
  admin['PATCH /api/admin/enquiries/:id'] = c => { need(['New', 'Contacted', 'Closed'].includes(c.body.status), 'Unknown status.'); changed(run('UPDATE enquiries SET status=? WHERE id=?', c.body.status, c.id)); return state(c.user); };
  admin['PATCH /api/admin/reviews/:id'] = c => { need(typeof c.body.approved === 'boolean', 'Approved must be true or false.'); changed(run('UPDATE reviews SET approved=? WHERE id=?', +c.body.approved, c.id)); return state(c.user); };
  admin['DELETE /api/admin/reviews/:id'] = c => { changed(run('DELETE FROM reviews WHERE id=?', c.id)); return state(c.user); };

  const readBody = async req => {
    if (req.method === 'GET' || req.method === 'DELETE') return {}; need((req.headers['content-type'] || '').startsWith('application/json'), 'Send JSON.', 415);
    let s = 0; const parts = []; for await (const d of req) { s += d.length; need(s <= 20000, 'That request is too large.', 413); parts.push(d); }
    let b; try { b = JSON.parse(Buffer.concat(parts).toString() || '{}'); } catch { throw new Fail(400, 'That JSON could not be read.'); } need(b && typeof b === 'object' && !Array.isArray(b), 'Send a JSON object.'); return b;
  };
  const api = async (req, res, path) => {
    if (req.method !== 'GET' && req.headers.origin) { let h; try { h = new URL(req.headers.origin).host; } catch { } need(h === req.headers.host, 'Request blocked: it came from another site.', 403); }
    const token = /(?:^|;\s*)wv=([0-9a-f]{64})/.exec(req.headers.cookie || '')?.[1], c = { res, token, ip: req.socket.remoteAddress, user: sessionUser(db, token) };
    c.login = id => { if (token) endSession(db, token); const t = newSession(db, id); c.user = sessionUser(db, t); res.setHeader('Set-Cookie', cookie(t, secure)); };
    let key = `${req.method} ${path}`; const m = /^(.*)\/([\w-]+)$/.exec(path); if (!(key in open || key in signed || key in admin) && m) { key = `${req.method} ${m[1]}/:id`; c.id = m[2]; }
    const h = open[key] || signed[key] || admin[key]; need(h, 'Not found.', 404); if (!open[key]) need(c.user, 'Sign in first.', 401); if (admin[key]) need(c.user.role === 'Admin', 'Only admins can do this.', 403);
    c.body = await readBody(req); return h(c);
  };
  const file = async (req, res, path) => {
    need(req.method === 'GET' || req.method === 'HEAD', 'Not found.', 404); let p; try { p = join(PUBLIC, decodeURIComponent(path === '/' ? '/index.html' : path)); } catch { throw new Fail(400, 'Bad address.'); }
    need(p.startsWith(PUBLIC + sep) && TYPES[extname(p)], 'Not found.', 404); let d; try { d = await readFile(p); } catch { throw new Fail(404, 'Not found.'); }
    res.writeHead(200, { 'Content-Type': TYPES[extname(p)], 'Content-Length': d.length, 'Cache-Control': p.endsWith('.jpg') ? 'public, max-age=86400' : 'no-cache' }); res.end(req.method === 'HEAD' ? undefined : d);
  };
  return http.createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', CSP); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin');
    try {
      const path = req.url.split('?')[0]; if (!path.startsWith('/api/')) return await file(req, res, path);
      const out = JSON.stringify(await api(req, res, path)); res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(out);
    } catch (e) { if (!(e instanceof Fail)) console.error(e); if (res.headersSent) return res.destroy(); res.writeHead(e.status || 500, { 'Content-Type': 'application/json', ...(e.status === 413 ? { Connection: 'close' } : {}) }); res.end(JSON.stringify({ error: e instanceof Fail ? e.message : 'Something went wrong on the server.' })); }
  });
}
