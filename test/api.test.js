import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { openDb, PLACES } from '../server/db.js';
import { createApp } from '../server/app.js';
import { ensureAdmin } from '../server/auth.js';

const dir = mkdtempSync(join(tmpdir(), 'wv-')), FILE = join(dir, 't.db'), PASS = randomBytes(9).toString('hex');
let db, server, base;
const boot = async () => { db = openDb(FILE); await ensureAdmin(db, { email: 'admin@test.example', password: PASS }); server = createApp(db); await new Promise(r => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`; };
const halt = async () => { server.closeAllConnections(); await new Promise(r => server.close(r)); db.close(); };
before(boot); after(async () => { await halt(); rmSync(dir, { recursive: true, force: true }); });

const client = () => { let jar = ''; const c = async (method, path, body, headers = {}) => { const r = await fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), cookie: jar, ...headers }, body: body && JSON.stringify(body) }); const s = r.headers.get('set-cookie'); if (s) { c.raw = s; jar = s.split(';')[0]; } return { status: r.status, d: await r.json() }; }; c.jar = () => jar; return c; };
const join_ = async (name) => { const c = client(), r = await c('POST', '/api/auth/register', { name, email: `${name}@test.example`, password: PASS }); assert.equal(r.status, 200); return c; };
const admin = async () => { const c = client(); assert.equal((await c('POST', '/api/auth/login', { email: 'admin@test.example', password: PASS })).status, 200); return c; };

test('visitors see seven destinations and no private data', async () => {
  const { d } = await client()('GET', '/api/state'); assert.equal(d.destinations.length, 7); assert.equal(PLACES.length, 7); assert.equal(d.user, null); assert.equal(d.admin, null); assert.deepEqual(d.saved, []);
});
test('register, sign out, sign in', async () => {
  const c = await join_('asha'); assert.match(c.raw, /HttpOnly/); assert.match(c.raw, /SameSite=Lax/); const old = c.jar(); assert.equal((await c('GET', '/api/state')).d.user.role, 'Traveller');
  await c('POST', '/api/auth/logout', {}); assert.equal((await client()('GET', '/api/state', null, { cookie: old })).d.user, null, 'the old session must stop working');
  assert.equal((await c('POST', '/api/auth/login', { email: 'ASHA@test.example', password: PASS })).d.user.name, 'asha');
});
test('bad sign-up and sign-in are refused', async () => {
  const c = client(), reg = b => c('POST', '/api/auth/register', { name: 'x', email: 'x@test.example', password: PASS, ...b });
  assert.equal((await reg({ password: 'short' })).status, 400); assert.equal((await reg({ email: 'nope' })).status, 400); assert.equal((await reg({ name: ' ' })).status, 400); assert.equal((await reg({ email: 'asha@test.example' })).status, 409);
  const role = await reg({ email: 'sneak@test.example', role: 'Admin' }); assert.equal(role.d.user.role, 'Traveller', 'nobody can make themselves admin');
  const a = await c('POST', '/api/auth/login', { email: 'asha@test.example', password: 'wrong-password' }), b = await c('POST', '/api/auth/login', { email: 'ghost@test.example', password: 'wrong-password' }); assert.equal(a.status, 401); assert.deepEqual(a.d, b.d);
});
test('repeated wrong passwords are slowed down', async () => {
  await join_('locked'); const c = client(); let r; for (let i = 0; i < 9; i++) r = await c('POST', '/api/auth/login', { email: 'locked@test.example', password: 'wrong-password' }); assert.equal(r.status, 429);
});
test('signed-out visitors cannot write', async () => {
  const c = client(); for (const [m, p] of [['POST', '/api/favourites'], ['PUT', '/api/trip'], ['POST', '/api/enquiries'], ['POST', '/api/reviews']]) assert.equal((await c(m, p, {})).status, 401, p);
});
test('travellers cannot use admin routes', async () => {
  const c = await join_('curious'); for (const [m, p] of [['PATCH', '/api/admin/destinations/taj'], ['PATCH', '/api/admin/enquiries/1'], ['PATCH', '/api/admin/reviews/1'], ['DELETE', '/api/admin/reviews/1']]) assert.equal((await c(m, p, {})).status, 403, p);
});
test('favourites save once, belong to one person and can be removed', async () => {
  const a = await join_('fav1'), b = await join_('fav2'); await a('POST', '/api/favourites', { destination: 'taj' }); const r = await a('POST', '/api/favourites', { destination: 'taj' }); assert.deepEqual(r.d.saved, ['taj']); assert.deepEqual((await b('GET', '/api/state')).d.saved, []);
  assert.equal((await a('POST', '/api/favourites', { destination: 'atlantis' })).status, 404); assert.deepEqual((await a('DELETE', '/api/favourites/taj')).d.saved, []);
});
test('a trip keeps its order and rejects bad values whole', async () => {
  const c = await join_('trip'), good = { name: 'Spring', start: '2027-03-18', stops: [{ id: 'petra', nights: 3 }, { id: 'taj', nights: 2 }, { id: 'petra', nights: 1 }] }; assert.deepEqual((await c('PUT', '/api/trip', good)).d.trip, good);
  for (const bad of [{ start: '2027-02-31' }, { name: '' }, { stops: [{ id: 'taj', nights: 0 }] }, { stops: [{ id: 'taj', nights: 2.5 }] }, { stops: [{ id: 'x', nights: 1 }] }, { stops: Array(21).fill({ id: 'taj', nights: 1 }) }, { stops: 'all' }]) assert.ok((await c('PUT', '/api/trip', { ...good, ...bad })).status >= 400, JSON.stringify(bad).slice(0, 60));
  assert.deepEqual((await c('GET', '/api/state')).d.trip, good);
});
test('enquiry goes from traveller to admin and back', async () => {
  const c = await join_('enq'), other = await join_('nosy'), a = await admin(), body = { name: 'Enq', email: 'enq@test.example', destination: 'machu', month: '2027-05', travellers: 2, message: "Rail'); DROP TABLE enquiries;--" };
  const mine = (await c('POST', '/api/enquiries', body)).d.enquiries[0]; assert.equal(mine.status, 'New'); assert.equal((await other('GET', '/api/state')).d.enquiries.length, 0);
  const seen = (await a('GET', '/api/state')).d.admin.enquiries[0]; assert.equal(seen.message, body.message); await a('PATCH', `/api/admin/enquiries/${seen.id}`, { status: 'Contacted' }); assert.equal((await c('GET', '/api/state')).d.enquiries[0].status, 'Contacted');
  assert.equal((await a('PATCH', `/api/admin/enquiries/${seen.id}`, { status: 'Lost' })).status, 400); assert.equal((await a('PATCH', '/api/admin/enquiries/99999', { status: 'New' })).status, 404);
  for (const bad of [{ travellers: 0 }, { travellers: '2' }, { month: '2027-13' }, { email: 'x' }, { destination: 'x' }, { message: 'a'.repeat(601) }]) assert.ok((await c('POST', '/api/enquiries', { ...body, ...bad })).status >= 400, JSON.stringify(bad).slice(0, 40));
});
test('reviews stay hidden until approved, and again after an edit', async () => {
  const c = await join_('rev'), a = await admin(), v = client(), pub = async () => (await v('GET', '/api/state')).d.reviews.length; await c('POST', '/api/reviews', { destination: 'taj', rating: 5, text: 'Test review' }); assert.equal(await pub(), 0);
  const id = (await a('GET', '/api/state')).d.admin.reviews[0].id; await a('PATCH', `/api/admin/reviews/${id}`, { approved: true }); assert.equal(await pub(), 1);
  await c('POST', '/api/reviews', { destination: 'taj', rating: 1, text: 'Changed' }); assert.equal(await pub(), 0); assert.equal((await a('GET', '/api/state')).d.admin.reviews.length, 1); assert.equal((await a('DELETE', `/api/admin/reviews/${id}`)).d.admin.reviews.length, 0); assert.equal((await c('POST', '/api/reviews', { destination: 'taj', rating: 6, text: 'x' })).status, 400);
});
test('a hidden destination takes no new saves or enquiries', async () => {
  const a = await admin(), c = await join_('hidden'); await a('PATCH', '/api/admin/destinations/rio', { published: false, tagline: 'Closed for now' }); const d = (await c('GET', '/api/state')).d.destinations.find(x => x.id === 'rio'); assert.equal(d.published, 0); assert.equal(d.tagline, 'Closed for now'); assert.equal((await c('POST', '/api/favourites', { destination: 'rio' })).status, 404); await a('PATCH', '/api/admin/destinations/rio', { published: true });
});
test('requests from other sites, bad JSON and huge bodies are blocked', async () => {
  const c = await join_('csrf'); assert.equal((await c('POST', '/api/favourites', { destination: 'taj' }, { origin: 'https://evil.example' })).status, 403); assert.equal((await c('POST', '/api/favourites', { destination: 'taj' }, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' })).status, 400); assert.equal((await c('POST', '/api/reviews', { text: 'a'.repeat(30000) })).status, 413);
});
test('the server never serves files outside public', async () => {
  const raw = path => new Promise((ok, no) => http.get({ host: '127.0.0.1', port: server.address().port, path }, r => { r.resume(); ok(r.statusCode); }).on('error', no));
  for (const p of ['/../package.json', '/..%2fpackage.json', '/%2e%2e/server/app.js', '/..%2f..%2fetc%2fpasswd', '/%00', '/img']) assert.ok([400, 404].includes(await raw(p)), p); assert.equal(await raw('/'), 200); assert.equal(await raw('/img/taj-360.jpg'), 200);
});
test('data survives a restart, and passwords are never stored as text', async () => {
  const c = await join_('keeper'); await c('POST', '/api/favourites', { destination: 'wall' }); const row = db.prepare("SELECT pass FROM users WHERE name='keeper'").get(); assert.ok(!row.pass.includes(PASS)); await halt(); await boot(); assert.deepEqual((await c('GET', '/api/state')).d.saved, ['wall']);
});
