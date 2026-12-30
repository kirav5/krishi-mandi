import { randomBytes, randomInt } from 'node:crypto';
import { q, tx } from './db.js';
import { CROPS, CROP_IDS, FERTILIZERS, GRADES } from './crops.js';
import { LOCATIONS, validPlace } from './locations.js';
import { kycProvider, newState, namesMatch } from './kyc.js';

// ---------- small http helpers ----------

class ApiError extends Error {
  constructor(status, code, message, extra) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}
const bad = (code, message, extra) => new ApiError(400, code, message, extra);

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > 100_000) throw new ApiError(413, 'TOO_LARGE', 'Request too large');
    chunks.push(c);
  }
  if (!chunks.length) return {};
  try {
    const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return v && typeof v === 'object' ? v : {};
  } catch {
    throw bad('BAD_JSON', 'Invalid JSON');
  }
}

function cookieToken(req) {
  const m = /(?:^|;\s*)krishi_sid=([a-f0-9]{48})/.exec(req.headers.cookie || '');
  return m ? m[1] : null;
}

function currentUser(req) {
  const token = cookieToken(req);
  if (!token) return null;
  return q.get('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?', token) || null;
}

function startSession(res, userId) {
  const token = randomBytes(24).toString('hex');
  q.run('INSERT INTO sessions (token, user_id) VALUES (?, ?)', token, userId);
  return { 'Set-Cookie': `krishi_sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000` };
}

// ---------- validation ----------

const str = (v, max = 120) => String(v ?? '').trim().slice(0, max);
function num(v, { min = 0, max = 1e9, field }) {
  const n = Number(v);
  if (v === '' || v === null || v === undefined || !Number.isFinite(n) || n < min || n > max) {
    throw bad('INVALID_FIELD', `Invalid ${field}`, { field, min, max });
  }
  return n;
}
function isoDate(v, field) {
  const s = String(v || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) throw bad('INVALID_FIELD', `Invalid ${field}`, { field });
  return s;
}
const phoneOk = (p) => /^[6-9]\d{9}$/.test(p);
// The server's local date, so "today" matches the people using it.
function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function requireUser(user) {
  if (!user) throw new ApiError(401, 'LOGIN_REQUIRED', 'Login required');
}
function requireRole(user, role) {
  requireUser(user);
  if (user.role !== role) throw new ApiError(403, 'WRONG_ROLE', `Only a ${role} can do this`);
}
function requireVerified(user) {
  requireUser(user);
  if (user.kyc_status !== 'verified') throw new ApiError(403, 'KYC_REQUIRED', 'Verify your identity first');
}

// ---------- shapes ----------

function ratingOf(userId) {
  const r = q.get('SELECT COUNT(*) AS n, AVG(stars) AS avg FROM ratings WHERE to_id = ?', userId);
  return { count: r.n, avg: r.n ? Math.round(r.avg * 10) / 10 : null };
}
function dealCount(userId) {
  return q.get('SELECT COUNT(*) AS n FROM deals WHERE farmer_id = ? OR merchant_id = ?', userId, userId).n;
}
const maskPhone = (p) => `${p.slice(0, 2)}XXXXXX${p.slice(-2)}`;

function publicUser(u, viewer) {
  if (!u) return null;
  const canSeePhone = viewer && (viewer.id === u.id || viewer.kyc_status === 'verified');
  return {
    id: u.id,
    role: u.role,
    name: u.name,
    firmName: u.firm_name || null,
    state: u.state,
    district: u.district,
    village: u.village || '',
    verified: u.kyc_status === 'verified',
    phone: canSeePhone ? u.phone : maskPhone(u.phone),
    phoneHidden: !canSeePhone,
    landAcres: u.role === 'farmer' ? u.land_acres : undefined,
    buys: u.role === 'merchant' ? JSON.parse(u.buys || '[]') : undefined,
    capacityQ: u.role === 'merchant' ? u.capacity_q : undefined,
    about: u.about || '',
    rating: ratingOf(u.id),
    deals: dealCount(u.id),
    memberSince: u.created_at.slice(0, 10),
  };
}

function selfUser(u) {
  return {
    ...publicUser(u, u),
    lang: u.lang,
    kyc: u.kyc_json ? JSON.parse(u.kyc_json) : null,
    kycAt: u.kyc_at,
    isDemo: !!u.is_demo,
  };
}

function listingShape(l, viewer) {
  const farmer = q.get('SELECT * FROM users WHERE id = ?', l.farmer_id);
  return {
    id: l.id,
    crop: l.crop,
    variety: l.variety,
    qtyQ: l.qty_q,
    qtyLeftQ: l.qty_left_q,
    pricePerQ: l.price_per_q,
    status: l.status,
    availableFrom: l.available_from,
    grade: l.grade,
    moisturePct: l.moisture_pct,
    organic: !!l.organic,
    needsTransport: !!l.needs_transport,
    areaAcres: l.area_acres,
    note: l.note,
    source: l.source,
    createdAt: l.created_at,
    farmer: publicUser(farmer, viewer),
    openOffers: q.get("SELECT COUNT(*) AS n FROM offers WHERE listing_id = ? AND status = 'open'", l.id).n,
    myOpenOfferId: viewer?.role === 'merchant'
      ? q.get("SELECT id FROM offers WHERE listing_id = ? AND merchant_id = ? AND status = 'open'", l.id, viewer.id)?.id || null
      : undefined,
  };
}

