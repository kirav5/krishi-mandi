import { html, raw, L, toast, formData, showFormError, withBusy, openSheet, n0, rupee, qtl, todayIso, fmtDate } from '../ui.js';
import { get, post, patch, qs } from '../api.js';
import { state, go, refresh, crop, cropName, mspSeason, icon } from '../app.js';
import { listingSlip, requirementSlip, personLine, verifyNotice, cropOptions, stateOptions, districtOptions, gradeOptions, starLine, verifiedMark, dealsWord } from './parts.js';
import { placeName } from '../app.js';

// ---------- home: my crops ----------

export async function home() {
  const u = state.user;
  const [{ listings }, s] = await Promise.all([get('/my/listings'), get('/summary')]);
  const active = listings.filter((l) => ['ready', 'upcoming'].includes(l.status));
  const past = listings.filter((l) => !['ready', 'upcoming'].includes(l.status));

  const actions = (l) => html`
    ${l.openOffers ? html`<a class="btn small" href="#/offers">${L(`${l.openOffers} भाव देखें`, `See ${l.openOffers} offers`)}</a>` : ''}
    ${l.status === 'upcoming' ? html`<button class="btn small quiet" data-ready="${l.id}">${L('कटाई हो गई', 'Harvest done')}</button>` : ''}
    <button class="btn small quiet" data-edit="${l.id}">${L('भाव या मात्रा बदलें', 'Change price or quantity')}</button>`;

  const page = html`
  <div class="stack-lg">
    <div class="page-head">
      <div><h1>${L(`नमस्ते, ${u.name}`, `Hello, ${u.name}`)}</h1>
        <p>${placeName(u)}</p></div>
    </div>

    ${u.verified ? '' : verifyNotice(L('सत्यापन के बिना आप फसल बिक्री में नहीं डाल सकते।', 'You cannot put a crop on sale until you verify.'))}

    <nav class="tiles" aria-label="${L('मुख्य काम', 'Main actions')}">
      <a class="tile main" href="#/sell"><span class="tile-ic">${icon('wheat')}</span><span>${L('फसल बेचें', 'Sell a crop')}<small>${L('नई फसल दर्ज करें', 'List a new crop')}</small></span></a>
      <a class="tile" href="#/offers"><span class="tile-ic">${icon('deal')}${s.offersMyTurn ? html`<span class="badge">${s.offersMyTurn}</span>` : ''}</span><span>${s.offersMyTurn ? L(s.offersMyTurn === 1 ? '1 नया भाव' : `${s.offersMyTurn} नए भाव`, s.offersMyTurn === 1 ? '1 new offer' : `${s.offersMyTurn} new offers`) : L('भाव और सौदे', 'Offers and deals')}<small>${s.offersMyTurn ? L('जवाब दें', 'Reply now') : L('अभी कोई नया भाव नहीं', 'Nothing new yet')}</small></span></a>
      <a class="tile" href="#/yield"><span class="tile-ic">${icon('sprout')}</span><span>${L('उपज अनुमान', 'Yield estimate')}<small>${L('बीज और खाद से', 'From seed and fertilizer')}</small></span></a>
      <a class="tile" href="#/merchants"><span class="tile-ic">${icon('people')}</span><span>${L('व्यापारी खोजें', 'Find merchants')}<small>${L('और उनकी माँग देखें', 'And see what they want')}</small></span></a>
    </nav>

    <div class="strip">
      <a href="#/offers"><p class="figure ${s.offersMyTurn ? 'alert' : ''}">${n0(s.offersMyTurn)}</p><p class="what">${L('भाव आपके जवाब के इंतज़ार में', 'offers waiting for your reply')}</p></a>
      <div><p class="figure">${n0(s.qtyOnSaleQ)}</p><p class="what">${L(`क्विंटल बिक्री में, ${s.listingsActive} फसल${s.listingsActive === 1 ? '' : 'ें'}`, `quintal on sale across ${s.listingsActive} crop${s.listingsActive === 1 ? '' : 's'}`)}</p></div>
      <a href="#/deals"><p class="figure">${rupee(s.paymentDue)}</p><p class="what">${L(`भुगतान आना बाकी, ${dealsWord(s.dealsOpen)}`, `payment still due on ${dealsWord(s.dealsOpen)}`)}</p></a>
    </div>

    <section>
      <h2 style="margin-bottom:12px">${L('बिक्री में मेरी फसलें', 'My crops on sale')}</h2>
      ${active.length
        ? html`<div class="slips">${active.map((l) => listingSlip(l, { showFarmer: false, actions: actions(l) }))}</div>`
        : html`<div class="empty"><h3>${L('अभी कोई फसल बिक्री में नहीं है', 'No crop on sale yet')}</h3>
            <p>${L('फसल दर्ज करें ताकि व्यापारी उसे खोज सकें और भाव भेज सकें।', 'List a crop so merchants can find it and send offers.')}</p>
            <a class="btn" href="#/sell">${L('नई फसल दर्ज करें', 'List a new crop')}</a></div>`}
    </section>

    ${past.length ? html`<section>
      <h2 style="margin-bottom:12px">${L('पुरानी फसलें', 'Past crops')}</h2>
      <div class="slips">${past.map((l) => listingSlip(l, { showFarmer: false }))}</div>
    </section>` : ''}
  </div>`;

  return {
    html: page,
    mount(root) {
      root.querySelectorAll('[data-ready]').forEach((b) => b.addEventListener('click', () => withBusy(b, async () => {
        try {
          await patch(`/listings/${b.dataset.ready}`, { action: 'ready' });
          toast(L('फसल अब "तैयार" दिख रही है', 'Crop now shows as ready'));
          refresh();
        } catch (err) { toast(err.message, 'bad'); }
      })));
      root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => editListing(listings.find((l) => l.id === Number(b.dataset.edit)))));
    },
  };
}

