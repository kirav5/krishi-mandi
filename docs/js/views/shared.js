import { html, raw, L, toast, formData, showFormError, withBusy, openSheet, n0, n1, rupee, qtl, fmtDate } from '../ui.js';
import { get, post, patch, qs } from '../api.js';
import { state, go, refresh, logout, crop, cropName, placeName, gradeName, stateName, mspSeason } from '../app.js';
import { listingSlip, requirementSlip, personLine, verifiedMark, starLine, stamp, verifyNotice, cropOptions, stateOptions, sparkline, vsMsp, dealsWord } from './parts.js';
import { offerSheet, needVerify } from './merchant.js';
import { docList } from './auth.js';

const roleWord = (role) => (role === 'farmer' ? L('किसान', 'Farmer') : L('व्यापारी', 'Merchant'));
const who = (byRole, me) => (byRole === me ? L('आपने', 'You') : byRole === 'farmer' ? L('किसान ने', 'Farmer') : byRole === 'merchant' ? L('व्यापारी ने', 'Merchant') : '');

function phoneLine(p) {
  return p.phoneHidden
    ? html`<p><span class="num">${p.phone}</span> <span class="small muted">${L('पूरा नंबर सत्यापन के बाद दिखेगा', 'Full number shows after you verify')}</span></p>`
    : html`<p><a class="num" href="tel:+91${p.phone}">${p.phone}</a></p>`;
}

// ---------- one crop ----------