function requirementShape(r, viewer) {
  const merchant = q.get('SELECT * FROM users WHERE id = ?', r.merchant_id);
  return {
    id: r.id,
    crop: r.crop,
    qtyQ: r.qty_q,
    pricePerQ: r.price_per_q,
    neededBy: r.needed_by,
    deliveryPlace: r.delivery_place,
    grade: r.grade,
    pickup: !!r.pickup,
    note: r.note,
    status: r.status,
    createdAt: r.created_at,
    merchant: publicUser(merchant, viewer),
  };
}

function offerShape(o, viewer) {
  const listing = q.get('SELECT * FROM listings WHERE id = ?', o.listing_id);
  const other = q.get('SELECT * FROM users WHERE id = ?', viewer.role === 'farmer' ? o.merchant_id : o.farmer_id);
  return {
    id: o.id,
    listingId: o.listing_id,
    requirementId: o.requirement_id,
    crop: listing.crop,
    variety: listing.variety,
    askPricePerQ: listing.price_per_q,
    listingQtyLeftQ: listing.qty_left_q,
    qtyQ: o.qty_q,
    pricePerQ: o.price_per_q,
    status: o.status,
    startedBy: o.started_by,
    lastBy: o.last_by,
    myTurn: o.status === 'open' && o.last_by !== viewer.role,
    batchId: o.batch_id,
    createdAt: o.created_at,
    updatedAt: o.updated_at,
    other: publicUser(other, viewer),
    events: q.all('SELECT by_role AS byRole, kind, qty_q AS qtyQ, price_per_q AS pricePerQ, note, at FROM offer_events WHERE offer_id = ? ORDER BY id', o.id),
  };
}

function dealShape(d, viewer) {
  const other = q.get('SELECT * FROM users WHERE id = ?', viewer.role === 'farmer' ? d.merchant_id : d.farmer_id);
  const listing = q.get('SELECT variety, grade FROM listings WHERE id = ?', d.listing_id);
  const mine = q.get('SELECT stars, comment FROM ratings WHERE deal_id = ? AND from_id = ?', d.id, viewer.id);
  const theirs = q.get('SELECT stars, comment FROM ratings WHERE deal_id = ? AND to_id = ?', d.id, viewer.id);
  return {
    id: d.id,
    crop: d.crop,
    variety: listing?.variety || '',
    grade: listing?.grade || '',
    qtyQ: d.qty_q,
    pricePerQ: d.price_per_q,
    total: Math.round(d.qty_q * d.price_per_q),
    status: d.status,
    createdAt: d.created_at,
    pickedUpAt: d.picked_up_at,
    paidAt: d.paid_at,
    other: publicUser(other, viewer),
    myRating: mine || null,
    theirRating: theirs || null,
  };
}

// ---------- offers ----------

function logEvent(offerId, byRole, kind, qty, price, note) {
  q.run('INSERT INTO offer_events (offer_id, by_role, kind, qty_q, price_per_q, note) VALUES (?,?,?,?,?,?)', offerId, byRole, kind, qty, price, str(note, 300));
}

function createOffer(user, body, batchId = null) {
  const listing = q.get('SELECT * FROM listings WHERE id = ?', Number(body.listingId));
  if (!listing) throw new ApiError(404, 'NOT_FOUND', 'Listing not found');
  if (!['ready', 'upcoming'].includes(listing.status)) throw bad('LISTING_CLOSED', 'This crop is no longer on sale');
  const qty = num(body.qtyQ, { min: 1, max: 1e6, field: 'qtyQ' });
  const price = num(body.pricePerQ, { min: 1, max: 1e6, field: 'pricePerQ' });
  if (qty > listing.qty_left_q) throw bad('QTY_TOO_HIGH', 'More than what is left', { field: 'qtyQ', max: listing.qty_left_q });

  let farmerId, merchantId, requirementId = null;
  if (user.role === 'merchant') {
    farmerId = listing.farmer_id;
    merchantId = user.id;
  } else {
    if (listing.farmer_id !== user.id) throw new ApiError(403, 'NOT_YOURS', 'Not your crop');
    const reqRow = q.get('SELECT * FROM requirements WHERE id = ?', Number(body.requirementId));
    if (!reqRow || reqRow.status !== 'open') throw bad('REQUIREMENT_CLOSED', 'This demand is closed');
    if (reqRow.crop !== listing.crop) throw bad('CROP_MISMATCH', 'This demand is for a different crop');
    farmerId = user.id;
    merchantId = reqRow.merchant_id;
    requirementId = reqRow.id;
  }
  const dup = q.get("SELECT id FROM offers WHERE listing_id = ? AND merchant_id = ? AND status = 'open'", listing.id, merchantId);
  if (dup) throw new ApiError(409, 'OFFER_EXISTS', 'An offer is already open here', { offerId: dup.id });

  const r = q.run(
    'INSERT INTO offers (listing_id, requirement_id, farmer_id, merchant_id, started_by, last_by, qty_q, price_per_q, batch_id) VALUES (?,?,?,?,?,?,?,?,?)',
    listing.id, requirementId, farmerId, merchantId, user.role, user.role, qty, price, batchId,
  );
  const id = Number(r.lastInsertRowid);
  logEvent(id, user.role, 'offer', qty, price, body.note);
  return id;
}

