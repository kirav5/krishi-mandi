import { html, raw, L, getLang, setLang, toast } from './ui.js';
import { get, post, patch } from './api.js';
import * as auth from './views/auth.js';
import * as farmer from './views/farmer.js';
import * as merchant from './views/merchant.js';
import * as shared from './views/shared.js';
import * as yieldView from './views/yield.js';

export const state = { user: null, meta: null, summary: null };

// ---------- lookups used by every view ----------
export const crop = (id) => state.meta.crops.find((c) => c.id === id);
export const cropName = (id) => { const c = crop(id); return c ? L(c.hi, c.en) : id; };
export const stateName = (s) => { const x = state.meta.locations.find((l) => l.state === s); return x ? L(x.hi, x.state) : s; };
export function districtName(s, d) {
  const x = state.meta.locations.find((l) => l.state === s)?.districts.find(([en]) => en === d);
  return x ? L(x[1], x[0]) : d;
}
export const placeName = (p) => [p.village, districtName(p.state, p.district), stateName(p.state)].filter(Boolean).join(', ');
export const mspSeason = (c) => L(c.msp.season.hi, c.msp.season.en);
export const gradeName = (id) => { const g = state.meta.grades.find((x) => x.id === id); return g ? L(g.hi, g.en) : id; };

export function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

export async function refreshUser() {
  state.user = (await get('/me')).user;
  // The language picked on this device (toggle or ?lang= link) wins and is saved to the
  // account; the account's language is only used on a device that has not picked one.
  const picked = localStorage.getItem('krishi_lang');
  if (state.user && picked) {
    if (state.user.lang !== picked) patch('/me', { lang: picked }).catch(() => {});
  } else if (state.user && state.user.lang !== getLang()) setLang(state.user.lang);
  return state.user;
}
export async function refreshSummary() {
  state.summary = state.user ? await get('/summary') : null;
  drawChrome();
}

// ---------- routes ----------
// who: 'guest' | 'any' (logged in) | 'farmer' | 'merchant'
const routes = [
  ['', 'home', null],
  ['signup', 'guest', auth.signup],
  ['verify', 'any', auth.verifyIdentity],
  ['sell', 'farmer', farmer.sell],
  ['merchants', 'farmer', farmer.findMerchants],
  ['demand', 'farmer', farmer.demand],
  ['yield', 'any', yieldView.estimator],
  ['market', 'merchant', merchant.market],
  ['basket', 'merchant', merchant.basket],
  ['needs', 'merchant', merchant.needs],
  ['listing', 'any', shared.listing],
  ['user', 'any', shared.person],
  ['offers', 'any', shared.offers],
  ['deals', 'any', shared.deals],
  ['rates', 'any', shared.rates],
  ['profile', 'any', shared.profile],
];

