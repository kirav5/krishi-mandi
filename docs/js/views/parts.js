// Pieces shared by several screens.
import { html, raw, L, n0, n1, rupee, qtl, perQ, fmtDate, daysFromNow } from '../ui.js';
import { state, crop, cropName, placeName, gradeName, stateName, districtName } from '../app.js';

export const stamp = (extra = '') => html`<span class="stamp ${extra}">${L('सत्यापित', 'Verified')}</span>`;
export const verifiedMark = (p) => (p.verified ? stamp() : html`<span class="unverified">${L('सत्यापन बाकी', 'Not verified')}</span>`);

export const dealsWord = (n) => L(n === 1 ? '1 सौदा' : `${n} सौदे`, n === 1 ? '1 deal' : `${n} deals`);

export function starLine(rating) {
  if (!rating?.count) return html`<span class="muted small">${L('अभी कोई रेटिंग नहीं', 'No ratings yet')}</span>`;
  return html`<span class="star-line" aria-label="${L(`5 में से ${rating.avg} रेटिंग (${dealsWord(rating.count)})`, `Rated ${rating.avg} of 5 (${dealsWord(rating.count)})`)}">★ ${n1(rating.avg)} <span class="muted small">(${rating.count})</span></span>`;
}

export function personLine(p) {
  const label = p.role === 'merchant' && p.firmName ? p.firmName : p.name;
  return html`<p class="slip-who"><a href="#/user/${p.id}">${label}</a>${verifiedMark(p)}
    <span class="muted">${placeName(p)}</span> ${starLine(p.rating)}</p>`;
}

/** How a price compares with the minimum support price. */
export function vsMsp(cropId, price) {
  const c = crop(cropId);
  if (!c?.msp) return '';
  const diff = Math.round(price - c.msp.value);
  if (diff === 0) return html`<p class="vs-msp">${L('MSP के बराबर', 'Same as MSP')}</p>`;
  return diff > 0
    ? html`<p class="vs-msp up">${L(`MSP से ${rupee(diff)} ऊपर`, `${rupee(diff)} above MSP`)}</p>`
    : html`<p class="vs-msp down">${L(`MSP से ${rupee(-diff)} नीचे`, `${rupee(-diff)} below MSP`)}</p>`;
}

export function statusTag(l) {
  if (l.status === 'ready') return html`<span class="tag ready">${L('तैयार है', 'Ready now')}</span>`;
  if (l.status === 'upcoming') {
    const d = daysFromNow(l.availableFrom);
    return html`<span class="tag upcoming">${d > 0 ? L(`${d} दिन में कटाई`, `Harvest in ${d} days`) : L('कटाई का समय', 'Harvest due')}</span>`;
  }
  if (l.status === 'sold') return html`<span class="tag">${L('बिक गई', 'Sold')}</span>`;
  return html`<span class="tag">${L('बंद', 'Closed')}</span>`;
}

function listingFacts(l) {
  return html`<dl class="slip-facts">
    <div><dt>${L('मात्रा', 'Quantity')}</dt><dd class="num">${qtl(l.qtyLeftQ)}${l.qtyLeftQ < l.qtyQ ? html` <span class="muted small">/ ${n1(l.qtyQ)}</span>` : ''}</dd></div>
    <div><dt>${L('गुणवत्ता', 'Quality')}</dt><dd>${gradeName(l.grade)}</dd></div>
    ${l.moisturePct != null ? html`<div><dt>${L('नमी', 'Moisture')}</dt><dd class="num">${n1(l.moisturePct)}%</dd></div>` : ''}
    <div><dt>${l.status === 'upcoming' ? L('कटाई', 'Harvest') : L('उपलब्ध', 'Available')}</dt><dd>${fmtDate(l.availableFrom)}</dd></div>
  </dl>`;
}

/** A farmer's crop on sale, drawn as the yellow copy of a mandi slip. */
export function listingSlip(l, { actions = '', showFarmer = true, wide = true } = {}) {
  const closed = l.status === 'sold' || l.status === 'closed';
  return html`<article class="slip ${wide ? 'wide' : ''} ${closed ? 'done' : ''}" data-listing="${l.id}">
    <div class="slip-body">
      <div class="slip-top">
        <a class="slip-title" href="#/listing/${l.id}">${cropName(l.crop)}${l.variety ? html` <span class="muted" style="font-weight:600">${l.variety}</span>` : ''}</a>
        ${statusTag(l)}
        ${l.organic ? html`<span class="tag">${L('जैविक', 'Organic')}</span>` : ''}
        ${l.needsTransport ? html`<span class="tag">${L('खेत से उठान चाहिए', 'Needs farm pickup')}</span>` : ''}
        <span class="slip-no">${L('पर्ची', 'Slip')} #${l.id}</span>
      </div>
      ${listingFacts(l)}
      ${showFarmer ? personLine(l.farmer) : ''}
    </div>
    <div class="slip-stub">
      <div>
        <p class="rate">${rupee(l.pricePerQ)}<small>${L(' /क्विंटल', ' /qtl')}</small></p>
        ${vsMsp(l.crop, l.pricePerQ)}
      </div>
      ${actions ? html`<div class="slip-actions">${actions}</div>` : ''}
    </div>
  </article>`;
}