function actOnOffer(user, offer, body) {
  const action = String(body.action);
  if (offer.status !== 'open') throw bad('OFFER_CLOSED', 'This offer is already closed');
  const myTurn = offer.last_by !== user.role;

  if (action === 'withdraw') {
    if (myTurn) throw bad('NOT_YOUR_MOVE', 'You can only take back your own offer');
    q.run("UPDATE offers SET status = 'withdrawn', updated_at = datetime('now') WHERE id = ?", offer.id);
    logEvent(offer.id, user.role, 'withdraw', offer.qty_q, offer.price_per_q, body.note);
    return {};
  }
  if (!myTurn) throw bad('NOT_YOUR_MOVE', 'Waiting for the other side to reply');

  if (action === 'reject') {
    q.run("UPDATE offers SET status = 'rejected', updated_at = datetime('now') WHERE id = ?", offer.id);
    logEvent(offer.id, user.role, 'reject', offer.qty_q, offer.price_per_q, body.note);
    return {};
  }

  const listing = q.get('SELECT * FROM listings WHERE id = ?', offer.listing_id);

  if (action === 'counter') {
    const qty = num(body.qtyQ ?? offer.qty_q, { min: 1, max: 1e6, field: 'qtyQ' });
    const price = num(body.pricePerQ, { min: 1, max: 1e6, field: 'pricePerQ' });
    if (qty > listing.qty_left_q) throw bad('QTY_TOO_HIGH', 'More than what is left', { field: 'qtyQ', max: listing.qty_left_q });
    q.run("UPDATE offers SET qty_q = ?, price_per_q = ?, last_by = ?, updated_at = datetime('now') WHERE id = ?", qty, price, user.role, offer.id);
    logEvent(offer.id, user.role, 'counter', qty, price, body.note);
    return {};
  }

  if (action === 'accept') {
    if (!['ready', 'upcoming'].includes(listing.status) || offer.qty_q > listing.qty_left_q) {
      throw bad('QTY_TOO_HIGH', 'Not enough crop left for this offer', { max: listing.qty_left_q });
    }
    return tx(() => {
      q.run("UPDATE offers SET status = 'accepted', updated_at = datetime('now') WHERE id = ?", offer.id);
      logEvent(offer.id, user.role, 'accept', offer.qty_q, offer.price_per_q, body.note);
      const left = Math.round((listing.qty_left_q - offer.qty_q) * 100) / 100;
      q.run('UPDATE listings SET qty_left_q = ?, status = ? WHERE id = ?', left, left <= 0 ? 'sold' : listing.status, listing.id);
      const stale = q.all("SELECT * FROM offers WHERE listing_id = ? AND status = 'open' AND qty_q > ?", listing.id, left);
      for (const s of stale) {
        q.run("UPDATE offers SET status = 'expired', updated_at = datetime('now') WHERE id = ?", s.id);
        logEvent(s.id, 'system', 'expire', s.qty_q, s.price_per_q, '');
      }
      const d = q.run(
        'INSERT INTO deals (offer_id, listing_id, farmer_id, merchant_id, crop, qty_q, price_per_q) VALUES (?,?,?,?,?,?,?)',
        offer.id, listing.id, offer.farmer_id, offer.merchant_id, listing.crop, offer.qty_q, offer.price_per_q,
      );
      return { dealId: Number(d.lastInsertRowid) };
    });
  }
  throw bad('BAD_ACTION', 'Unknown action');
}

// ---------- routes ----------

const routes = [];
const route = (method, pattern, fn) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), '(\\d+|[a-f0-9]{32})')) + '$');
  routes.push({ method, re, keys, fn });
};

route('GET', '/api/meta', () => ({
  crops: CROPS,
  fertilizers: FERTILIZERS,
  grades: GRADES,
  locations: LOCATIONS,
  kycProvider: { id: kycProvider().id, isDemo: kycProvider().isDemo },
}));

// --- auth ---

route('POST', '/api/auth/otp', ({ body }) => {
  const phone = str(body.phone, 10);
  if (!phoneOk(phone)) throw bad('INVALID_FIELD', 'Enter a 10-digit mobile number', { field: 'phone' });
  const code = String(randomInt(100000, 1000000));
  q.run('INSERT INTO otps (phone, code, expires_at, tries) VALUES (?,?,?,0) ON CONFLICT(phone) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at, tries = 0',
    phone, code, Date.now() + 10 * 60_000);
  const exists = !!q.get('SELECT 1 AS x FROM users WHERE phone = ?', phone);
  // No SMS gateway in this demo, so the code is returned and shown on screen.
  return { sent: true, demoOtp: code, registered: exists };
});

