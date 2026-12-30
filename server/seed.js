// Demo data. Everything here is invented: people, phone numbers, crops on sale,
// offers, deals and mandi rates. It is created once, when the database is empty.
import { q, tx } from './db.js';
import { CROPS } from './crops.js';
import { LOCATIONS } from './locations.js';
import { demoRecord } from './kyc.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261231);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const between = (lo, hi) => lo + rand() * (hi - lo);
const roundTo = (v, step) => Math.round(v / step) * step;
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 19).replace('T', ' ');
const dayOffset = (n) => { const d = new Date(Date.now() + n * 86400000); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

// Rough going rate per quintal used to price demo slips and demo mandi rates
// where there is no MSP to anchor on.
const DEMO_BASE = { potato: 1250, sugarcane: 360 };
const basePrice = (c) => c.msp?.value || DEMO_BASE[c.id] || 2000;

const GROWN = {
  'Uttar Pradesh': ['wheat', 'paddy', 'potato', 'sugarcane', 'mustard'],
  'Madhya Pradesh': ['wheat', 'soybean', 'gram', 'maize'],
  Punjab: ['wheat', 'paddy', 'maize'],
  Haryana: ['wheat', 'paddy', 'mustard', 'cotton'],
  Rajasthan: ['mustard', 'gram', 'wheat', 'groundnut'],
  Maharashtra: ['soybean', 'cotton', 'sugarcane', 'gram', 'maize'],
  Gujarat: ['groundnut', 'cotton', 'wheat'],
  Bihar: ['maize', 'paddy', 'wheat', 'potato'],
  Karnataka: ['maize', 'sugarcane', 'paddy', 'cotton'],
  Telangana: ['paddy', 'cotton', 'maize'],
};

const VARIETY = {
  wheat: ['HD-2967', 'HD-3086', 'PBW-725', 'Lok-1'],
  paddy: ['PR-126', 'Pusa Basmati 1121', 'Swarna', 'MTU-1010'],
  maize: ['हाइब्रिड', 'हाइब्रिड पीला'],
  mustard: ['RH-749', 'Pusa Bold', 'Giriraj'],
  gram: ['JG-11', 'JG-14', 'Pusa-372'],
  soybean: ['JS-335', 'JS-9560'],
  cotton: ['Bt हाइब्रिड'],
  potato: ['Kufri Jyoti', 'Kufri Pukhraj', 'Kufri Bahar'],
  groundnut: ['GG-20', 'TG-37A'],
  sugarcane: ['Co-0238', 'Co-86032'],
};

const FIRST = ['रामसेवक', 'हरप्रीत', 'सुनीता', 'महेश', 'गुरमीत', 'लक्ष्मी', 'राजेंद्र', 'किशन', 'सावित्री', 'दिनेश', 'बलवंत', 'गीता', 'प्रकाश', 'नरेंद्र', 'कमला', 'विजय', 'शंकर', 'अनीता', 'मोहन', 'जसविंदर', 'रेखा', 'भरत', 'सुरेंद्र', 'पार्वती', 'गोपाल', 'इमरान', 'वेंकट', 'नागराज'];
const LAST = { 'Uttar Pradesh': ['यादव', 'वर्मा', 'सिंह', 'मौर्य'], 'Madhya Pradesh': ['पटेल', 'चौहान', 'मीणा', 'परमार'], Punjab: ['सिंह', 'संधू', 'गिल', 'बराड़'], Haryana: ['मलिक', 'दहिया', 'सिंह', 'हुड्डा'], Rajasthan: ['जाट', 'मीणा', 'गुर्जर', 'शेखावत'], Maharashtra: ['पाटिल', 'शिंदे', 'जाधव', 'देशमुख'], Gujarat: ['पटेल', 'सोलंकी', 'चौधरी'], Bihar: ['कुमार', 'राय', 'मंडल', 'सिंह'], Karnataka: ['गौड़ा', 'पाटिल', 'रेड्डी'], Telangana: ['रेड्डी', 'राव', 'गौड़'] };
const VILLAGES = ['रामपुर', 'माधोपुर', 'नयागाँव', 'शिवपुरी', 'बड़ागाँव', 'पिपरिया', 'खेड़ा', 'सुल्तानपुर', 'चकिया', 'देवरी', 'हरिपुर', 'लालपुर'];

const MERCHANTS = [
  ['सुरेश अग्रवाल', 'अग्रवाल ट्रेडिंग कंपनी', 'Uttar Pradesh', 'Lucknow', ['wheat', 'paddy', 'mustard', 'potato'], 6000, 'गेहूँ और धान की थोक खरीद। उठान अपनी गाड़ी से, भुगतान 24 घंटे में बैंक खाते में।', true],
  ['इंदरजीत ढिल्लों', 'ढिल्लों एग्रो ट्रेडर्स', 'Punjab', 'Ludhiana', ['wheat', 'paddy', 'maize'], 12000, 'आटा मिलों और चावल मिलों के लिए खरीद।', true],
  ['मनोज जैन', 'जैन दाल मिल', 'Madhya Pradesh', 'Indore', ['gram', 'soybean', 'wheat'], 8000, 'चना और सोयाबीन सीधे किसान से। नमी 12% से कम चाहिए।', true],
  ['रमेश गोयल', 'गोयल ऑयल मिल', 'Rajasthan', 'Alwar', ['mustard', 'groundnut'], 5000, 'सरसों में तेल की मात्रा के हिसाब से भाव।', true],
  ['सचिन कुलकर्णी', 'कुलकर्णी कॉटन एंड ग्रेन्स', 'Maharashtra', 'Akola', ['cotton', 'soybean', 'gram'], 9000, 'कपास और सोयाबीन की खरीद, जिनिंग मिल के लिए।', true],
  ['भावेश पटेल', 'पटेल पीनट एक्सपोर्ट्स', 'Gujarat', 'Rajkot', ['groundnut', 'cotton'], 7000, 'निर्यात गुणवत्ता की मूँगफली।', true],
  ['अजय गुप्ता', 'गुप्ता कोल्ड स्टोरेज', 'Uttar Pradesh', 'Agra', ['potato'], 15000, 'आलू की खरीद और भंडारण।', true],
  ['संजय प्रसाद', 'प्रसाद फीड्स', 'Bihar', 'Purnia', ['maize'], 10000, 'पोल्ट्री फीड के लिए मक्का।', true],
  ['वीरेंद्र सांगवान', 'सांगवान ट्रेडिंग', 'Haryana', 'Karnal', ['wheat', 'paddy', 'mustard'], 4000, '', false],
  ['श्रीनिवास राव', 'राव राइस मिल', 'Telangana', 'Nizamabad', ['paddy', 'maize'], 11000, 'धान की सीधी खरीद, मिल पर तौल।', true],
];

function insertUser(u) {
  const r = q.run(
    `INSERT INTO users (role, name, phone, state, district, village, land_acres, firm_name, buys, capacity_q, about, is_demo, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    u.role, u.name, u.phone, u.state, u.district, u.village || '', u.land_acres ?? null, u.firm_name ?? null,
    JSON.stringify(u.buys || []), u.capacity_q ?? null, u.about || '', u.is_demo ? 1 : 0, u.created_at,
  );
  const id = Number(r.lastInsertRowid);
  if (u.verified) {
    q.run("UPDATE users SET kyc_status = 'verified', kyc_json = ?, kyc_at = ? WHERE id = ?", JSON.stringify(demoRecord(u)), u.created_at, id);
  }
  return id;
}

function insertListing(farmerId, cropId, opts = {}) {
  const c = CROPS.find((x) => x.id === cropId);
  const base = basePrice(c);
  // Kharif crops are in the godown by now; rabi crops are mostly still standing.
  const standing = opts.status ? opts.status === 'upcoming' : c.season === 'rabi' && rand() < 0.75;
  const qty = opts.qty ?? roundTo(between(20, cropId === 'sugarcane' ? 900 : cropId === 'potato' ? 400 : 180), 5);
  const price = opts.price ?? roundTo(base * between(0.96, 1.12), cropId === 'sugarcane' ? 5 : 10);
  const r = q.run(
    `INSERT INTO listings (farmer_id, crop, variety, qty_q, qty_left_q, price_per_q, status, available_from, grade, moisture_pct, organic, needs_transport, area_acres, note, source, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    farmerId, cropId, opts.variety ?? pick(VARIETY[cropId]), qty, qty, price, standing ? 'upcoming' : 'ready',
    standing ? dayOffset(Math.round(between(35, 110))) : dayOffset(-Math.round(between(0, 6))),
    opts.grade ?? pick(['A', 'FAQ', 'FAQ', 'B']), standing || cropId === 'sugarcane' || cropId === 'potato' ? null : roundTo(between(9, 15), 0.5),
    rand() < 0.12 ? 1 : 0, rand() < 0.4 ? 1 : 0, roundTo(qty / between(14, 22), 0.5) || 1,
    opts.note ?? '', standing ? 'estimate' : 'manual', daysAgo(opts.age ?? Math.round(between(0, 20))),
  );
  return Number(r.lastInsertRowid);
}

function offer(listingId, merchantId, { qty, price, by = 'merchant', note = '', age = 2, requirementId = null }) {
  const l = q.get('SELECT * FROM listings WHERE id = ?', listingId);
  const r = q.run(
    'INSERT INTO offers (listing_id, requirement_id, farmer_id, merchant_id, started_by, last_by, qty_q, price_per_q, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    listingId, requirementId, l.farmer_id, merchantId, by, by, qty, price, daysAgo(age), daysAgo(age),
  );
  const id = Number(r.lastInsertRowid);
  q.run('INSERT INTO offer_events (offer_id, by_role, kind, qty_q, price_per_q, note, at) VALUES (?,?,?,?,?,?,?)', id, by, 'offer', qty, price, note, daysAgo(age));
  return id;
}
function counter(offerId, by, price, note, age) {
  const o = q.get('SELECT * FROM offers WHERE id = ?', offerId);
  q.run('UPDATE offers SET price_per_q = ?, last_by = ?, updated_at = ? WHERE id = ?', price, by, daysAgo(age), offerId);
  q.run('INSERT INTO offer_events (offer_id, by_role, kind, qty_q, price_per_q, note, at) VALUES (?,?,?,?,?,?,?)', offerId, by, 'counter', o.qty_q, price, note, daysAgo(age));
}
function accept(offerId, by, age, status = 'agreed', rate = null) {
  const o = q.get('SELECT * FROM offers WHERE id = ?', offerId);
  const l = q.get('SELECT * FROM listings WHERE id = ?', o.listing_id);
  q.run("UPDATE offers SET status = 'accepted', updated_at = ? WHERE id = ?", daysAgo(age), offerId);
  q.run('INSERT INTO offer_events (offer_id, by_role, kind, qty_q, price_per_q, at) VALUES (?,?,?,?,?,?)', offerId, by, 'accept', o.qty_q, o.price_per_q, daysAgo(age));
  const left = l.qty_left_q - o.qty_q;
  q.run('UPDATE listings SET qty_left_q = ?, status = ? WHERE id = ?', left, left <= 0 ? 'sold' : l.status, l.id);
  const d = q.run(
    'INSERT INTO deals (offer_id, listing_id, farmer_id, merchant_id, crop, qty_q, price_per_q, status, picked_up_at, paid_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    offerId, l.id, o.farmer_id, o.merchant_id, l.crop, o.qty_q, o.price_per_q, status,
    status === 'agreed' ? null : daysAgo(Math.max(0, age - 2)), status === 'paid' ? daysAgo(Math.max(0, age - 3)) : null, daysAgo(age),
  );
  const dealId = Number(d.lastInsertRowid);
  if (rate) {
    q.run('INSERT INTO ratings (deal_id, from_id, to_id, stars, comment, created_at) VALUES (?,?,?,?,?,?)', dealId, o.farmer_id, o.merchant_id, rate[0], rate[1], daysAgo(Math.max(0, age - 4)));
    q.run('INSERT INTO ratings (deal_id, from_id, to_id, stars, comment, created_at) VALUES (?,?,?,?,?,?)', dealId, o.merchant_id, o.farmer_id, rate[2], rate[3], daysAgo(Math.max(0, age - 4)));
  }
  return dealId;
}

function seedPrices() {
  const ins = (crop, mandi, state, day, min, max, modal) =>
    q.run('INSERT INTO prices (crop, mandi, state, day, min_price, max_price, modal_price) VALUES (?,?,?,?,?,?,?)', crop, mandi, state, day, min, max, modal);
  for (const loc of LOCATIONS) {
    for (const cropId of GROWN[loc.state]) {
      const c = CROPS.find((x) => x.id === cropId);
      const step = cropId === 'sugarcane' ? 1 : 5;
      for (const [district, districtHi] of loc.districts.slice(0, 3)) {
        let modal = basePrice(c) * between(0.93, 1.08);
        for (let d = 13; d >= 0; d--) {
          modal *= 1 + between(-0.012, 0.014);
          const m = roundTo(modal, step);
          ins(cropId, districtHi, loc.state, dayOffset(-d), roundTo(m * between(0.93, 0.97), step), roundTo(m * between(1.03, 1.08), step), m);
        }
        void district;
      }
    }
  }
}

export function seedIfEmpty() {
  if (q.get('SELECT COUNT(*) AS n FROM users').n > 0) return false;
  tx(() => {
    let phone = 9000000000;
    const nextPhone = () => String(++phone);

    // --- merchants (the first one is the one-tap demo merchant) ---
    const merchantIds = MERCHANTS.map(([name, firm, state, district, buys, cap, about, verified], i) =>
      insertUser({ role: 'merchant', name, firm_name: firm, phone: nextPhone(), state, district, buys, capacity_q: cap, about, verified, is_demo: i === 0, created_at: daysAgo(200 - i * 9) }));
    const demoMerchant = merchantIds[0];

    // --- farmers (the first one is the one-tap demo farmer) ---
    const demoFarmer = insertUser({ role: 'farmer', name: 'रामसेवक यादव', phone: nextPhone(), state: 'Uttar Pradesh', district: 'Hardoi', village: 'माधोपुर', land_acres: 6.5,
      about: 'गेहूँ, धान और सरसों की खेती। तौल काँटे पर, माल साफ़ और सूखा।', verified: true, is_demo: true, created_at: daysAgo(160) });

    const farmers = [];
    const used = new Set(['रामसेवक यादव']);
    for (const loc of LOCATIONS) {
      const count = loc.state === 'Uttar Pradesh' ? 6 : 3;
      for (let i = 0; i < count; i++) {
        let name;
        do { name = `${pick(FIRST)} ${pick(LAST[loc.state])}`; } while (used.has(name));
        used.add(name);
        const [district] = pick(loc.districts);
        const u = { role: 'farmer', name, phone: nextPhone(), state: loc.state, district, village: pick(VILLAGES), land_acres: roundTo(between(1.5, 22), 0.5),
          verified: rand() < 0.8, created_at: daysAgo(Math.round(between(20, 150))) };
        farmers.push({ id: insertUser(u), ...u });
      }
    }

    // --- crops on sale ---
    const byCrop = {};
    for (const f of farmers) {
      const crops = [...GROWN[f.state]].sort(() => rand() - 0.5).slice(0, rand() < 0.45 ? 2 : 1);
      for (const c of crops) (byCrop[c] ||= []).push(insertListing(f.id, c));
    }

    const wheat = insertListing(demoFarmer, 'wheat', { status: 'ready', qty: 120, price: 2680, variety: 'HD-2967', grade: 'A', age: 6, note: 'पिछले सीज़न का भंडारित गेहूँ, साफ़ और सूखा। तौल गाँव के काँटे पर।' });
    const paddy = insertListing(demoFarmer, 'paddy', { status: 'ready', qty: 85, price: 2520, variety: 'PR-126', grade: 'FAQ', age: 11 });
    const mustard = insertListing(demoFarmer, 'mustard', { status: 'upcoming', qty: 30, price: 6700, variety: 'RH-749', grade: 'FAQ', age: 3 });
    const oldWheat = insertListing(demoFarmer, 'wheat', { status: 'ready', qty: 60, price: 2600, variety: 'HD-3086', grade: 'FAQ', age: 58 });
    void mustard;

    // --- what merchants want ---
    const need = (merchantIdx, crop, qty, mult, by, note = '', pickup = 1) => Number(q.run(
      'INSERT INTO requirements (merchant_id, crop, qty_q, price_per_q, needed_by, delivery_place, grade, pickup, note, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      merchantIds[merchantIdx], crop, qty, roundTo(basePrice(CROPS.find((c) => c.id === crop)) * mult, 10), dayOffset(by), '', 'FAQ', pickup, note, daysAgo(Math.round(between(1, 9))),
    ).lastInsertRowid);
    need(0, 'wheat', 1500, 1.03, 21, 'नमी 12% से कम। उठान हमारी गाड़ी से।');
    need(0, 'paddy', 800, 1.02, 14);
    need(1, 'paddy', 2500, 1.04, 18, 'PR किस्में। मिल पर तौल।', 0);
    need(2, 'gram', 900, 1.05, 30, 'दाल मिल के लिए, दाना मोटा चाहिए।');
    need(3, 'mustard', 1200, 1.04, 75, 'नई फसल के अग्रिम सौदे भी करेंगे।');
    need(4, 'soybean', 1500, 1.03, 20);
    need(5, 'groundnut', 1000, 1.05, 25, 'बोल्ड दाना, निर्यात गुणवत्ता।');
    need(6, 'potato', 3000, 1.0, 60);
    need(7, 'maize', 2000, 1.02, 15, 'नमी 14% तक।');
    const wheatNeedPunjab = need(1, 'wheat', 2000, 1.04, 28);

    // --- haggling on the demo farmer's crops ---
    offer(wheat, merchantIds[1], { qty: 120, price: 2640, note: 'पूरा माल लेंगे। उठान 3 दिन में, भुगतान उसी दिन।', age: 1 });           // farmer's turn
    const o2 = offer(wheat, demoMerchant, { qty: 80, price: 2620, note: 'लखनऊ तक की ढुलाई हमारी।', age: 4 });
    counter(o2, 'farmer', 2670, '2670 से कम में नहीं हो पाएगा, माल ए ग्रेड है।', 2);                                                   // merchant's turn
    offer(paddy, merchantIds[9], { qty: 45, price: 2470, age: 2 });                                                                  // farmer's turn
    const o4 = offer(paddy, demoMerchant, { qty: 40, price: 2500, age: 9 });
    accept(o4, 'farmer', 7, 'picked_up');                                                                                           // payment pending
    const o5 = offer(oldWheat, demoMerchant, { qty: 60, price: 2590, age: 50 });
    accept(o5, 'farmer', 48, 'paid', [5, 'तौल सही थी और पैसा अगले ही दिन खाते में आ गया।', 5, 'माल बताई गुणवत्ता का था, समय पर तैयार मिला।']);
    const o6 = offer(wheat, merchantIds[8], { qty: 50, price: 2500, age: 5 });
    q.run("UPDATE offers SET status = 'rejected' WHERE id = ?", o6);
    q.run('INSERT INTO offer_events (offer_id, by_role, kind, qty_q, price_per_q, note, at) VALUES (?,?,?,?,?,?,?)', o6, 'farmer', 'reject', 50, 2500, 'भाव बहुत कम है।', daysAgo(4));
    // the demo farmer answered a demand himself
    const o7 = offer(wheat, merchantIds[1], { qty: 100, price: 2700, by: 'farmer', requirementId: wheatNeedPunjab, age: 0 });
    q.run("UPDATE offers SET status = 'withdrawn' WHERE id = ?", o7);
    q.run('INSERT INTO offer_events (offer_id, by_role, kind, qty_q, price_per_q, at) VALUES (?,?,?,?,?,?)', o7, 'farmer', 'withdraw', 100, 2700, daysAgo(0));

    // --- the demo merchant's other dealings, and history that gives people ratings ---
    const comments = [
      [5, 'भुगतान समय पर मिला।', 4, 'माल ठीक था, नमी थोड़ी ज़्यादा।'],
      [4, 'उठान में एक दिन की देरी हुई, बाकी सब ठीक।', 5, 'साफ़ माल, सही तौल।'],
      [5, 'सीधा सौदा, कोई कटौती नहीं।', 5, 'भरोसेमंद किसान।'],
      [3, 'भुगतान में चार दिन लगे।', 4, 'माल ठीक था।'],
      [5, 'भाव मंडी से अच्छा मिला।', 5, 'दाना एक समान था।'],
    ];
    let k = 0;
    for (const [crop, ids] of Object.entries(byCrop)) {
      const buyers = merchantIds.filter((_, i) => MERCHANTS[i][4].includes(crop) && MERCHANTS[i][7]);
      if (!buyers.length) continue;
      ids.forEach((listingId, i) => {
        const l = q.get('SELECT * FROM listings WHERE id = ?', listingId);
        const farmer = q.get('SELECT kyc_status FROM users WHERE id = ?', l.farmer_id);
        if (farmer.kyc_status !== 'verified') return;
        const buyer = buyers[(i + k) % buyers.length];
        const roll = rand();
        if (roll < 0.3) {
          const oid = offer(listingId, buyer, { qty: roundTo(l.qty_q * between(0.4, 0.8), 5), price: roundTo(l.price_per_q * between(0.97, 1.0), 10), age: Math.round(between(12, 40)) });
          const c = comments[k++ % comments.length];
          accept(oid, 'farmer', Math.round(between(8, 11)), 'paid', c);
        } else if (roll < 0.55 && buyer === demoMerchant) {
          offer(listingId, buyer, { qty: l.qty_q, price: roundTo(l.price_per_q * 0.97, 10), age: 1 });
        } else if (roll < 0.62) {
          const oid = offer(listingId, buyer, { qty: l.qty_q, price: roundTo(l.price_per_q * 0.96, 10), age: 3 });
          counter(oid, 'farmer', roundTo(l.price_per_q * 0.99, 10), '', 2);
        }
      });
    }

    seedPrices();
  });
  console.log('Demo data created.');
  return true;
}