function editListing(l) {
  openSheet(L(`${cropName(l.crop)}: भाव या मात्रा बदलें`, `${cropName(l.crop)}: change price or quantity`), html`
    <form class="form" novalidate>
      <div class="pair">
        <div class="field"><label for="e-price">${L('माँगा भाव', 'Asking price')}</label>
          <div class="with-unit"><input class="input num" id="e-price" name="pricePerQ" inputmode="decimal" value="${l.pricePerQ}"><span class="unit">${L('₹/क्विंटल', '₹/qtl')}</span></div></div>
        <div class="field"><label for="e-qty">${L('बची मात्रा', 'Quantity left')}</label>
          <div class="with-unit"><input class="input num" id="e-qty" name="qtyLeftQ" inputmode="decimal" value="${l.qtyLeftQ}"><span class="unit">${L('क्विंटल', 'qtl')}</span></div></div>
      </div>
      <button class="btn block">${L('बदलाव सहेजें', 'Save changes')}</button>
      <button type="button" class="btn danger block" data-close>${L('यह फसल बिक्री से हटाएँ', 'Take this crop off sale')}</button>
      <p class="small muted">${L('हटाने पर इस फसल के सभी खुले भाव बंद हो जाएँगे।', 'Taking it off sale closes every open offer on it.')}</p>
    </form>`, (body, close) => {
    const form = body.querySelector('form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      withBusy(form.querySelector('button.btn'), async () => {
        try {
          await patch(`/listings/${l.id}`, formData(form));
          close();
          toast(L('बदलाव सहेज लिए गए', 'Changes saved'));
          refresh();
        } catch (err) {
          showFormError(form, err, { pricePerQ: L('भाव रुपये में लिखें', 'Enter the price in rupees'), qtyLeftQ: L('मात्रा क्विंटल में लिखें', 'Enter the quantity in quintal') });
        }
      });
    });
    form.querySelector('[data-close]').addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
      try {
        await patch(`/listings/${l.id}`, { action: 'close' });
        close();
        toast(L('फसल बिक्री से हटा दी गई', 'Crop taken off sale'));
        refresh();
      } catch (err) { showFormError(form, err); }
    }));
  });
}

// ---------- list a crop ----------