route('POST', '/api/auth/verify', ({ body, res }) => {
  const phone = str(body.phone, 10);
  const otp = q.get('SELECT * FROM otps WHERE phone = ?', phone);
  if (!otp || otp.expires_at < Date.now()) throw bad('OTP_EXPIRED', 'Code expired. Ask for a new one');
  if (otp.tries >= 5) throw bad('OTP_LOCKED', 'Too many wrong tries. Ask for a new code');
  if (otp.code !== str(body.code, 6)) {
    q.run('UPDATE otps SET tries = tries + 1 WHERE phone = ?', phone);
    throw bad('OTP_WRONG', 'Wrong code', { field: 'code' });
  }
  let user = q.get('SELECT * FROM users WHERE phone = ?', phone);
  if (!user) {
    const s = body.signup;
    if (!s) return { needsSignup: true };
    const role = s.role === 'merchant' ? 'merchant' : s.role === 'farmer' ? 'farmer' : null;
    if (!role) throw bad('INVALID_FIELD', 'Choose farmer or merchant', { field: 'role' });
    const name = str(s.name, 60);
    if (name.length < 2) throw bad('INVALID_FIELD', 'Enter your name', { field: 'name' });
    if (!validPlace(s.state, s.district)) throw bad('INVALID_FIELD', 'Choose state and district', { field: 'district' });
    const buys = Array.isArray(s.buys) ? s.buys.filter((c) => CROP_IDS.includes(c)) : [];
    const firm = str(s.firmName, 80);
    if (role === 'merchant' && firm.length < 2) throw bad('INVALID_FIELD', 'Enter your firm name', { field: 'firmName' });
    const r = q.run(
      'INSERT INTO users (role, name, phone, state, district, village, lang, land_acres, firm_name, buys, capacity_q) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      role, name, phone, s.state, s.district, str(s.village, 60), s.lang === 'en' ? 'en' : 'hi',
      role === 'farmer' && s.landAcres ? num(s.landAcres, { min: 0.1, max: 5000, field: 'landAcres' }) : null,
      role === 'merchant' ? firm : null, JSON.stringify(buys),
      role === 'merchant' && s.capacityQ ? num(s.capacityQ, { min: 1, max: 1e7, field: 'capacityQ' }) : null,
    );
    user = q.get('SELECT * FROM users WHERE id = ?', Number(r.lastInsertRowid));
  }
  q.run('DELETE FROM otps WHERE phone = ?', phone);
  return { user: selfUser(user), _headers: startSession(res, user.id) };
});

route('POST', '/api/auth/demo', ({ body, res }) => {
  const role = body.role === 'merchant' ? 'merchant' : 'farmer';
  const user = q.get('SELECT * FROM users WHERE is_demo = 1 AND role = ? ORDER BY id LIMIT 1', role);
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'Demo account missing');
  return { user: selfUser(user), _headers: startSession(res, user.id) };
});

route('POST', '/api/auth/logout', ({ req }) => {
  const token = cookieToken(req);
  if (token) q.run('DELETE FROM sessions WHERE token = ?', token);
  return { ok: true, _headers: { 'Set-Cookie': 'krishi_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' } };
});

route('GET', '/api/me', ({ user }) => ({ user: user ? selfUser(user) : null }));

route('PATCH', '/api/me', ({ user, body }) => {
  requireUser(user);
  if (body.lang) q.run('UPDATE users SET lang = ? WHERE id = ?', body.lang === 'en' ? 'en' : 'hi', user.id);
  if (body.about !== undefined) q.run('UPDATE users SET about = ? WHERE id = ?', str(body.about, 300), user.id);
  if (body.village !== undefined) q.run('UPDATE users SET village = ? WHERE id = ?', str(body.village, 60), user.id);
  if (user.role === 'farmer' && body.landAcres !== undefined) {
    q.run('UPDATE users SET land_acres = ? WHERE id = ?', num(body.landAcres, { min: 0.1, max: 5000, field: 'landAcres' }), user.id);
  }
  if (user.role === 'merchant') {
    if (Array.isArray(body.buys)) q.run('UPDATE users SET buys = ? WHERE id = ?', JSON.stringify(body.buys.filter((c) => CROP_IDS.includes(c))), user.id);
    if (body.capacityQ !== undefined) q.run('UPDATE users SET capacity_q = ? WHERE id = ?', num(body.capacityQ, { min: 1, max: 1e7, field: 'capacityQ' }), user.id);
  }
  return { user: selfUser(q.get('SELECT * FROM users WHERE id = ?', user.id)) };
});

// --- identity check (mock) ---

route('POST', '/api/kyc/start', ({ user }) => {
  requireUser(user);
  if (user.kyc_status === 'verified') throw bad('ALREADY_VERIFIED', 'Already verified');
  const provider = kycProvider();
  const state = newState();
  const begun = provider.begin({ user, state });
  q.run('INSERT INTO kyc_requests (user_id, provider, state) VALUES (?,?,?)', user.id, provider.id, state);
  return { provider: provider.id, isDemo: provider.isDemo, ...begun };
});

// Stands in for the consent screen a real document locker hosts on its own site.
route('POST', '/api/kyc/mock-consent', ({ user, body }) => {
  requireUser(user);
  const provider = kycProvider();
  if (!provider.isDemo) throw new ApiError(404, 'NOT_FOUND', 'Not available');
  const reqRow = q.get("SELECT * FROM kyc_requests WHERE state = ? AND user_id = ? AND status = 'started'", str(body.state, 40), user.id);
  if (!reqRow) throw bad('KYC_STATE', 'This check has expired. Start again');
  return provider.authorize({ state: reqRow.state, allow: body.allow === true });
});