/** What a merchant wants to buy: the pink copy. */
export function requirementSlip(r, { actions = '', showMerchant = true } = {}) {
  return html`<article class="slip wide trader ${r.status === 'closed' ? 'done' : ''}">
    <div class="slip-body">
      <div class="slip-top">
        <span class="slip-title">${cropName(r.crop)} ${L('चाहिए', 'wanted')}</span>
        ${r.status === 'closed' ? html`<span class="tag">${L('बंद', 'Closed')}</span>` : ''}
        <span class="slip-no">${L('माँग', 'Demand')} #${r.id}</span>
      </div>
      <dl class="slip-facts">
        <div><dt>${L('मात्रा', 'Quantity')}</dt><dd class="num">${qtl(r.qtyQ)}</dd></div>
        <div><dt>${L('गुणवत्ता', 'Quality')}</dt><dd>${gradeName(r.grade)}</dd></div>
        <div><dt>${L('कब तक', 'Needed by')}</dt><dd>${fmtDate(r.neededBy)}</dd></div>
        <div><dt>${L('माल कहाँ', 'Delivery')}</dt><dd>${r.pickup ? L('खेत से उठाएँगे', 'Picks up from farm') : r.deliveryPlace || L('व्यापारी के गोदाम पर', "At merchant's godown")}</dd></div>
      </dl>
      ${r.note ? html`<p class="small muted" style="margin-top:8px">${r.note}</p>` : ''}
      ${showMerchant ? personLine(r.merchant) : ''}
    </div>
    <div class="slip-stub">
      <div>
        <p class="rate">${rupee(r.pricePerQ)}<small>${L(' /क्विंटल', ' /qtl')}</small></p>
        ${vsMsp(r.crop, r.pricePerQ)}
      </div>
      ${actions ? html`<div class="slip-actions">${actions}</div>` : ''}
    </div>
  </article>`;
}

// ---- form pieces ----

export const cropOptions = (selected, { all = false } = {}) => html`
  ${all ? html`<option value="">${L('सभी फसलें', 'All crops')}</option>` : html`<option value="" disabled ${selected ? '' : raw('selected')}>${L('फसल चुनें', 'Choose a crop')}</option>`}
  ${state.meta.crops.map((c) => html`<option value="${c.id}" ${c.id === selected ? raw('selected') : ''}>${L(c.hi, c.en)}</option>`)}`;

export const stateOptions = (selected, { all = false } = {}) => html`
  ${all ? html`<option value="">${L('सभी राज्य', 'All states')}</option>` : html`<option value="" disabled ${selected ? '' : raw('selected')}>${L('राज्य चुनें', 'Choose a state')}</option>`}
  ${state.meta.locations.map((l) => html`<option value="${l.state}" ${l.state === selected ? raw('selected') : ''}>${L(l.hi, l.state)}</option>`)}`;

export function districtOptions(st, selected, { all = false } = {}) {
  const loc = state.meta.locations.find((l) => l.state === st);
  return html`
    ${all ? html`<option value="">${L('सभी ज़िले', 'All districts')}</option>` : html`<option value="" disabled ${selected ? '' : raw('selected')}>${L('ज़िला चुनें', 'Choose a district')}</option>`}
    ${(loc?.districts || []).map(([en, hi]) => html`<option value="${en}" ${en === selected ? raw('selected') : ''}>${L(hi, en)}</option>`)}`;
}

/** Keep a district <select> in step with its state <select>. */
export function linkStateDistrict(root, { all = false } = {}) {
  const s = root.querySelector('[name=state]');
  const d = root.querySelector('[name=district]');
  if (!s || !d) return;
  s.addEventListener('change', () => {
    d.innerHTML = districtOptions(s.value, '', { all }).toString();
    d.disabled = !s.value;
  });
}

export const gradeOptions = (selected = 'FAQ') => state.meta.grades.map((g) => html`<option value="${g.id}" ${g.id === selected ? raw('selected') : ''}>${L(g.hi, g.en)}</option>`);

/** Shown wherever an action needs a verified account. */
export function verifyNotice(what) {
  return html`<div class="notice grow">
    <div><strong>${L('पहचान सत्यापित नहीं है', 'Your identity is not verified')}</strong>
      <p>${what}</p></div>
    <a class="btn small" href="#/verify">${L('अभी सत्यापित करें', 'Verify now')}</a>
  </div>`;
}

export function sparkline(points, w = 320, h = 72) {
  if (points.length < 2) return '';
  const min = Math.min(...points), max = Math.max(...points);
  const span = max - min || 1;
  const xy = points.map((v, i) => [6 + (i * (w - 12)) / (points.length - 1), 8 + (h - 16) * (1 - (v - min) / span)]);
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [lx, ly] = xy[xy.length - 1];
  return raw(`<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <path d="${d}" fill="none" stroke="#18205c" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="4.5" fill="#f4b400" stroke="#18205c" stroke-width="2"/></svg>`);
}

export { n0, n1, rupee, qtl, perQ, stateName, districtName };