export async function sell() {
  const u = state.user;
  if (!u.verified) sessionStorage.setItem('krishi_after_verify', '#/sell');
  // The yield estimator can hand over a crop, area and expected quantity.
  const pre = JSON.parse(sessionStorage.getItem('krishi_prefill') || '{}');
  const c = pre.crop ? crop(pre.crop) : null;
  const upcoming = pre.status === 'upcoming';

  const page = html`
  <div style="max-width:640px" class="stack">
    <div class="page-head"><div>
      <h1>${L('फसल दर्ज करें', 'List your crop')}</h1>
      <p>${L('जो जानकारी आप यहाँ भरेंगे वही व्यापारी को पर्ची पर दिखेगी।', 'What you enter here is what merchants see on your slip.')}</p>
    </div></div>
    ${u.verified ? '' : verifyNotice(L('आप फ़ॉर्म भर सकते हैं, पर बिक्री में डालने से पहले सत्यापन ज़रूरी है।', 'You can fill the form, but you must verify before the crop goes on sale.'))}
    ${pre.fromEstimate ? html`<div class="notice good"><div><strong>${L('उपज अनुमान से भरा गया', 'Filled from your yield estimate')}</strong>
      <p>${L('मात्रा अनुमान है। कटाई के बाद असली मात्रा से बदल दें।', 'The quantity is an estimate. Update it with the real figure after harvest.')}</p></div></div>` : ''}

    <form class="form panel" novalidate>
      <div class="pair wrap">
        <div class="field"><label for="crop">${L('फसल', 'Crop')}</label><select class="input" id="crop" name="crop" required>${cropOptions(pre.crop)}</select></div>
        <div class="field"><label for="variety">${L('किस्म', 'Variety')}</label><input class="input" id="variety" name="variety" value="${pre.variety || ''}" placeholder="${L('जैसे HD-2967', 'e.g. HD-2967')}"></div>
      </div>

      <fieldset class="field">
        <legend>${L('फसल अभी कहाँ है?', 'Where is the crop now?')}</legend>
        <div class="pills">
          <label class="pill"><input type="radio" name="status" value="ready" ${upcoming ? '' : raw('checked')}><span>${L('कट चुकी है, तैयार है', 'Harvested and ready')}</span></label>
          <label class="pill"><input type="radio" name="status" value="upcoming" ${upcoming ? raw('checked') : ''}><span>${L('खेत में खड़ी है', 'Still in the field')}</span></label>
        </div>
      </fieldset>
      <div class="field" id="when" ${upcoming ? '' : raw('hidden')}><label for="availableFrom">${L('कटाई की अनुमानित तारीख', 'Expected harvest date')}</label>
        <input class="input" type="date" id="availableFrom" name="availableFrom" min="${todayIso()}" value="${pre.availableFrom || ''}"></div>

      <div class="pair wrap">
        <div class="field"><label for="qtyQ">${L('कितनी बेचनी है', 'Quantity to sell')}</label>
          <div class="with-unit"><input class="input num" id="qtyQ" name="qtyQ" inputmode="decimal" value="${pre.qtyQ || ''}" required><span class="unit">${L('क्विंटल', 'qtl')}</span></div>
          <p class="hint">${L('1 क्विंटल = 100 किलो', '1 quintal = 100 kg')}</p></div>
        <div class="field"><label for="pricePerQ">${L('माँगा भाव', 'Asking price')}</label>
          <div class="with-unit"><input class="input num" id="pricePerQ" name="pricePerQ" inputmode="decimal" value="${pre.pricePerQ || ''}" required><span class="unit">${L('₹/क्विंटल', '₹/qtl')}</span></div>
          <p class="hint" id="msp-hint">${c?.msp ? mspHint(c) : ''}</p></div>
      </div>

      <div class="pair wrap">
        <div class="field"><label for="grade">${L('गुणवत्ता', 'Quality')}</label><select class="input" id="grade" name="grade">${gradeOptions(pre.grade || 'FAQ')}</select></div>
        <div class="field"><label for="moisturePct">${L('नमी (पता हो तो)', 'Moisture (if known)')}</label>
          <div class="with-unit"><input class="input num" id="moisturePct" name="moisturePct" inputmode="decimal" value="${pre.moisturePct || ''}"><span class="unit">%</span></div></div>
      </div>
      <div class="field"><label for="areaAcres">${L('कितने रकबे की फसल (वैकल्पिक)', 'Area under this crop (optional)')}</label>
        <div class="with-unit"><input class="input num" id="areaAcres" name="areaAcres" inputmode="decimal" value="${pre.areaAcres || ''}"><span class="unit">${L('एकड़', 'acres')}</span></div></div>

      <div>
        <label class="check"><input type="checkbox" name="organic"><span>${L('जैविक तरीके से उगाई है', 'Grown organically')}</span></label>
        <label class="check"><input type="checkbox" name="needsTransport"><span>${L('व्यापारी खेत से माल उठाए, मेरे पास गाड़ी नहीं है', 'Merchant should pick up from my farm, I have no transport')}</span></label>
      </div>
      <div class="field"><label for="note">${L('व्यापारी के लिए कोई बात (वैकल्पिक)', 'Note for merchants (optional)')}</label>
        <textarea class="input" id="note" name="note" maxlength="300">${pre.note || ''}</textarea></div>
      <input type="hidden" name="source" value="${pre.fromEstimate ? 'estimate' : 'manual'}">
      <button class="btn block">${L('फसल बिक्री में डालें', 'Put crop on sale')}</button>
    </form>
  </div>`;

  function mspHint(cr) {
    return L(`इस फसल का MSP ${rupee(cr.msp.value)}/क्विंटल है (${mspSeason(cr)})`, `MSP for this crop is ${rupee(cr.msp.value)}/qtl (${mspSeason(cr)})`);
  }

  return {
    html: page,
    mount(root) {
      const form = root.querySelector('form');
      form.addEventListener('change', (e) => {
        if (e.target.name === 'status') root.querySelector('#when').hidden = form.elements.status.value !== 'upcoming';
        if (e.target.name === 'crop') {
          const cr = crop(e.target.value);
          root.querySelector('#msp-hint').textContent = cr?.msp ? mspHint(cr) : L('इस फसल का MSP घोषित नहीं होता', 'No MSP is announced for this crop');
        }
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const f = formData(form);
        if (f.status !== 'upcoming') f.availableFrom = todayIso();
        withBusy(form.querySelector('button.btn'), async () => {
          try {
            const { listing } = await post('/listings', f);
            sessionStorage.removeItem('krishi_prefill');
            toast(L('फसल बिक्री में डाल दी गई', 'Crop is now on sale'));
            go(`#/listing/${listing.id}`);
          } catch (err) {
            if (err.error === 'KYC_REQUIRED') {
              sessionStorage.setItem('krishi_prefill', JSON.stringify({ ...pre, ...f }));
              sessionStorage.setItem('krishi_after_verify', '#/sell');
              toast(err.message, 'bad');
              return go('#/verify');
            }
            showFormError(form, err, {
              crop: L('फसल चुनें', 'Choose a crop'),
              qtyQ: L('मात्रा क्विंटल में लिखें, जैसे 40', 'Enter the quantity in quintal, for example 40'),
              pricePerQ: L('भाव रुपये प्रति क्विंटल में लिखें', 'Enter the price in rupees per quintal'),
              availableFrom: L('कटाई की तारीख आज के बाद की चुनें', 'Pick a harvest date after today'),
              moisturePct: L('नमी 0 से 60 के बीच लिखें', 'Moisture must be between 0 and 60'),
              areaAcres: L('रकबा एकड़ में लिखें', 'Enter the area in acres'),
            });
          }
        });
      });
    },
  };
}