route('POST', '/api/kyc/complete', ({ user, body }) => {
  requireUser(user);
  const reqRow = q.get("SELECT * FROM kyc_requests WHERE state = ? AND user_id = ? AND status = 'started'", str(body.state, 40), user.id);
  if (!reqRow) throw bad('KYC_STATE', 'This check has expired. Start again');
  const result = kycProvider().finish({ user, state: reqRow.state, code: str(body.code, 40) });
  if (result.verified && !namesMatch(result.identity.name, user.name)) {
    result.verified = false;
    result.reason = 'NAME_MISMATCH';
  }
  if (!result.verified) {
    q.run("UPDATE kyc_requests SET status = 'failed', payload = ? WHERE id = ?", result.reason, reqRow.id);
    throw bad(result.reason || 'KYC_FAILED', 'Verification did not complete');
  }
  const record = { provider: reqRow.provider, identity: result.identity, documents: result.documents };
  q.run("UPDATE kyc_requests SET status = 'verified' WHERE id = ?", reqRow.id);
  q.run("UPDATE users SET kyc_status = 'verified', kyc_json = ?, kyc_at = datetime('now') WHERE id = ?", JSON.stringify(record), user.id);
  return { user: selfUser(q.get('SELECT * FROM users WHERE id = ?', user.id)) };
});

// --- listings (a farmer's crop on sale) ---

route('GET', '/api/listings', ({ user, url }) => {
  const p = url.searchParams;
  const where = ["l.status IN ('ready','upcoming')"];
  const args = [];
  if (CROP_IDS.includes(p.get('crop'))) { where.push('l.crop = ?'); args.push(p.get('crop')); }
  if (p.get('state')) { where.push('u.state = ?'); args.push(p.get('state')); }
  if (p.get('district')) { where.push('u.district = ?'); args.push(p.get('district')); }
  if (['ready', 'upcoming'].includes(p.get('status'))) { where.push('l.status = ?'); args.push(p.get('status')); }
  if (Number(p.get('minQty')) > 0) { where.push('l.qty_left_q >= ?'); args.push(Number(p.get('minQty'))); }
  if (Number(p.get('maxPrice')) > 0) { where.push('l.price_per_q <= ?'); args.push(Number(p.get('maxPrice'))); }
  if (p.get('verified') === '1') where.push("u.kyc_status = 'verified'");
  if (p.get('organic') === '1') where.push('l.organic = 1');
  if (Number(p.get('farmer')) > 0) { where.push('l.farmer_id = ?'); args.push(Number(p.get('farmer'))); }
  const order = { price: 'l.price_per_q ASC', qty: 'l.qty_left_q DESC', soon: 'l.available_from ASC', new: 'l.id DESC' }[p.get('sort')] || 'l.id DESC';
  const rows = q.all(`SELECT l.* FROM listings l JOIN users u ON u.id = l.farmer_id WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 200`, ...args);
  const listings = rows.map((l) => listingShape(l, user));
  return { listings, totalQtyQ: Math.round(rows.reduce((s, l) => s + l.qty_left_q, 0)) };
});

route('GET', '/api/my/listings', ({ user }) => {
  requireRole(user, 'farmer');
  return { listings: q.all('SELECT * FROM listings WHERE farmer_id = ? ORDER BY id DESC', user.id).map((l) => listingShape(l, user)) };
});

route('GET', '/api/listings/:id', ({ user, params }) => {
  const l = q.get('SELECT * FROM listings WHERE id = ?', params.id);
  if (!l) throw new ApiError(404, 'NOT_FOUND', 'Listing not found');
  return { listing: listingShape(l, user) };
});

function listingFields(body) {
  if (!CROP_IDS.includes(body.crop)) throw bad('INVALID_FIELD', 'Choose a crop', { field: 'crop' });
  const status = body.status === 'upcoming' ? 'upcoming' : 'ready';
  const availableFrom = isoDate(body.availableFrom || today(), 'availableFrom');
  if (status === 'upcoming' && availableFrom <= today()) throw bad('INVALID_FIELD', 'Harvest date must be in the future', { field: 'availableFrom' });
  return {
    crop: body.crop,
    variety: str(body.variety, 60),
    qty: num(body.qtyQ, { min: 1, max: 1e6, field: 'qtyQ' }),
    price: num(body.pricePerQ, { min: 1, max: 1e6, field: 'pricePerQ' }),
    status,
    availableFrom,
    grade: GRADES.some((g) => g.id === body.grade) ? body.grade : 'FAQ',
    moisture: body.moisturePct === '' || body.moisturePct == null ? null : num(body.moisturePct, { min: 0, max: 60, field: 'moisturePct' }),
    organic: body.organic ? 1 : 0,
    transport: body.needsTransport ? 1 : 0,
    area: body.areaAcres === '' || body.areaAcres == null ? null : num(body.areaAcres, { min: 0.05, max: 5000, field: 'areaAcres' }),
    note: str(body.note, 300),
    source: body.source === 'estimate' ? 'estimate' : 'manual',
  };
}