const ICONS = {
  wheat: 'M12 21V9m0 0c0-2.500 1.600-4 4-4 0 2.500-1.600 4-4 4Zm0 4c0-2.500-1.600-4-4-4 0 2.500 1.600 4 4 4Zm0 4c0-2.500 1.600-4 4-4 0 2.500-1.600 4-4 4Z',
  plus: 'M12 5v14M5 12h14',
  home: 'M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  people: 'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 2c-2.7 0-6 1.3-6 4v2h12v-2c0-2.7-3.3-4-6-4Zm8 0c-.4 0-.9 0-1.3.1 1.4 1 2.3 2.3 2.3 3.9v2h5v-2c0-2.7-3.3-4-6-4Z',
  sprout: 'M12 21v-9m0 0c0-4 2.5-6.500 7-6.500 0 4-2.500 6.500-7 6.500Zm0 3c0-3.500-2.200-5.500-6-5.500 0 3.500 2.200 5.500 6 5.500Z',
  deal: 'M7 4h10a2 2 0 0 1 2 2v14l-3-2-2 2-2-2-2 2-2-2-3 2V6a2 2 0 0 1 2-2Zm2 5h6M9 13h6',
  rates: 'M4 19h16M6 16l4-5 3 3 5-7',
  search: 'M10.5 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13Zm5-1.500L20 20',
  list: 'M5 6h14M5 12h14M5 18h9',
};
export const icon = (name) => raw(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`);
const LOGO = raw('<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="10" fill="var(--primary)"/><path d="M16 26V11m0 0c0-3 2-5 5-5 0 3-2 5-5 5Zm0 5c0-3-2-5-5-5 0 3 2 5 5 5Zm0 5c0-3 2-5 5-5 0 3-2 5-5 5Z" stroke="var(--on-primary)" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>');

function navItems() {
  const s = state.summary || {};
  const turn = s.offersMyTurn || 0;
  if (state.user.role === 'farmer') {
    return [
      ['', L('घर', 'Home'), 'home'],
      ['merchants', L('व्यापारी', 'Merchants'), 'people'],
      ['yield', L('उपज अनुमान', 'Yield'), 'sprout'],
      ['offers', L('सौदे', 'Deals'), 'deal', turn],
      ['rates', L('भाव', 'Rates'), 'rates'],
    ];
  }
  return [
    ['', L('घर', 'Home'), 'home'],
    ['market', L('फसलें खोजें', 'Find crops'), 'search'],
    ['basket', L('थोक सूची', 'Buying list'), 'list', merchant.basketCount()],
    ['offers', L('सौदे', 'Deals'), 'deal', turn],
    ['rates', L('भाव', 'Rates'), 'rates'],
  ];
}

const NAV_GROUP = { sell: '', needs: '', demand: 'merchants', deals: 'offers', listing: null, user: null, profile: null, verify: null };

export function drawChrome() {
  const u = state.user;
  document.body.className = u ? 'authed' : 'guest';
  document.title = L('कृषि मंडी', 'Krishi Mandi');
  const lang = getLang();
  document.getElementById('topbar').innerHTML = html`
    <a class="brand" href="#/">${LOGO}<span>${L('कृषि मंडी', 'Krishi Mandi')}</span></a>
    <span class="spacer"></span>
    <div class="lang-toggle" role="group" aria-label="${L('भाषा', 'Language')}">
      <button type="button" data-lang="hi" aria-pressed="${String(lang === 'hi')}">हिंदी</button>
      <button type="button" data-lang="en" aria-pressed="${String(lang === 'en')}">English</button>
    </div>
    ${u ? html`<a class="who" href="#/profile" aria-label="${L('मेरा खाता', 'My account')}: ${u.name}">
      <span class="who-name">${u.name}</span><span class="avatar" aria-hidden="true">${[...u.name][0]}</span></a>` : ''}
  `.toString();

  const nav = document.getElementById('nav');
  nav.hidden = !u;
  if (!u) return;
  const [seg] = location.hash.replace(/^#\/?/, '').split('/');
  const current = seg in NAV_GROUP ? NAV_GROUP[seg] : seg;
  nav.setAttribute('aria-label', L('मुख्य मेनू', 'Main menu'));
  nav.innerHTML = html`
    <a class="brand" href="#/">${LOGO}<span>${L('कृषि मंडी', 'Krishi Mandi')}</span></a>
    ${navItems().map(([path, label, ic, count]) => html`
      <a href="#/${path}" ${current === path ? raw('aria-current="page"') : ''}>
        ${icon(ic)}<span>${label}</span>
        ${count ? html`<span class="badge" aria-label="${count} ${L('नए', 'new')}">${count}</span>` : ''}
      </a>`)}
  `.toString();
}

document.getElementById('topbar').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-lang]');
  if (!b) return;
  setLang(b.dataset.lang);
  if (state.user) patch('/me', { lang: b.dataset.lang }).then((r) => (state.user = r.user)).catch(() => {});
  render();
});

// The skip link must not change the hash, because the hash is the route.
document.querySelector('a.sr-only').addEventListener('click', (e) => {
  e.preventDefault();
  document.getElementById('main').focus();
});

let renderSeq = 0;
export async function render() {
  const seq = ++renderSeq;
  const main = document.getElementById('main');
  const [seg = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  let entry = routes.find(([p]) => p === seg);
  const u = state.user;

  if (!entry) entry = routes[0];
  let [, who, view] = entry;
  if (who === 'home') view = !u ? auth.landing : u.role === 'farmer' ? farmer.home : merchant.home;
  else if (who === 'guest' && u) return go('#/');
  else if (who !== 'guest' && !u) return go('#/');
  else if ((who === 'farmer' || who === 'merchant') && u.role !== who) return go('#/');

  drawChrome();
  if (!main.dataset.keep) main.innerHTML = html`<p class="loading">${L('खुल रहा है…', 'Loading…')}</p>`.toString();
  try {
    const out = await view({ params: rest.map(decodeURIComponent), main });
    if (seq !== renderSeq) return;
    main.innerHTML = out.html.toString();
    out.mount?.(main);
    if (!main.dataset.keep) { window.scrollTo(0, 0); }
    delete main.dataset.keep;
  } catch (err) {
    if (seq !== renderSeq) return;
    console.error(err);
    if (err.status === 401) { state.user = null; return go('#/'); }
    main.innerHTML = html`<div class="empty"><h2>${L('यह पन्ना नहीं खुल पाया', 'This page could not open')}</h2>
      <p>${err.message || ''}</p><a class="btn" href="#/">${L('घर पर जाएँ', 'Go to home')}</a></div>`.toString();
  }
}

/** Re-draw the current screen in place (after an action) without the loading flash or scroll jump. */
export async function refresh() {
  document.getElementById('main').dataset.keep = '1';
  await refreshSummary().catch(() => {});
  await render();
}

export async function logout() {
  await post('/auth/logout');
  state.user = null;
  state.summary = null;
  toast(L('आप लॉग आउट हो गए', 'You are logged out'));
  go('#/');
}

// Sessions are shared across tabs. If another tab logged in as someone else,
// this tab catches up when it is looked at again instead of showing the old account.
async function syncAccount() {
  if (document.visibilityState !== 'visible' || !state.meta) return;
  const before = state.user?.id ?? null;
  try { await refreshUser(); } catch { return; }
  if ((state.user?.id ?? null) === before) return;
  document.getElementById('sheet').close();
  if (state.user) {
    await refreshSummary().catch(() => {});
    toast(L(`अब आप ${state.user.name} के खाते में हैं`, `You are now in ${state.user.name}'s account`));
  }
  go('#/');
}
document.addEventListener('visibilitychange', syncAccount);
window.addEventListener('focus', syncAccount);

async function boot() {
  setLang(getLang());
  try {
    state.meta = await get('/meta');
    await refreshUser();
    if (state.user) await refreshSummary();
  } catch (e) {
    document.getElementById('main').innerHTML = `<div class="empty"><h2>सर्वर से संपर्क नहीं हो पाया</h2><p>${e.message || ''}</p></div>`;
    return;
  }
  window.addEventListener('hashchange', render);
  render();
}
boot();