// ---------- find merchants / their demand ----------

function marketTabs(current) {
  return html`<nav class="tabs" aria-label="${L('व्यापारी', 'Merchants')}">
    <a href="#/merchants" aria-current="${current === 'merchants'}">${L('व्यापारी खोजें', 'Find merchants')}</a>
    <a href="#/demand" aria-current="${current === 'demand'}">${L('खरीद की माँग', 'Buying demand')}</a>
  </nav>`;
}

const filterState = { crop: '', state: '', district: '', verified: false, minPrice: '', sort: 'new' };
const clearFilters = () => Object.assign(filterState, { crop: '', state: '', district: '', verified: false, minPrice: '', sort: 'new' });

function filterBar(forDemand = false) {
  return html`<form class="filters panel" id="filters">
    <div class="field"><label for="f-crop">${L('फसल', 'Crop')}</label><select class="input" id="f-crop" name="crop">${cropOptions(filterState.crop, { all: true })}</select></div>
    <div class="field"><label for="f-state">${L('राज्य', 'State')}</label><select class="input" id="f-state" name="state">${stateOptions(filterState.state, { all: true })}</select></div>
    <div class="field"><label for="f-district">${L('ज़िला', 'District')}</label><select class="input" id="f-district" name="district" ${filterState.state ? '' : raw('disabled')}>${districtOptions(filterState.state, filterState.district, { all: true })}</select></div>
    ${forDemand ? html`
    <div class="field"><label for="f-minprice">${L('कम से कम भाव', 'Minimum price')}</label>
      <div class="with-unit"><input class="input num" id="f-minprice" name="minPrice" inputmode="numeric" value="${filterState.minPrice}"><span class="unit">${L('₹/क्विंटल', '₹/qtl')}</span></div></div>
    <div class="field"><label for="f-sort">${L('क्रम', 'Sort by')}</label><select class="input" id="f-sort" name="sort">
      ${[['new', L('नई पहले', 'Newest first')], ['price', L('ऊँचा भाव पहले', 'Highest price first')], ['qty', L('ज़्यादा मात्रा पहले', 'Largest quantity first')]]
        .map(([v, t]) => html`<option value="${v}" ${filterState.sort === v ? raw('selected') : ''}>${t}</option>`)}</select></div>` : ''}
    <label class="check"><input type="checkbox" name="verified" ${filterState.verified ? raw('checked') : ''}><span>${L('सिर्फ़ सत्यापित', 'Verified only')}</span></label>
  </form>`;
}
function bindFilters(root) {
  const form = root.querySelector('#filters');
  form.addEventListener('change', (e) => {
    const next = formData(form);
    if (e.target.name === 'state') next.district = '';
    Object.assign(filterState, next);
    refresh();
  });
  form.addEventListener('submit', (e) => e.preventDefault());
}