route('POST', '/api/listings', ({ user, body }) => {
  requireRole(user, 'farmer');
  requireVerified(user);
  const f = listingFields(body);
  const r = q.run(
    'INSERT INTO listings (farmer_id, crop, variety, qty_q, qty_left_q, price_per_q, status, available_from, grade, moisture_pct, organic, needs_transport, area_acres, note, source) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    user.id, f.crop, f.variety, f.qty, f.qty, f.price, f.status, f.availableFrom, f.grade, f.moisture, f.organic, f.transport, f.area, f.note, f.source,
  );
  return { listing: listingShape(q.get('SELECT * FROM listings WHERE id = ?', Number(r.lastInsertRowid)), user) };
});

route('PATCH', '/api/listings/:id', ({ user, body, params }) => {
  requireRole(user, 'farmer');
  const l = q.get('SELECT * FROM listings WHERE id = ?', params.id);
  if (!l || l.farmer_id !== user.id) throw new ApiError(404, 'NOT_FOUND', 'Listing not found');
  if (body.action === 'close') {
    tx(() => {
      q.run("UPDATE listings SET status = 'closed' WHERE id = ?", l.id);
      for (const o of q.all("SELECT * FROM offers WHERE listing_id = ? AND status = 'open'", l.id)) {
        q.run("UPDATE offers SET status = 'expired', updated_at = datetime('now') WHERE id = ?", o.id);
        logEvent(o.id, 'system', 'expire', o.qty_q, o.price_per_q, '');
      }
    });
  } else if (body.action === 'ready') {
    if (l.status !== 'upcoming') throw bad('BAD_ACTION', 'Only an upcoming crop can be marked ready');
    q.run("UPDATE listings SET status = 'ready', available_from = ? WHERE id = ?", today(), l.id);
  } else {
    requireVerified(user);
    if (!['ready', 'upcoming'].includes(l.status)) throw bad('LISTING_CLOSED', 'This crop is no longer on sale');
    const price = num(body.pricePerQ ?? l.price_per_q, { min: 1, max: 1e6, field: 'pricePerQ' });
    const left = num(body.qtyLeftQ ?? l.qty_left_q, { min: 1, max: 1e6, field: 'qtyLeftQ' });
    q.run('UPDATE listings SET price_per_q = ?, qty_left_q = ?, qty_q = MAX(qty_q, ?) WHERE id = ?', price, left, left, l.id);
  }
  return { listing: listingShape(q.get('SELECT * FROM listings WHERE id = ?', l.id), user) };
});

// --- people ---

route('GET', '/api/merchants', ({ user, url }) => {
  const p = url.searchParams;
  const where = ["role = 'merchant'"];
  const args = [];
  if (p.get('state')) { where.push('state = ?'); args.push(p.get('state')); }
  if (p.get('district')) { where.push('district = ?'); args.push(p.get('district')); }
  if (p.get('verified') === '1') where.push("kyc_status = 'verified'");
  let rows = q.all(`SELECT * FROM users WHERE ${where.join(' AND ')} ORDER BY (kyc_status = 'verified') DESC, id LIMIT 200`, ...args);
  const crop = p.get('crop');
  if (CROP_IDS.includes(crop)) rows = rows.filter((u) => JSON.parse(u.buys || '[]').includes(crop));
  return { merchants: rows.map((u) => publicUser(u, user)) };
});

route('GET', '/api/users/:id', ({ user, params }) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', params.id);
  if (!u) throw new ApiError(404, 'NOT_FOUND', 'Person not found');
  const out = { person: publicUser(u, user) };
  out.reviews = q.all(
    `SELECT r.stars, r.comment, r.created_at AS at, f.name AS fromName, d.crop
     FROM ratings r JOIN users f ON f.id = r.from_id JOIN deals d ON d.id = r.deal_id
     WHERE r.to_id = ? ORDER BY r.id DESC LIMIT 20`, u.id);
  if (u.role === 'farmer') {
    out.listings = q.all("SELECT * FROM listings WHERE farmer_id = ? AND status IN ('ready','upcoming') ORDER BY id DESC", u.id).map((l) => listingShape(l, user));
  } else {
    out.requirements = q.all("SELECT * FROM requirements WHERE merchant_id = ? AND status = 'open' ORDER BY id DESC", u.id).map((r) => requirementShape(r, user));
  }
  return out;
});

// --- requirements (what a merchant wants to buy) ---

route('GET', '/api/requirements', ({ user, url }) => {
  const p = url.searchParams;
  const where = ["r.status = 'open'"];
  const args = [];
  if (CROP_IDS.includes(p.get('crop'))) { where.push('r.crop = ?'); args.push(p.get('crop')); }
  if (p.get('state')) { where.push('u.state = ?'); args.push(p.get('state')); }
  if (p.get('district')) { where.push('u.district = ?'); args.push(p.get('district')); }
  if (p.get('verified') === '1') where.push("u.kyc_status = 'verified'");
  if (Number(p.get('minQty')) > 0) { where.push('r.qty_q >= ?'); args.push(Number(p.get('minQty'))); }
  if (Number(p.get('minPrice')) > 0) { where.push('r.price_per_q >= ?'); args.push(Number(p.get('minPrice'))); }
  if (p.get('mine') === '1' && user) { where.length = 0; where.push('r.merchant_id = ?'); args.length = 0; args.push(user.id); }
  const order = p.get('sort') === 'price' ? 'r.price_per_q DESC' : p.get('sort') === 'qty' ? 'r.qty_q DESC' : 'r.id DESC';
  const rows = q.all(`SELECT r.* FROM requirements r JOIN users u ON u.id = r.merchant_id WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 200`, ...args);
  return { requirements: rows.map((r) => requirementShape(r, user)) };
});