export async function listing({ params }) {
  const u = state.user;
  const { listing: l } = await get(`/listings/${Number(params[0])}`);
  const c = crop(l.crop);
  const mine = l.farmer.id === u.id;
  const open = ['ready', 'upcoming'].includes(l.status);
  const [prices, offers] = await Promise.all([
    get(`/prices?crop=${l.crop}&state=${encodeURIComponent(l.farmer.state)}`).catch(() => null),
    mine ? get('/offers').then((r) => r.offers.filter((o) => o.listingId === l.id)) : [],
  ]);
  const local = prices?.mandis?.[0];

  const actions = !open ? '' : u.role === 'merchant'
    ? l.myOpenOfferId
      ? html`<a class="btn small" href="#/offers">${L('आपका भाव देखें', 'See your offer')}</a>`
      : html`<button class="btn" data-offer>${L('भाव भेजें', 'Send offer')}</button>`
    : '';

  const page = html`
  <div class="stack" style="max-width:820px">
    <p><a href="${u.role === 'merchant' ? '#/market' : '#/'}">${u.role === 'merchant' ? L('सभी फसलों पर वापस', 'Back to all crops') : L('मेरी फसलों पर वापस', 'Back to my crops')}</a></p>
    <h1 class="sr-only">${L(`${cropName(l.crop)} की पर्ची #${l.id}`, `${cropName(l.crop)} slip #${l.id}`)}</h1>
    ${listingSlip(l, { actions, showFarmer: false })}

    <div class="grid two">
      <section class="panel">
        <h2>${L('भाव की तुलना', 'How the price compares')}</h2>
        <dl class="kv">
          <dt>${L('किसान का माँगा भाव', 'Farmer’s asking price')}</dt><dd class="num">${rupee(l.pricePerQ)}</dd>
          ${c.msp ? html`<dt>MSP (${mspSeason(c)})</dt><dd class="num">${rupee(c.msp.value)}</dd>` : html`<dt>MSP</dt><dd>${L('घोषित नहीं होता', 'Not announced')}</dd>`}
          ${local ? html`<dt>${L(`${local.mandi} मंडी का आम भाव`, `Usual rate at ${local.mandi} mandi`)}</dt><dd class="num">${rupee(local.modal)}</dd>` : ''}
          <dt>${L('पूरी मात्रा की कीमत', 'Value of full quantity')}</dt><dd class="num">${rupee(l.qtyLeftQ * l.pricePerQ)}</dd>
        </dl>
        ${local ? html`<p class="small muted" style="margin-top:10px">${L('मंडी भाव डेमो आँकड़े हैं।', 'Mandi rates are demo figures.')} <a href="#/rates">${L('सभी भाव देखें', 'See all rates')}</a></p>` : ''}
      </section>
      <section class="panel">
        <h2>${mine ? L('यह आपकी फसल है', 'This is your crop') : L('किसान', 'Farmer')}</h2>
        <div class="row"><a href="#/user/${l.farmer.id}"><strong>${l.farmer.name}</strong></a>${verifiedMark(l.farmer)}</div>
        <p class="muted">${placeName(l.farmer)}</p>
        <p>${starLine(l.farmer.rating)} <span class="muted small">${dealsWord(l.farmer.deals)}</span></p>
        ${mine ? '' : phoneLine(l.farmer)}
        ${l.areaAcres ? html`<p class="small muted">${L(`${n1(l.areaAcres)} एकड़ में उगाई`, `Grown on ${n1(l.areaAcres)} acres`)}${l.source === 'estimate' ? L('। मात्रा उपज अनुमान से है।', '. Quantity is from a yield estimate.') : ''}</p>` : ''}
        ${l.note ? html`<p style="margin-top:8px">“${l.note}”</p>` : ''}
      </section>
    </div>

    ${u.role === 'merchant' && !u.verified && open ? verifyNotice(L('भाव भेजने और किसान का नंबर देखने के लिए सत्यापन ज़रूरी है।', 'Verify to send an offer and see the farmer’s number.')) : ''}

    ${mine ? html`<section>
      <h2 style="margin-bottom:12px">${L('इस फसल पर आए भाव', 'Offers on this crop')}</h2>
      ${offers.length ? html`<div class="slips">${offers.map((o) => offerSlip(o, u))}</div>`
        : html`<div class="empty"><p>${L('अभी कोई भाव नहीं आया। व्यापारी आपकी पर्ची खोज में देख सकते हैं।', 'No offers yet. Merchants can see your slip in search.')}</p>
            <a class="btn quiet" href="#/demand">${L('व्यापारियों की माँग देखें', 'See what merchants want')}</a></div>`}
    </section>` : ''}
  </div>`;

  return {
    html: page,
    mount(root) {
      root.querySelector('[data-offer]')?.addEventListener('click', () => offerSheet(l));
      bindOfferActions(root, offers);
    },
  };
}

// ---------- a person's public profile ----------

export async function person({ params }) {
  const u = state.user;
  const { person: p, listings = [], requirements = [], reviews } = await get(`/users/${Number(params[0])}`);
  const page = html`
  <div class="stack-lg" style="max-width:820px">
    <section class="panel id-card">
      <div class="row"><h1>${p.role === 'merchant' && p.firmName ? p.firmName : p.name}</h1>${p.verified ? stamp('big') : verifiedMark(p)}</div>
      <p class="muted">${roleWord(p.role)}${p.firmName ? `, ${p.name}` : ''}, ${placeName(p)}</p>
      <dl class="kv">
        <dt>${L('रेटिंग', 'Rating')}</dt><dd>${starLine(p.rating)}</dd>
        <dt>${L('सौदे', 'Deals')}</dt><dd class="num">${p.deals}</dd>
        ${p.role === 'farmer' && p.landAcres ? html`<dt>${L('ज़मीन', 'Land')}</dt><dd class="num">${n1(p.landAcres)} ${L('एकड़', 'acres')}</dd>` : ''}
        ${p.role === 'merchant' ? html`<dt>${L('खरीदते हैं', 'Buys')}</dt><dd>${p.buys.map(cropName).join(', ') || L('बताया नहीं', 'Not stated')}</dd>` : ''}
        ${p.capacityQ ? html`<dt>${L('महीने की खरीद', 'Monthly buying')}</dt><dd class="num">${qtl(p.capacityQ)}</dd>` : ''}
        <dt>${L('सदस्य', 'Member since')}</dt><dd>${fmtDate(p.memberSince, true)}</dd>
        ${p.id !== u.id ? html`<dt>${L('फ़ोन', 'Phone')}</dt><dd>${phoneLine(p)}</dd>` : ''}
      </dl>
      ${p.about ? html`<p>${p.about}</p>` : ''}
      ${p.verified ? '' : html`<div class="notice"><p>${L('इस खाते की पहचान अभी जाँची नहीं गई है। सौदा करने से पहले सावधानी रखें।', 'This account’s identity has not been checked yet. Take care before you deal.')}</p></div>`}
    </section>

    ${p.role === 'farmer' ? html`<section><h2 style="margin-bottom:12px">${L('बिक्री में फसलें', 'Crops on sale')}</h2>
      ${listings.length ? html`<div class="slips">${listings.map((l) => listingSlip(l, { showFarmer: false, actions: html`<a class="btn small quiet" href="#/listing/${l.id}">${L('पर्ची खोलें', 'Open slip')}</a>` }))}</div>`
        : html`<div class="empty"><p>${L('अभी कोई फसल बिक्री में नहीं है।', 'No crop on sale right now.')}</p></div>`}</section>`
    : html`<section><h2 style="margin-bottom:12px">${L('खरीद की माँग', 'Buying demand')}</h2>
      ${requirements.length ? html`<div class="slips">${requirements.map((r) => requirementSlip(r, { showMerchant: false,
          actions: u.role === 'farmer' ? html`<a class="btn small quiet" href="#/demand">${L('अपनी फसल भेजें', 'Send my crop')}</a>` : '' }))}</div>`
        : html`<div class="empty"><p>${L('अभी कोई माँग खुली नहीं है।', 'No open demand right now.')}</p></div>`}</section>`}

    <section><h2 style="margin-bottom:12px">${L('पिछले सौदों की राय', 'What past deals say')}</h2>
      ${reviews.length ? html`<ul class="stack">${reviews.map((r) => html`<li class="panel">
          <p><span class="star-line">${'★'.repeat(r.stars)}</span> <strong>${r.fromName}</strong> <span class="muted small">${cropName(r.crop)}, ${fmtDate(r.at, true)}</span></p>
          ${r.comment ? html`<p>${r.comment}</p>` : ''}</li>`)}</ul>`
        : html`<div class="empty"><p>${L('अभी किसी ने राय नहीं दी है।', 'Nobody has left a review yet.')}</p></div>`}</section>
  </div>`;
  return { html: page };
}

// ---------- offers (haggling) ----------

function dealTabs(current, s) {
  return html`<nav class="tabs" aria-label="${L('सौदे', 'Deals')}">
    <a href="#/offers" aria-current="${current === 'offers'}">${L('भाव-ताव', 'Offers')}${s.offersMyTurn ? html`<span class="badge">${s.offersMyTurn}</span>` : ''}</a>
    <a href="#/deals" aria-current="${current === 'deals'}">${L('पक्के सौदे', 'Agreed deals')}${s.dealsOpen ? html`<span class="tag">${s.dealsOpen}</span>` : ''}</a>
  </nav>`;
}

const EVENT = {
  offer: ['भाव दिया', 'offered'], counter: ['नया भाव दिया', 'countered'], accept: ['स्वीकार किया', 'accepted'],
  reject: ['मना किया', 'declined'], withdraw: ['भाव वापस लिया', 'took the offer back'], expire: ['फसल बिक जाने से भाव बंद हुआ', 'Closed because the crop was sold or taken off sale'],
};

function offerSlip(o, u) {
  const closedWord = { accepted: L('सौदा पक्का', 'Deal agreed'), rejected: L('मना हुआ', 'Declined'), withdrawn: L('वापस लिया', 'Taken back'), expired: L('बंद', 'Closed') }[o.status];
  const diff = o.pricePerQ - o.askPricePerQ;
  return html`<article class="slip wide ${o.lastBy === 'merchant' ? 'trader' : ''} ${o.status !== 'open' ? 'done' : ''}">
    <div class="slip-body">
      <div class="slip-top">
        <a class="slip-title" href="#/listing/${o.listingId}">${cropName(o.crop)} ${o.variety}</a>
        ${o.status === 'open'
          ? o.myTurn ? html`<span class="tag turn">${L('आपका जवाब बाकी', 'Your reply needed')}</span>` : html`<span class="tag wait">${L('जवाब का इंतज़ार', 'Waiting for reply')}</span>`
          : html`<span class="tag">${closedWord}</span>`}
        <span class="slip-no">${L('भाव', 'Offer')} #${o.id}</span>
      </div>
      ${personLine(o.other)}
      <ol class="haggle">${o.events.map((e) => html`<li class="${e.byRole === u.role ? '' : 'them'}">
        <span>${e.kind === 'expire' ? L(...EVENT.expire) : html`${who(e.byRole, u.role)} ${L(...EVENT[e.kind])}`}</span>
        ${['offer', 'counter'].includes(e.kind) ? html`<strong class="num">${rupee(e.pricePerQ)}${L('/क्विंटल', '/qtl')}, ${qtl(e.qtyQ)}</strong>` : ''}
        <span class="small muted">${fmtDate(e.at)}</span>
        ${e.note ? html`<span class="note">“${e.note}”</span>` : ''}</li>`)}</ol>
    </div>
    <div class="slip-stub">
      <div>
        <p class="rate">${rupee(o.pricePerQ)}<small>${L(' /क्विंटल', ' /qtl')}</small></p>
        <p class="num">${qtl(o.qtyQ)}, ${L('कुल', 'total')} ${rupee(o.qtyQ * o.pricePerQ)}</p>
        <p class="vs-msp ${diff < 0 ? 'down' : diff > 0 ? 'up' : ''}">${diff === 0 ? L('माँगे भाव के बराबर', 'Same as asking price') : diff > 0 ? L(`माँगे भाव से ${rupee(diff)} ऊपर`, `${rupee(diff)} above asking`) : L(`माँगे भाव से ${rupee(-diff)} कम`, `${rupee(-diff)} below asking`)}</p>
      </div>
      ${o.status === 'open' ? html`<div class="slip-actions">
        ${o.myTurn ? html`
          <button class="btn small" data-act="accept" data-id="${o.id}">${L('स्वीकार करें', 'Accept')}</button>
          <button class="btn small quiet" data-act="counter" data-id="${o.id}">${L('नया भाव दें', 'Counter')}</button>
          <button class="btn small danger" data-act="reject" data-id="${o.id}">${L('मना करें', 'Decline')}</button>`
        : html`<button class="btn small quiet" data-act="withdraw" data-id="${o.id}">${L('भाव वापस लें', 'Take back offer')}</button>`}
      </div>` : o.status === 'accepted' ? html`<a class="btn small quiet" href="#/deals">${L('सौदा देखें', 'See deal')}</a>` : ''}
    </div>
  </article>`;
}

function bindOfferActions(root, offers) {
  root.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const o = offers.find((x) => x.id === Number(b.dataset.id));
    const act = b.dataset.act;
    if (needVerify('#/offers')) return;
    const send = (body, okText, then) => post(`/offers/${o.id}/action`, body).then((r) => { toast(okText); then ? then(r) : refresh(); });

    if (act === 'withdraw') return withBusy(b, () => send({ action: 'withdraw' }, L('भाव वापस ले लिया', 'Offer taken back')).catch((e) => toast(e.message, 'bad')));

    if (act === 'accept') {
      return openSheet(L('यह भाव स्वीकार करें?', 'Accept this offer?'), html`
        <div class="stack">
          <dl class="kv">
            <dt>${L('फसल', 'Crop')}</dt><dd>${cropName(o.crop)} ${o.variety}</dd>
            <dt>${L('मात्रा', 'Quantity')}</dt><dd class="num">${qtl(o.qtyQ)}</dd>
            <dt>${L('भाव', 'Price')}</dt><dd class="num">${rupee(o.pricePerQ)}${L('/क्विंटल', '/qtl')}</dd>
            <dt>${L('कुल रकम', 'Total')}</dt><dd class="num">${rupee(o.qtyQ * o.pricePerQ)}</dd>
            <dt>${o.other.role === 'merchant' ? L('व्यापारी', 'Merchant') : L('किसान', 'Farmer')}</dt><dd>${o.other.firmName || o.other.name}</dd>
          </dl>
          <p class="muted">${L('स्वीकार करते ही सौदा पक्का हो जाएगा और यह मात्रा आपकी पर्ची से घट जाएगी।', 'Accepting makes this an agreed deal and takes this quantity off the slip.')}</p>
          <button class="btn block" data-yes>${L('सौदा पक्का करें', 'Agree the deal')}</button>
        </div>`, (body, close) => {
        body.querySelector('[data-yes]').addEventListener('click', (e) => withBusy(e.currentTarget, () =>
          send({ action: 'accept' }, L('सौदा पक्का हो गया', 'Deal agreed'), () => { close(); go('#/deals'); }).catch((err) => { close(); toast(err.message, 'bad'); refresh(); })));
      });
    }

    const counter = act === 'counter';
    openSheet(counter ? L('नया भाव दें', 'Send a counter offer') : L('भाव मना करें', 'Decline the offer'), html`
      <form class="form" novalidate>
        ${counter ? html`<div class="pair">
          <div class="field"><label for="c-qty">${L('मात्रा', 'Quantity')}</label>
            <div class="with-unit"><input class="input num" id="c-qty" name="qtyQ" inputmode="decimal" value="${Math.min(o.qtyQ, o.listingQtyLeftQ)}"><span class="unit">${L('क्विंटल', 'qtl')}</span></div></div>
          <div class="field"><label for="c-price">${L('आपका भाव', 'Your price')}</label>
            <div class="with-unit"><input class="input num" id="c-price" name="pricePerQ" inputmode="decimal" value="${u_isFarmer() ? Math.max(o.pricePerQ, o.askPricePerQ) : o.pricePerQ}"><span class="unit">${L('₹/क्विंटल', '₹/qtl')}</span></div>
            <p class="hint">${L(`सामने वाले का भाव ${rupee(o.pricePerQ)}, माँगा भाव ${rupee(o.askPricePerQ)}`, `Their offer ${rupee(o.pricePerQ)}, asking price ${rupee(o.askPricePerQ)}`)}</p></div>
        </div>` : html`<p class="muted">${L('मना करने पर यह भाव-ताव बंद हो जाएगा। सामने वाला चाहे तो नया भाव भेज सकता है।', 'Declining closes this negotiation. The other side can still send a fresh offer.')}</p>`}
        <div class="field"><label for="c-note">${L('संदेश (वैकल्पिक)', 'Message (optional)')}</label><textarea class="input" id="c-note" name="note" maxlength="300"></textarea></div>
        <button class="btn block ${counter ? '' : 'danger'}">${counter ? L('नया भाव भेजें', 'Send counter offer') : L('भाव मना करें', 'Decline offer')}</button>
      </form>`, (body, close) => {
      const form = body.querySelector('form');
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        withBusy(form.querySelector('button.btn'), () =>
          send({ action: act, ...formData(form) }, counter ? L('नया भाव भेज दिया', 'Counter offer sent') : L('भाव मना कर दिया', 'Offer declined'), () => { close(); refresh(); })
            .catch((err) => showFormError(form, err, { pricePerQ: L('भाव रुपये प्रति क्विंटल में लिखें', 'Enter the price in rupees per quintal'), qtyQ: L('मात्रा क्विंटल में लिखें', 'Enter the quantity in quintal') })));
      });
    });
  }));
}
const u_isFarmer = () => state.user.role === 'farmer';

export async function offers() {
  const u = state.user;
  const [{ offers: list }, s] = await Promise.all([get('/offers'), get('/summary')]);
  const open = list.filter((o) => o.status === 'open');
  const closed = list.filter((o) => o.status !== 'open');
  const page = html`
    <div class="page-head"><div><h1>${L('सौदे', 'Deals')}</h1>
      <p>${u.role === 'farmer'
        ? L('व्यापारियों के भाव यहाँ आते हैं। स्वीकार करें, नया भाव दें या मना करें।', 'Offers from merchants land here. Accept, counter or decline.')
        : L('आपके भेजे भाव और किसानों के जवाब यहाँ हैं।', 'Your offers and the farmers’ replies are here.')}</p></div></div>
    ${dealTabs('offers', s)}
    ${u.verified ? '' : html`<div style="margin-bottom:14px">${verifyNotice(L('भाव का जवाब देने के लिए सत्यापन ज़रूरी है।', 'Verify to reply to offers.'))}</div>`}
    ${open.length ? html`<div class="slips">${open.map((o) => offerSlip(o, u))}</div>`
      : html`<div class="empty"><h3>${L('कोई भाव-ताव खुला नहीं है', 'No open offers')}</h3>
          <p>${u.role === 'farmer' ? L('फसल दर्ज करें या व्यापारियों की माँग पर अपनी फसल भेजें।', 'List a crop, or send your crop against a merchant’s demand.') : L('फसलें खोजें और किसानों को भाव भेजें।', 'Find crops and send offers to farmers.')}</p>
          <a class="btn" href="${u.role === 'farmer' ? '#/demand' : '#/market'}">${u.role === 'farmer' ? L('व्यापारियों की माँग देखें', 'See what merchants want') : L('फसलें खोजें', 'Find crops')}</a></div>`}
    ${closed.length ? html`<h2 style="margin:28px 0 12px">${L('पुराने भाव-ताव', 'Past offers')}</h2><div class="slips">${closed.map((o) => offerSlip(o, u))}</div>` : ''}`;
  return { html: page, mount(root) { bindOfferActions(root, list); } };
}

// ---------- agreed deals ----------

function dealSlip(d, u) {
  const farmer = u.role === 'farmer';
  const stepClass = (n) => { const at = { agreed: 1, picked_up: 2, paid: 3 }[d.status]; return n <= at ? 'done' : n === at + 1 ? 'now' : ''; };
  let action = '';
  if (d.status === 'agreed') action = html`<button class="btn small" data-step="picked_up" data-id="${d.id}">${farmer ? L('माल उठ गया', 'Crop picked up') : L('माल उठा लिया', 'I picked up the crop')}</button>`;
  else if (d.status === 'picked_up') action = farmer
    ? html`<button class="btn small" data-step="paid" data-id="${d.id}">${L('भुगतान मिल गया', 'Payment received')}</button>`
    : html`<p class="small muted">${L('भुगतान करें। किसान पुष्टि करेगा तभी सौदा पूरा दिखेगा।', 'Pay the farmer. The deal completes when the farmer confirms.')}</p>`;
  else if (!d.myRating) action = html`<button class="btn small" data-rate="${d.id}">${L('रेटिंग दें', 'Rate this deal')}</button>`;
  else action = html`<p class="star-line">${L('आपकी रेटिंग', 'Your rating')} ${'★'.repeat(d.myRating.stars)}</p>`;

  return html`<article class="slip wide ${d.status === 'paid' ? 'done' : 'trader'}">
    <div class="slip-body">
      <div class="slip-top"><span class="slip-title">${cropName(d.crop)} ${d.variety}</span>
        <span class="slip-no">${L('सौदा', 'Deal')} #${d.id}, ${fmtDate(d.createdAt, true)}</span></div>
      ${personLine(d.other)}
      <p>${L('फ़ोन', 'Phone')}: ${d.other.phoneHidden ? html`<span class="num">${d.other.phone}</span>` : html`<a class="num" href="tel:+91${d.other.phone}">${d.other.phone}</a>`}</p>
      <ol class="steps">
        <li class="${stepClass(1)}">${L('सौदा पक्का', 'Deal agreed')}</li>
        <li class="${stepClass(2)}">${L('माल उठा', 'Crop picked up')}${d.pickedUpAt ? html`<br><span class="small">${fmtDate(d.pickedUpAt)}</span>` : ''}</li>
        <li class="${stepClass(3)}">${L('भुगतान मिला', 'Payment received')}${d.paidAt ? html`<br><span class="small">${fmtDate(d.paidAt)}</span>` : ''}</li>
      </ol>
    </div>
    <div class="slip-stub">
      <div><p class="rate">${rupee(d.total)}</p>
        <p class="num">${qtl(d.qtyQ)} × ${rupee(d.pricePerQ)}</p></div>
      <div class="slip-actions">${action}</div>
    </div>
  </article>`;
}

export async function deals() {
  const u = state.user;
  const [{ deals: list }, s] = await Promise.all([get('/deals'), get('/summary')]);
  const page = html`
    <div class="page-head"><div><h1>${L('सौदे', 'Deals')}</h1>
      <p>${L('पक्के सौदे यहाँ हैं। माल उठने और भुगतान मिलने पर यहीं दर्ज करें, ताकि दोनों तरफ़ हिसाब साफ़ रहे।', 'Agreed deals are here. Record pickup and payment so both sides have the same account.')}</p></div></div>
    ${dealTabs('deals', s)}
    ${list.length ? html`<div class="slips">${list.map((d) => dealSlip(d, u))}</div>`
      : html`<div class="empty"><h3>${L('अभी कोई सौदा पक्का नहीं हुआ', 'No deal agreed yet')}</h3>
          <p>${L('जब कोई भाव स्वीकार होगा, सौदा यहाँ दिखेगा।', 'A deal shows here once an offer is accepted.')}</p>
          <a class="btn" href="#/offers">${L('भाव-ताव देखें', 'See offers')}</a></div>`}`;
  return {
    html: page,
    mount(root) {
      root.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => withBusy(b, async () => {
        try {
          await post(`/deals/${b.dataset.id}/step`, { step: b.dataset.step });
          toast(b.dataset.step === 'paid' ? L('भुगतान दर्ज हो गया', 'Payment recorded') : L('उठान दर्ज हो गया', 'Pickup recorded'));
          refresh();
        } catch (err) { toast(err.message, 'bad'); }
      })));
      root.querySelectorAll('[data-rate]').forEach((b) => b.addEventListener('click', () => {
        const d = list.find((x) => x.id === Number(b.dataset.rate));
        openSheet(L(`${d.other.firmName || d.other.name} को रेटिंग दें`, `Rate ${d.other.firmName || d.other.name}`), html`
          <form class="form" novalidate>
            <fieldset class="field"><legend>${L('यह सौदा कैसा रहा?', 'How did this deal go?')}</legend>
              <div class="stars">${[1, 2, 3, 4, 5].map((n) => html`<label><input type="radio" name="stars" value="${n}" aria-label="${L(`${n} तारे`, `${n} stars`)}">★</label>`)}</div></fieldset>
            <div class="field"><label for="rt">${L('कुछ कहना चाहें (वैकल्पिक)', 'Anything to add (optional)')}</label>
              <textarea class="input" id="rt" name="comment" maxlength="200" placeholder="${farmerHint(u)}"></textarea></div>
            <button class="btn block">${L('रेटिंग भेजें', 'Send rating')}</button>
          </form>`, (body, close) => {
          const form = body.querySelector('form');
          const paint = () => { const v = Number(form.elements.stars.value || 0); body.querySelectorAll('.stars label').forEach((l, i) => l.classList.toggle('on', i < v)); };
          form.addEventListener('change', paint);
          form.addEventListener('submit', (e) => {
            e.preventDefault();
            const fdata = formData(form);
            if (!fdata.stars) return showFormError(form, { field: 'stars', message: L('1 से 5 में से तारे चुनें', 'Choose 1 to 5 stars') });
            withBusy(form.querySelector('button.btn'), async () => {
              try { await post(`/deals/${d.id}/rate`, fdata); close(); toast(L('रेटिंग भेज दी गई', 'Rating sent')); refresh(); } catch (err) { showFormError(form, err); }
            });
          });
        });
      }));
    },
  };
}
const farmerHint = (u) => (u.role === 'farmer' ? L('जैसे: तौल सही, भुगतान समय पर', 'e.g. fair weighing, paid on time') : L('जैसे: माल बताई गुणवत्ता का था', 'e.g. crop matched the stated quality'));

// ---------- mandi rates ----------

const rateState = { crop: '', state: '' };

export async function rates() {
  const u = state.user;
  if (!rateState.crop) rateState.crop = (u.role === 'merchant' && u.buys[0]) || state.meta.crops[0].id;
  const c = crop(rateState.crop);
  const p = await get(`/prices${qs(rateState)}`);
  const latest = p.trend[p.trend.length - 1]?.modal;
  const first = p.trend[0]?.modal;

  const page = html`
    <div class="page-head"><div><h1>${L('मंडी भाव', 'Mandi rates')}</h1>
      <p>${L('अपनी फसल का भाव तय करने से पहले देखें कि मंडियों में क्या चल रहा है और MSP कितना है।', 'Before you set a price, see what mandis are paying and what the MSP is.')}</p></div></div>
    <div class="notice plain" style="margin-bottom:16px"><p><strong>${L('डेमो आँकड़े।', 'Demo figures.')}</strong> ${L('ये मंडी भाव नमूने हैं, असली नहीं। MSP के आँकड़े सरकारी घोषणा से लिए गए हैं।', 'These mandi rates are samples, not real. MSP figures are from the government announcement.')}</p></div>
    <form class="filters panel" id="rate-f">
      <div class="field"><label for="rt-crop">${L('फसल', 'Crop')}</label><select class="input" id="rt-crop" name="crop">${cropOptions(rateState.crop)}</select></div>
      <div class="field"><label for="rt-state">${L('राज्य', 'State')}</label><select class="input" id="rt-state" name="state">${stateOptions(rateState.state, { all: true })}</select></div>
    </form>
    <div class="grid two" style="margin:16px 0">
      <section class="panel">
        <h2>${cropName(c.id)}: ${L('पिछले 14 दिन', 'last 14 days')}</h2>
        <p><span class="rate">${rupee(latest)}</span> <span class="muted">${L('औसत आम भाव /क्विंटल', 'average usual rate /qtl')}</span></p>
        <p class="${latest >= first ? 'up' : 'down'}" style="font-weight:600">${latest >= first ? L(`14 दिन में ${rupee(latest - first)} बढ़ा`, `Up ${rupee(latest - first)} in 14 days`) : L(`14 दिन में ${rupee(first - latest)} गिरा`, `Down ${rupee(first - latest)} in 14 days`)}</p>
        ${sparkline(p.trend.map((t) => t.modal))}
        <div class="range-ends"><span>${fmtDate(p.trend[0]?.day)}</span><span>${fmtDate(p.day)}</span></div>
      </section>
      <section class="panel">
        <h2>${L('न्यूनतम समर्थन मूल्य', 'Minimum support price')}</h2>
        ${c.msp ? html`<p><span class="rate">${rupee(c.msp.value)}</span> <span class="muted">${L('/क्विंटल', '/qtl')}, ${mspSeason(c)}</span></p>
          <p class="vs-msp ${latest >= c.msp.value ? 'up' : 'down'}">${latest >= c.msp.value
            ? L(`मंडियों का औसत भाव MSP से ${rupee(latest - c.msp.value)} ऊपर है`, `Mandi average is ${rupee(latest - c.msp.value)} above MSP`)
            : L(`मंडियों का औसत भाव MSP से ${rupee(c.msp.value - latest)} नीचे है`, `Mandi average is ${rupee(c.msp.value - latest)} below MSP`)}</p>
          <p class="small muted" style="margin-top:8px">${L('स्रोत', 'Source')}: <a href="${c.msp.url}" target="_blank" rel="noopener">${c.msp.source}</a></p>`
          : html`<p class="muted">${c.mspNote ? L(c.mspNote.hi, c.mspNote.en) : L('इस फसल का MSP घोषित नहीं होता।', 'No MSP is announced for this crop.')}</p>`}
      </section>
    </div>
    ${p.mandis.length ? html`<div class="table-wrap"><table>
      <caption class="sr-only">${L('मंडी के अनुसार भाव', 'Rates by mandi')}</caption>
      <thead><tr><th>${L('मंडी', 'Mandi')}</th><th class="n">${L('न्यूनतम', 'Lowest')}</th><th class="n">${L('अधिकतम', 'Highest')}</th><th class="n">${L('आम भाव', 'Usual rate')}</th><th class="n">${L('कल से', 'Since yesterday')}</th></tr></thead>
      <tbody>${p.mandis.map((m) => { const ch = m.prev ? m.modal - m.prev : 0; return html`<tr>
        <td><strong>${m.mandi}</strong><br><span class="small muted">${stateName(m.state)}</span></td>
        <td class="n">${rupee(m.min)}</td><td class="n">${rupee(m.max)}</td><td class="n"><strong>${rupee(m.modal)}</strong></td>
        <td class="n ${ch > 0 ? 'up' : ch < 0 ? 'down' : ''}">${ch > 0 ? `+${n0(ch)}` : ch < 0 ? `−${n0(-ch)}` : L('वही', 'same')}</td></tr>`; })}</tbody>
    </table></div>` : html`<div class="empty"><p>${L('इस राज्य की किसी मंडी का भाव उपलब्ध नहीं है।', 'No mandi rate is available for this state.')}</p></div>`}`;
  return {
    html: page,
    mount(root) {
      const form = root.querySelector('#rate-f');
      form.addEventListener('change', () => { Object.assign(rateState, formData(form)); refresh(); });
    },
  };
}

// ---------- my account ----------

export async function profile() {
  const u = state.user;
  const page = html`
  <div class="stack-lg" style="max-width:640px">
    <div class="page-head"><h1>${L('मेरा खाता', 'My account')}</h1></div>
    <section class="panel id-card">
      <div class="row"><h2>${u.name}</h2>${u.verified ? stamp('big') : verifiedMark(u)}</div>
      <dl class="kv">
        <dt>${L('खाता', 'Account')}</dt><dd>${roleWord(u.role)}${u.isDemo ? L(' (डेमो)', ' (demo)') : ''}</dd>
        ${u.firmName ? html`<dt>${L('फर्म', 'Firm')}</dt><dd>${u.firmName}</dd>` : ''}
        <dt>${L('मोबाइल', 'Mobile')}</dt><dd class="num">${u.phone}</dd>
        <dt>${L('पता', 'Place')}</dt><dd>${placeName(u)}</dd>
        ${u.role === 'farmer' && u.landAcres ? html`<dt>${L('ज़मीन', 'Land')}</dt><dd class="num">${n1(u.landAcres)} ${L('एकड़', 'acres')}</dd>` : ''}
        ${u.role === 'merchant' ? html`<dt>${L('खरीदते हैं', 'Buys')}</dt><dd>${u.buys.map(cropName).join(', ') || L('बताया नहीं', 'Not stated')}</dd>` : ''}
        <dt>${L('रेटिंग', 'Rating')}</dt><dd>${starLine(u.rating)}</dd>
      </dl>
      <p><a href="#/user/${u.id}">${L('देखें कि दूसरों को आपका प्रोफ़ाइल कैसा दिखता है', 'See how others see your profile')}</a></p>
    </section>

    <section class="panel">
      <h2>${L('पहचान सत्यापन', 'Identity check')}</h2>
      ${u.verified ? html`<p class="muted" style="margin-bottom:12px">${L(`${fmtDate(u.kycAt, true)} को सत्यापित (डेमो)`, `Verified on ${fmtDate(u.kycAt, true)} (demo)`)}</p>${u.kyc ? docList(u.kyc.documents) : ''}`
        : html`<p style="margin-bottom:12px">${L('आपकी पहचान अभी सत्यापित नहीं है।', 'Your identity is not verified yet.')}</p><a class="btn" href="#/verify">${L('अभी सत्यापित करें', 'Verify now')}</a>`}
    </section>

    <form class="panel form" id="about-form">
      <h2>${L('अपने बारे में', 'About you')}</h2>
      <div class="field"><label for="about">${u.role === 'farmer' ? L('व्यापारी आपके बारे में क्या जानें?', 'What should merchants know about you?') : L('किसान आपके बारे में क्या जानें?', 'What should farmers know about you?')}</label>
        <textarea class="input" id="about" name="about" maxlength="300">${u.about}</textarea></div>
      <button class="btn">${L('सहेजें', 'Save')}</button>
    </form>

    <button class="btn quiet" id="logout">${L('लॉग आउट करें', 'Log out')}</button>
  </div>`;
  return {
    html: page,
    mount(root) {
      root.querySelector('#logout').addEventListener('click', logout);
      const form = root.querySelector('#about-form');
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        withBusy(form.querySelector('button'), async () => {
          try { state.user = (await patch('/me', formData(form))).user; toast(L('सहेज लिया गया', 'Saved')); } catch (err) { toast(err.message, 'bad'); }
        });
      });
    },
  };
}

export { raw, gradeName };