export async function findMerchants() {
  const { merchants } = await get(`/merchants${qs({ crop: filterState.crop, state: filterState.state, district: filterState.district, verified: filterState.verified })}`);
  const page = html`
    <div class="page-head"><div><h1>${L('व्यापारी', 'Merchants')}</h1>
      <p>${L('देखें कौन आपकी फसल खरीदता है। मोहर वाले व्यापारी की पहचान जाँची जा चुकी है।', 'See who buys your crop. A stamp means the merchant’s identity has been checked.')}</p></div></div>
    ${marketTabs('merchants')}
    ${filterBar()}
    <div class="result-line"><p><strong class="num">${merchants.length}</strong> ${L('व्यापारी मिले', 'merchants found')}</p></div>
    ${merchants.length ? html`<div class="slips cols">${merchants.map((m) => html`
      <article class="slip trader">
        <div class="slip-body">
          <div class="slip-top"><a class="slip-title" href="#/user/${m.id}">${m.firmName || m.name}</a>${verifiedMark(m)}</div>
          <p class="muted">${m.name}, ${placeName(m)}</p>
          <dl class="slip-facts">
            <div><dt>${L('खरीदते हैं', 'Buys')}</dt><dd>${m.buys.map(cropName).join(', ') || L('बताया नहीं', 'Not stated')}</dd></div>
            ${m.capacityQ ? html`<div><dt>${L('महीने की खरीद', 'Monthly buying')}</dt><dd class="num">${qtl(m.capacityQ)}</dd></div>` : ''}
            <div><dt>${L('सौदे', 'Deals')}</dt><dd class="num">${m.deals}</dd></div>
          </dl>
        </div>
        <div class="slip-stub">${starLine(m.rating)}<a class="btn small quiet" href="#/user/${m.id}">${L('प्रोफ़ाइल देखें', 'View profile')}</a></div>
      </article>`)}</div>`
      : html`<div class="empty"><h3>${L('इस खोज में कोई व्यापारी नहीं मिला', 'No merchant matches this search')}</h3>
          <p>${L('राज्य या फसल बदलकर देखें।', 'Try another state or crop.')}</p>
          <button class="btn quiet" data-clear>${L('खोज साफ़ करें', 'Clear search')}</button></div>`}`;
  return { html: page, mount(root) { bindFilters(root); bindClear(root); } };
}

function bindClear(root) {
  root.querySelector('[data-clear]')?.addEventListener('click', () => { clearFilters(); refresh(); });
}