route('POST', '/api/requirements', ({ user, body }) => {
  requireRole(user, 'merchant');
  requireVerified(user);
  if (!CROP_IDS.includes(body.crop)) throw bad('INVALID_FIELD', 'Choose a crop', { field: 'crop' });
  const neededBy = isoDate(body.neededBy, 'neededBy');
  if (neededBy < today()) throw bad('INVALID_FIELD', 'Date must be today or later', { field: 'neededBy' });
  const r = q.run(
    'INSERT INTO requirements (merchant_id, crop, qty_q, price_per_q, needed_by, delivery_place, grade, pickup, note) VALUES (?,?,?,?,?,?,?,?,?)',
    user.id, body.crop, num(body.qtyQ, { min: 1, max: 1e7, field: 'qtyQ' }), num(body.pricePerQ, { min: 1, max: 1e6, field: 'pricePerQ' }),
    neededBy, str(body.deliveryPlace, 80), GRADES.some((g) => g.id === body.grade) ? body.grade : 'FAQ', body.pickup === false ? 0 : 1, str(body.note, 300),
  );
  return { requirement: requirementShape(q.get('SELECT * FROM requirements WHERE id = ?', Number(r.lastInsertRowid)), user) };
});

route('PATCH', '/api/requirements/:id', ({ user, params }) => {
  requireRole(user, 'merchant');
  const r = q.get('SELECT * FROM requirements WHERE id = ?', params.id);
  if (!r || r.merchant_id !== user.id) throw new ApiError(404, 'NOT_FOUND', 'Not found');
  q.run("UPDATE requirements SET status = 'closed' WHERE id = ?", r.id);
  return { ok: true };
});

// --- offers ---

route('GET', '/api/offers', ({ user }) => {
  requireUser(user);
  const col = user.role === 'farmer' ? 'farmer_id' : 'merchant_id';
  const rows = q.all(`SELECT * FROM offers WHERE ${col} = ? ORDER BY (status = 'open') DESC, updated_at DESC, id DESC LIMIT 200`, user.id);
  return { offers: rows.map((o) => offerShape(o, user)) };
});

route('POST', '/api/offers', ({ user, body }) => {
  requireVerified(user);
  const id = createOffer(user, body);
  return { offer: offerShape(q.get('SELECT * FROM offers WHERE id = ?', id), user) };
});

// One buying list, many farmers: every line is checked first, then all offers go out together.
route('POST', '/api/offers/bulk', ({ user, body }) => {
  requireRole(user, 'merchant');
  requireVerified(user);
  const items = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
  if (!items.length) throw bad('EMPTY', 'Your buying list is empty');
  const batchId = randomBytes(6).toString('hex');
  const ids = tx(() => items.map((it, i) => {
    try {
      return createOffer(user, { ...it, note: body.note }, batchId);
    } catch (e) {
      if (e instanceof ApiError) e.extra = { ...(e.extra || {}), index: i, listingId: it.listingId };
      throw e;
    }
  }));
  return { batchId, offers: ids.map((id) => offerShape(q.get('SELECT * FROM offers WHERE id = ?', id), user)) };
});

route('POST', '/api/offers/:id/action', ({ user, body, params }) => {
  requireVerified(user);
  const offer = q.get('SELECT * FROM offers WHERE id = ?', params.id);
  if (!offer || (offer.farmer_id !== user.id && offer.merchant_id !== user.id)) throw new ApiError(404, 'NOT_FOUND', 'Offer not found');
  const extra = actOnOffer(user, offer, body);
  return { offer: offerShape(q.get('SELECT * FROM offers WHERE id = ?', offer.id), user), ...extra };
});

// --- deals ---

route('GET', '/api/deals', ({ user }) => {
  requireUser(user);
  const col = user.role === 'farmer' ? 'farmer_id' : 'merchant_id';
  return { deals: q.all(`SELECT * FROM deals WHERE ${col} = ? ORDER BY id DESC`, user.id).map((d) => dealShape(d, user)) };
});

route('POST', '/api/deals/:id/step', ({ user, body, params }) => {
  requireUser(user);
  const d = q.get('SELECT * FROM deals WHERE id = ?', params.id);
  if (!d || (d.farmer_id !== user.id && d.merchant_id !== user.id)) throw new ApiError(404, 'NOT_FOUND', 'Deal not found');
  if (body.step === 'picked_up') {
    if (d.status !== 'agreed') throw bad('BAD_STEP', 'Already marked');
    q.run("UPDATE deals SET status = 'picked_up', picked_up_at = datetime('now') WHERE id = ?", d.id);
  } else if (body.step === 'paid') {
    // Only the farmer can say the money has arrived.
    if (user.role !== 'farmer') throw new ApiError(403, 'WRONG_ROLE', 'Only the farmer confirms payment');
    if (d.status !== 'picked_up') throw bad('BAD_STEP', 'Mark the pickup first');
    q.run("UPDATE deals SET status = 'paid', paid_at = datetime('now') WHERE id = ?", d.id);
  } else throw bad('BAD_STEP', 'Unknown step');
  return { deal: dealShape(q.get('SELECT * FROM deals WHERE id = ?', d.id), user) };
});

