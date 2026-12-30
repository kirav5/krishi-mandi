// End-to-end checks against a real server process with a throwaway database.
// Run with: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4391;
const base = `http://127.0.0.1:${PORT}/api`;
let proc, dir;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'krishi-test-'));
  proc = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server.js'], {
    cwd: root, env: { ...process.env, PORT: String(PORT), KRISHI_DB: join(dir, 'test.db') }, stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${base}/meta`)).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server did not start');
});
after(() => { proc?.kill(); rmSync(dir, { recursive: true, force: true }); });

/** A tiny client that keeps its own session cookie. */
function client() {
  let cookie = '';
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json() };
  };
  return { get: (p) => call('GET', p), post: (p, b = {}) => call('POST', p, b), patch: (p, b = {}) => call('PATCH', p, b) };
}

async function signUp(c, phone, signup) {
  const { body: otp } = await c.post('/auth/otp', { phone });
  const first = await c.post('/auth/verify', { phone, code: otp.demoOtp });
  assert.equal(first.body.needsSignup, true);
  const done = await c.post('/auth/verify', { phone, code: otp.demoOtp, signup });
  assert.equal(done.status, 200);
  return done.body.user;
}
async function verify(c, allow = true) {
  const { body: started } = await c.post('/kyc/start');
  const { body: consent } = await c.post('/kyc/mock-consent', { state: started.state, allow });
  return c.post('/kyc/complete', { state: started.state, code: consent.code });
}

const farmer = client();
const merchant = client();
const wheat = { crop: 'wheat', qtyQ: 100, pricePerQ: 2700, status: 'ready', grade: 'A' };
let listingId, secondId;

test('demo data is seeded and searchable', async () => {
  const { body } = await client().get('/listings?crop=wheat');
  assert.ok(body.listings.length > 0);
  assert.ok(body.listings.every((l) => l.crop === 'wheat'));
});

test('a wrong OTP is refused', async () => {
  const c = client();
  await c.post('/auth/otp', { phone: '9811111111' });
  const r = await c.post('/auth/verify', { phone: '9811111111', code: '000000' });
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'OTP_WRONG');
});

test('an unverified farmer cannot put a crop on sale', async () => {
  const u = await signUp(farmer, '9822222222', { role: 'farmer', name: 'Test Kisan', state: 'Punjab', district: 'Ludhiana', landAcres: 5 });
  assert.equal(u.verified, false);
  const r = await farmer.post('/listings', wheat);
  assert.equal(r.status, 403);
  assert.equal(r.body.error, 'KYC_REQUIRED');
});

test('denying consent leaves the account unverified', async () => {
  const r = await verify(farmer, false);
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'CONSENT_DENIED');
  assert.equal((await farmer.get('/me')).body.user.verified, false);
});

test('allowing consent verifies, and only a masked ID is stored', async () => {
  const r = await verify(farmer, true);
  assert.equal(r.status, 200);
  assert.equal(r.body.user.verified, true);
  assert.match(r.body.user.kyc.identity.maskedId, /^XXXX XXXX \d{4}$/);
});

test('a verified farmer can list crops', async () => {
  const a = await farmer.post('/listings', wheat);
  assert.equal(a.status, 200);
  listingId = a.body.listing.id;
  secondId = (await farmer.post('/listings', { ...wheat, qtyQ: 40 })).body.listing.id;
  assert.equal((await farmer.post('/listings', { ...wheat, qtyQ: -5 })).status, 400);
});

test('an unverified merchant sees the crop but not the phone, and cannot offer', async () => {
  await signUp(merchant, '9833333333', { role: 'merchant', name: 'Test Vyapari', firmName: 'Test Traders', state: 'Punjab', district: 'Ludhiana', buys: ['wheat'] });
  const { body } = await merchant.get(`/listings/${listingId}`);
  assert.equal(body.listing.farmer.phoneHidden, true);
  assert.ok(!body.listing.farmer.phone.includes('22222222'));
  const r = await merchant.post('/offers', { listingId, qtyQ: 50, pricePerQ: 2600 });
  assert.equal(r.status, 403);
  assert.equal(r.body.error, 'KYC_REQUIRED');
});

test('once verified the merchant sees the phone', async () => {
  assert.equal((await verify(merchant)).status, 200);
  const { body } = await merchant.get(`/listings/${listingId}`);
  assert.equal(body.listing.farmer.phone, '9822222222');
});

test('a bulk send is all or nothing', async () => {
  const bad = await merchant.post('/offers/bulk', { items: [{ listingId, qtyQ: 50, pricePerQ: 2600 }, { listingId: secondId, qtyQ: 999, pricePerQ: 2600 }] });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error, 'QTY_TOO_HIGH');
  assert.equal(bad.body.listingId, secondId);
  assert.equal((await merchant.get('/offers')).body.offers.length, 0);

  const ok = await merchant.post('/offers/bulk', { items: [{ listingId, qtyQ: 50, pricePerQ: 2600 }, { listingId: secondId, qtyQ: 40, pricePerQ: 2650 }] });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.offers.length, 2);
});

test('haggling: only the side whose turn it is can answer', async () => {
  const mine = (await merchant.get('/offers')).body.offers.find((o) => o.listingId === listingId);
  assert.equal((await merchant.post(`/offers/${mine.id}/action`, { action: 'accept' })).body.error, 'NOT_YOUR_MOVE');
  const c = await farmer.post(`/offers/${mine.id}/action`, { action: 'counter', pricePerQ: 2680 });
  assert.equal(c.body.offer.pricePerQ, 2680);
  assert.equal(c.body.offer.myTurn, false);
  const a = await merchant.post(`/offers/${mine.id}/action`, { action: 'accept' });
  assert.equal(a.status, 200);
  assert.ok(a.body.dealId);
  assert.equal((await farmer.get(`/listings/${listingId}`)).body.listing.qtyLeftQ, 50);
});

test('selling the whole lot marks it sold', async () => {
  const mine = (await farmer.get('/offers')).body.offers.find((o) => o.listingId === secondId);
  await farmer.post(`/offers/${mine.id}/action`, { action: 'accept' });
  assert.equal((await farmer.get(`/listings/${secondId}`)).body.listing.status, 'sold');
});

test('only the farmer can confirm payment, and rating waits for it', async () => {
  const deal = (await merchant.get('/deals')).body.deals[0];
  assert.equal((await merchant.post(`/deals/${deal.id}/rate`, { stars: 5 })).status, 400);
  await merchant.post(`/deals/${deal.id}/step`, { step: 'picked_up' });
  assert.equal((await merchant.post(`/deals/${deal.id}/step`, { step: 'paid' })).status, 403);
  assert.equal((await farmer.post(`/deals/${deal.id}/step`, { step: 'paid' })).body.deal.status, 'paid');
  assert.equal((await merchant.post(`/deals/${deal.id}/rate`, { stars: 5, comment: 'ok' })).status, 200);
  assert.equal((await merchant.post(`/deals/${deal.id}/rate`, { stars: 4 })).body.error, 'ALREADY_RATED');
});

test('a farmer can answer a merchant demand with a matching crop only', async () => {
  const need = (await merchant.post('/requirements', { crop: 'wheat', qtyQ: 500, pricePerQ: 2650, neededBy: '2099-01-01' })).body.requirement;
  const wrong = (await merchant.post('/requirements', { crop: 'maize', qtyQ: 500, pricePerQ: 2400, neededBy: '2099-01-01' })).body.requirement;
  assert.equal((await farmer.post('/offers', { listingId, requirementId: wrong.id, qtyQ: 10, pricePerQ: 2700 })).body.error, 'CROP_MISMATCH');
  const r = await farmer.post('/offers', { listingId, requirementId: need.id, qtyQ: 30, pricePerQ: 2700 });
  assert.equal(r.status, 200);
  assert.equal(r.body.offer.startedBy, 'farmer');
});

test('one account cannot touch another account’s crop or offers', async () => {
  const other = client();
  await other.post('/auth/demo', { role: 'farmer' });
  assert.equal((await other.patch(`/listings/${listingId}`, { action: 'close' })).status, 404);
  const anyOffer = (await merchant.get('/offers')).body.offers[0];
  assert.equal((await other.post(`/offers/${anyOffer.id}/action`, { action: 'reject' })).status, 404);
});