export async function demand() {
  const [{ requirements }, { listings }] = await Promise.all([get(`/requirements${qs(filterState)}`), get('/my/listings')]);
  const mine = listings.filter((l) => ['ready', 'upcoming'].includes(l.status));
  const shown = requirements;

  const page = html`
    <div class="page-head"><div><h1>${L('व्यापारी', 'Merchants')}</h1>
      <p>${L('व्यापारियों ने जो खरीदना है वह यहाँ है। अपनी फसल मिलती हो तो सीधे भेजें।', 'This is what merchants want to buy. If your crop matches, send it to them directly.')}</p></div></div>
    ${marketTabs('demand')}
    ${filterBar(true)}
    <div class="result-line"><p><strong class="num">${shown.length}</strong> ${L('माँग खुली हैं', 'open demands')}</p></div>
    ${shown.length ? html`<div class="slips">${shown.map((r) => {
      const match = mine.filter((l) => l.crop === r.crop);
      return requirementSlip(r, { actions: match.length
        ? html`<button class="btn small" data-send="${r.id}">${L('अपनी फसल भेजें', 'Send my crop')}</button>`
        : html`<a class="btn small quiet" href="#/sell">${L(`पहले ${cropName(r.crop)} दर्ज करें`, `List ${cropName(r.crop)} first`)}</a>` });
    })}</div>`
      : html`<div class="empty"><h3>${L('इस खोज में कोई माँग नहीं है', 'No demand matches this search')}</h3>
          <p>${L('फसल या राज्य बदलकर देखें।', 'Try another crop or state.')}</p>
          <button class="btn quiet" data-clear>${L('खोज साफ़ करें', 'Clear search')}</button></div>`}`;

  return {
    html: page,
    mount(root) {
      bindFilters(root);
      bindClear(root);
      root.querySelectorAll('[data-send]').forEach((b) => b.addEventListener('click', () => {
        const r = requirements.find((x) => x.id === Number(b.dataset.send));
        sendToDemand(r, mine.filter((l) => l.crop === r.crop));
      }));
    },
  };
}

function sendToDemand(r, myListings) {
  if (!state.user.verified) {
    sessionStorage.setItem('krishi_after_verify', '#/demand');
    toast(L('पहले पहचान सत्यापित करें', 'Verify your identity first'), 'bad');
    return go('#/verify');
  }
  const first = myListings[0];
  openSheet(L(`${r.merchant.firmName || r.merchant.name} को फसल भेजें`, `Send crop to ${r.merchant.firmName || r.merchant.name}`), html`
    <form class="form" novalidate>
      <p class="muted">${L(`व्यापारी को ${qtl(r.qtyQ)} ${cropName(r.crop)} चाहिए, ${rupee(r.pricePerQ)}/क्विंटल पर।`, `The merchant wants ${qtl(r.qtyQ)} of ${cropName(r.crop)} at ${rupee(r.pricePerQ)}/qtl.`)}</p>
      <div class="field"><label for="s-listing">${L('कौन-सी फसल', 'Which crop')}</label>
        <select class="input" id="s-listing" name="listingId">${myListings.map((l) => html`<option value="${l.id}">${cropName(l.crop)} ${l.variety}, ${qtl(l.qtyLeftQ)}</option>`)}</select></div>
      <div class="pair">
        <div class="field"><label for="s-qty">${L('मात्रा', 'Quantity')}</label>
          <div class="with-unit"><input class="input num" id="s-qty" name="qtyQ" inputmode="decimal" value="${Math.min(first.qtyLeftQ, r.qtyQ)}"><span class="unit">${L('क्विंटल', 'qtl')}</span></div></div>
        <div class="field"><label for="s-price">${L('आपका भाव', 'Your price')}</label>
          <div class="with-unit"><input class="input num" id="s-price" name="pricePerQ" inputmode="decimal" value="${Math.max(first.pricePerQ, r.pricePerQ)}"><span class="unit">${L('₹/क्विंटल', '₹/qtl')}</span></div></div>
      </div>
      <div class="field"><label for="s-note">${L('संदेश (वैकल्पिक)', 'Message (optional)')}</label><textarea class="input" id="s-note" name="note" maxlength="300"></textarea></div>
      <button class="btn block">${L('व्यापारी को भेजें', 'Send to merchant')}</button>
    </form>`, (body, close) => {
    const form = body.querySelector('form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      withBusy(form.querySelector('button.btn'), async () => {
        try {
          await post('/offers', { ...formData(form), requirementId: r.id });
          close();
          toast(L('व्यापारी को भेज दिया गया', 'Sent to the merchant'));
          go('#/offers');
        } catch (err) {
          showFormError(form, err, { pricePerQ: L('भाव रुपये में लिखें', 'Enter the price in rupees') });
        }
      });
    });
  });
}

export { fmtDate, personLine };