route('POST', '/api/deals/:id/rate', ({ user, body, params }) => {
  requireUser(user);
  const d = q.get('SELECT * FROM deals WHERE id = ?', params.id);
  if (!d || (d.farmer_id !== user.id && d.merchant_id !== user.id)) throw new ApiError(404, 'NOT_FOUND', 'Deal not found');
  if (d.status !== 'paid') throw bad('BAD_STEP', 'You can rate after payment is confirmed');
  const stars = num(body.stars, { min: 1, max: 5, field: 'stars' });
  const to = user.id === d.farmer_id ? d.merchant_id : d.farmer_id;
  if (q.get('SELECT 1 AS x FROM ratings WHERE deal_id = ? AND from_id = ?', d.id, user.id)) throw bad('ALREADY_RATED', 'You already rated this deal');
  q.run('INSERT INTO ratings (deal_id, from_id, to_id, stars, comment) VALUES (?,?,?,?,?)', d.id, user.id, to, Math.round(stars), str(body.comment, 200));
  return { deal: dealShape(d, user) };
});

// --- home summary ---

route('GET', '/api/summary', ({ user }) => {
  requireUser(user);
  const col = user.role === 'farmer' ? 'farmer_id' : 'merchant_id';
  const one = (sql, ...a) => q.get(sql, ...a).n;
  const out = {
    offersMyTurn: one(`SELECT COUNT(*) AS n FROM offers WHERE ${col} = ? AND status = 'open' AND last_by != ?`, user.id, user.role),
    offersWaiting: one(`SELECT COUNT(*) AS n FROM offers WHERE ${col} = ? AND status = 'open' AND last_by = ?`, user.id, user.role),
    dealsOpen: one(`SELECT COUNT(*) AS n FROM deals WHERE ${col} = ? AND status != 'paid'`, user.id),
    dealsDone: one(`SELECT COUNT(*) AS n FROM deals WHERE ${col} = ? AND status = 'paid'`, user.id),
    paymentDue: q.get(`SELECT COALESCE(SUM(qty_q * price_per_q), 0) AS n FROM deals WHERE ${col} = ? AND status != 'paid'`, user.id).n,
  };
  if (user.role === 'farmer') {
    out.listingsActive = one("SELECT COUNT(*) AS n FROM listings WHERE farmer_id = ? AND status IN ('ready','upcoming')", user.id);
    out.qtyOnSaleQ = q.get("SELECT COALESCE(SUM(qty_left_q), 0) AS n FROM listings WHERE farmer_id = ? AND status IN ('ready','upcoming')", user.id).n;
  } else {
    out.requirementsOpen = one("SELECT COUNT(*) AS n FROM requirements WHERE merchant_id = ? AND status = 'open'", user.id);
    out.qtyBoughtQ = q.get('SELECT COALESCE(SUM(qty_q), 0) AS n FROM deals WHERE merchant_id = ?', user.id).n;
  }
  return out;
});

// --- mandi rates (demo data) ---

route('GET', '/api/prices', ({ url }) => {
  const crop = url.searchParams.get('crop');
  if (!CROP_IDS.includes(crop)) throw bad('INVALID_FIELD', 'Choose a crop', { field: 'crop' });
  const latestDay = q.get('SELECT MAX(day) AS d FROM prices WHERE crop = ?', crop)?.d;
  const where = url.searchParams.get('state') ? ' AND state = ?' : '';
  const args = url.searchParams.get('state') ? [url.searchParams.get('state')] : [];
  const mandis = q.all(
    `SELECT p.mandi, p.state, p.min_price AS min, p.max_price AS max, p.modal_price AS modal,
            (SELECT modal_price FROM prices o WHERE o.crop = p.crop AND o.mandi = p.mandi AND o.day < p.day ORDER BY o.day DESC LIMIT 1) AS prev
     FROM prices p WHERE p.crop = ? AND p.day = ?${where} ORDER BY p.modal_price DESC`, crop, latestDay, ...args);
  const trend = q.all('SELECT day, ROUND(AVG(modal_price)) AS modal FROM prices WHERE crop = ? GROUP BY day ORDER BY day', crop);
  return { crop, day: latestDay, mandis, trend, isDemo: true };
});

// ---------- dispatcher ----------

export async function handleApi(req, res, url) {
  try {
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = r.re.exec(url.pathname);
      if (!m) continue;
      const params = {};
      r.keys.forEach((k, i) => (params[k] = /^\d+$/.test(m[i + 1]) ? Number(m[i + 1]) : m[i + 1]));
      const body = ['POST', 'PATCH', 'PUT'].includes(req.method) ? await readJson(req) : {};
      const out = (await r.fn({ req, res, url, params, body, user: currentUser(req) })) || {};
      const { _headers, ...payload } = out;
      return send(res, 200, payload, _headers);
    }
    send(res, 404, { error: 'NOT_FOUND', message: 'Not found' });
  } catch (e) {
    if (e instanceof ApiError) return send(res, e.status, { error: e.code, message: e.message, ...(e.extra || {}) });
    console.error(e);
    send(res, 500, { error: 'SERVER', message: 'Server error' });
  }
}
