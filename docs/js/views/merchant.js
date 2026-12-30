import { html, raw, L, toast, formData, showFormError, withBusy, openSheet, n0, n1, rupee, qtl, todayIso } from '../ui.js';
import { get, post, patch, qs } from '../api.js';
import { state, go, refresh, drawChrome, cropName, placeName, icon } from '../app.js';
import { listingSlip, requirementSlip, verifyNotice, cropOptions, stateOptions, districtOptions, gradeOptions, vsMsp, verifiedMark, dealsWord } from './parts.js';

// ---------- buying list (kept on this device) ----------

const basketKey = () => `krishi_basket_${state.user?.id}`;
export const readBasket = () => { try { return JSON.parse(localStorage.getItem(basketKey()) || '[]'); } catch { return []; } };
const writeBasket = (items) => { localStorage.setItem(basketKey(), JSON.stringify(items)); drawChrome(); };
export const basketCount = () => (state.user?.role === 'merchant' ? readBasket().length : 0);
const inBasket = (id) => readBasket().some((i) => i.listingId === id);
function addToBasket(l, qty = l.qtyLeftQ) {
  const items = readBasket().filter((i) => i.listingId !== l.id);
  items.push({ listingId: l.id, qtyQ: qty, pricePerQ: l.pricePerQ });
  writeBasket(items);
}
const removeFromBasket = (id) => writeBasket(readBasket().filter((i) => i.listingId !== id));

export function needVerify(backTo) {
  if (state.user.verified) return false;
  sessionStorage.setItem('krishi_after_verify', backTo);
  toast(L('पहले पहचान सत्यापित करें', 'Verify your identity first'), 'bad');
  go('#/verify');
  return true;
}

/** Offer form for one crop. */
export function offerSheet(l, onDone) {
  if (needVerify(`#/listing/${l.id}`)) return;
  openSheet(L(`${cropName(l.crop)} पर भाव भेजें`, `Send an offer for ${cropName(l.crop)}`), html`
    <form class="form" novalidate>
      <p class="muted">${L(`${l.farmer.name} ने ${rupee(l.pricePerQ)}/क्विंटल माँगा है। ${qtl(l.qtyLeftQ)} उपलब्ध है।`, `${l.farmer.name} is asking ${rupee(l.pricePerQ)}/qtl. ${qtl(l.qtyLeftQ)} available.`)}</p>
      <div class="pair">
        <div class="field"><label for="o-qty">${L('मात्रा', 'Quantity')}</label>
          <div class="with-unit"><input class="input num" id="o-qty" name="qtyQ" inputmode="decimal" value="${l.qtyLeftQ}"><span class="unit">${L('क्विंटल', 'qtl')}</span></div></div>
        <div class="field"><label for="o-price">${L('आपका भाव', 'Your price')}</label>
          <div class="with-unit"><input class="input num" id="o-price" name="pricePerQ" inputmode="decimal" value="${l.pricePerQ}"><span class="unit">${L('₹/क्विंटल', '₹/qtl')}</span></div></div>
      </div>
      <p id="o-total" class="num" aria-live="polite"></p>
      <div class="field"><label for="o-note">${L('किसान के लिए संदेश (वैकल्पिक)', 'Message for the farmer (optional)')}</label>
        <textarea class="input" id="o-note" name="note" maxlength="300" placeholder="${L('जैसे: उठान 3 दिन में, भुगतान उसी दिन', 'e.g. pickup in 3 days, payment the same day')}"></textarea></div>
      <button class="btn block">${L('भाव भेजें', 'Send offer')}</button>
    </form>`, (body, close) => {
    const form = body.querySelector('form');
    const total = () => {
      const f = formData(form);
      const t = Number(f.qtyQ) * Number(f.pricePerQ);
      body.querySelector('#o-total').textContent = t > 0 ? L(`कुल ${rupee(t)}`, `Total ${rupee(t)}`) : '';
    };
    form.addEventListener('input', total);
    total();
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      withBusy(form.querySelector('button.btn'), async () => {
        try {
          await post('/offers', { listingId: l.id, ...formData(form) });
          close();
          toast(L('भाव भेज दिया गया', 'Offer sent'));
          onDone ? onDone() : go('#/offers');
        } catch (err) {
          showFormError(form, err, { pricePerQ: L('भाव रुपये प्रति क्विंटल में लिखें', 'Enter the price in rupees per quintal'), qtyQ: L('मात्रा क्विंटल में लिखें', 'Enter the quantity in quintal') });
        }
      });
    });
  });
}

const slipActions = (l) => l.myOpenOfferId
  ? html`<a class="btn small" href="#/offers">${L('आपका भाव देखें', 'See your offer')}</a>`
  : html`
  <button class="btn small" data-offer="${l.id}">${L('भाव भेजें', 'Send offer')}</button>
  <button class="btn small quiet" data-basket="${l.id}" aria-pressed="${String(inBasket(l.id))}">${inBasket(l.id) ? L('सूची से हटाएँ', 'Remove from list') : L('थोक सूची में जोड़ें', 'Add to buying list')}</button>`;

function bindSlipActions(root, listings) {
  root.querySelectorAll('[data-offer]').forEach((b) => b.addEventListener('click', () => offerSheet(listings.find((l) => l.id === Number(b.dataset.offer)))));
  root.querySelectorAll('[data-basket]').forEach((b) => b.addEventListener('click', () => {
    const l = listings.find((x) => x.id === Number(b.dataset.basket));
    if (inBasket(l.id)) { removeFromBasket(l.id); toast(L('सूची से हटा दिया', 'Removed from list')); }
    else { addToBasket(l); toast(L('थोक सूची में जोड़ दिया', 'Added to buying list')); }
    b.setAttribute('aria-pressed', inBasket(l.id));
    b.textContent = inBasket(l.id) ? L('सूची से हटाएँ', 'Remove from list') : L('थोक सूची में जोड़ें', 'Add to buying list');
  }));
}

// ---------- home ----------

export async function home() {
  const u = state.user;
  const [s, all, { requirements }] = await Promise.all([get('/summary'), get('/listings?sort=new'), get('/requirements?mine=1')]);
  const matching = all.listings.filter((l) => !u.buys.length || u.buys.includes(l.crop)).slice(0, 4);
  const open = requirements.filter((r) => r.status === 'open');

  const page = html`
  <div class="stack-lg">
    <div class="page-head">
      <div><h1>${L(`नमस्ते, ${u.name}`, `Hello, ${u.name}`)}</h1><p>${u.firmName ? `${u.firmName}, ` : ''}${placeName(u)}</p></div>
    </div>
    ${u.verified ? '' : verifyNotice(L('सत्यापन के बिना आप किसानों को भाव नहीं भेज सकते।', 'You cannot send offers to farmers until you verify.'))}
    <nav class="tiles" aria-label="${L('मुख्य काम', 'Main actions')}">
      <a class="tile main" href="#/market"><span class="tile-ic">${icon('search')}</span><span>${L('फसलें खोजें', 'Find crops')}<small>${L('किसानों की पर्चियाँ', 'Slips from farmers')}</small></span></a>
      <a class="tile" href="#/basket"><span class="tile-ic">${icon('list')}${basketCount() ? html`<span class="badge">${basketCount()}</span>` : ''}</span><span>${L('थोक सूची', 'Buying list')}<small>${basketCount() ? L(`${basketCount()} पर्चियाँ जुड़ी हैं`, `${basketCount()} slips added`) : L('कई किसानों को एक साथ भाव', 'One offer round, many farmers')}</small></span></a>
      <a class="tile" href="#/needs"><span class="tile-ic">${icon('plus')}</span><span>${L('माँग डालें', 'Post demand')}<small>${L('किसान खुद भेजेंगे', 'Farmers come to you')}</small></span></a>
      <a class="tile" href="#/offers"><span class="tile-ic">${icon('deal')}${s.offersMyTurn ? html`<span class="badge">${s.offersMyTurn}</span>` : ''}</span><span>${L('भाव और सौदे', 'Offers and deals')}<small>${s.offersMyTurn ? L(`${s.offersMyTurn} का जवाब बाकी`, `${s.offersMyTurn} need your reply`) : L('जवाब और भुगतान', 'Replies and payments')}</small></span></a>
    </nav>

    <div class="strip">
      <a href="#/offers"><p class="figure ${s.offersMyTurn ? 'alert' : ''}">${n0(s.offersMyTurn)}</p><p class="what">${L('भाव आपके जवाब के इंतज़ार में', 'offers waiting for your reply')}</p></a>
      <a href="#/offers"><p class="figure">${n0(s.offersWaiting)}</p><p class="what">${L('भाव पर किसान का जवाब बाकी', 'offers waiting on farmers')}</p></a>
      <a href="#/deals"><p class="figure">${rupee(s.paymentDue)}</p><p class="what">${L(`भुगतान करना बाकी, ${dealsWord(s.dealsOpen)}`, `still to pay on ${dealsWord(s.dealsOpen)}`)}</p></a>
      <div><p class="figure">${n0(s.qtyBoughtQ)}</p><p class="what">${L('क्विंटल अब तक खरीदा', 'quintal bought so far')}</p></div>
    </div>

    <section>
      <div class="result-line" style="margin-top:0"><h2>${L('आपकी फसलों में नई पर्चियाँ', 'New slips in crops you buy')}</h2>
        <a href="#/market">${L('सभी देखें', 'See all')}</a></div>
      ${matching.length ? html`<div class="slips">${matching.map((l) => listingSlip(l, { actions: slipActions(l) }))}</div>`
        : html`<div class="empty"><h3>${L('अभी कोई फसल बिक्री में नहीं', 'Nothing on sale right now')}</h3><p>${L('अपनी माँग डालें, किसान खुद भेजेंगे।', 'Post your demand and farmers will come to you.')}</p></div>`}
    </section>

    <section>
      <div class="result-line" style="margin-top:0"><h2>${L('मेरी खरीद की माँग', 'My buying demand')}</h2>
        <a class="btn small quiet" href="#/needs">${L('नई माँग डालें', 'Post new demand')}</a></div>
      ${open.length ? html`<div class="slips">${open.map((r) => requirementSlip(r, { showMerchant: false }))}</div>`
        : html`<div class="empty"><h3>${L('कोई माँग खुली नहीं है', 'No open demand')}</h3>
            <p>${L('बताएँ कि क्या, कितना और किस भाव पर चाहिए। मेल खाती फसल वाले किसान सीधे भेजेंगे।', 'Say what you need, how much and at what price. Farmers with a matching crop will send it to you.')}</p>
            <a class="btn" href="#/needs">${L('नई माँग डालें', 'Post new demand')}</a></div>`}
    </section>
  </div>`;
  return { html: page, mount(root) { bindSlipActions(root, all.listings); } };
}

// ---------- search crops ----------

const f = { crop: '', state: '', district: '', status: '', minQty: '', maxPrice: '', verified: true, organic: false, sort: 'new', need: '' };

export async function market() {
  const { need, ...query } = f;
  const { listings, totalQtyQ } = await get(`/listings${qs(query)}`);
  const farmers = new Set(listings.map((l) => l.farmer.id)).size;

  const page = html`
    <div class="page-head"><div><h1>${L('फसलें खोजें', 'Find crops')}</h1>
      <p>${L('किसानों की दर्ज फसलें। मोहर वाले किसान की पहचान और ज़मीन का रिकॉर्ड जाँचा जा चुका है।', 'Crops listed by farmers. A stamp means the farmer’s identity and land record have been checked.')}</p></div></div>

    <form class="filters panel" id="filters">
      <div class="field"><label for="m-crop">${L('फसल', 'Crop')}</label><select class="input" id="m-crop" name="crop">${cropOptions(f.crop, { all: true })}</select></div>
      <div class="field"><label for="m-state">${L('राज्य', 'State')}</label><select class="input" id="m-state" name="state">${stateOptions(f.state, { all: true })}</select></div>
      <div class="field"><label for="m-district">${L('ज़िला', 'District')}</label><select class="input" id="m-district" name="district" ${f.state ? '' : raw('disabled')}>${districtOptions(f.state, f.district, { all: true })}</select></div>
      <div class="field"><label for="m-status">${L('कब मिलेगी', 'When')}</label><select class="input" id="m-status" name="status">
        <option value="">${L('कभी भी', 'Any time')}</option>
        <option value="ready" ${f.status === 'ready' ? raw('selected') : ''}>${L('अभी तैयार', 'Ready now')}</option>
        <option value="upcoming" ${f.status === 'upcoming' ? raw('selected') : ''}>${L('आने वाली कटाई', 'Upcoming harvest')}</option></select></div>
      <div class="field"><label for="m-min">${L('कम से कम मात्रा', 'Minimum quantity')}</label>
        <div class="with-unit"><input class="input num" id="m-min" name="minQty" inputmode="numeric" value="${f.minQty}"><span class="unit">${L('क्विंटल', 'qtl')}</span></div></div>
      <div class="field"><label for="m-max">${L('अधिकतम भाव', 'Maximum price')}</label>
        <div class="with-unit"><input class="input num" id="m-max" name="maxPrice" inputmode="numeric" value="${f.maxPrice}"><span class="unit">${L('₹/क्विंटल', '₹/qtl')}</span></div></div>
      <div class="field"><label for="m-sort">${L('क्रम', 'Sort by')}</label><select class="input" id="m-sort" name="sort">
        ${[['new', L('नई पहले', 'Newest first')], ['price', L('सस्ती पहले', 'Lowest price first')], ['qty', L('ज़्यादा मात्रा पहले', 'Largest quantity first')], ['soon', L('जल्दी मिलने वाली पहले', 'Soonest first')]]
          .map(([v, t]) => html`<option value="${v}" ${f.sort === v ? raw('selected') : ''}>${t}</option>`)}</select></div>
      <div>
        <label class="check"><input type="checkbox" name="verified" ${f.verified ? raw('checked') : ''}><span>${L('सिर्फ़ सत्यापित किसान', 'Verified farmers only')}</span></label>
        <label class="check"><input type="checkbox" name="organic" ${f.organic ? raw('checked') : ''}><span>${L('सिर्फ़ जैविक', 'Organic only')}</span></label>
      </div>
    </form>

    <div class="result-line">
      <p><strong class="num">${listings.length}</strong> ${L('फसलें,', 'crops from')} <strong class="num">${farmers}</strong> ${L('किसान, कुल', 'farmers, total')} <strong class="num">${qtl(totalQtyQ)}</strong></p>
    </div>

    ${f.crop && listings.length ? html`<form class="panel row" id="autofill" style="margin-bottom:14px">
      <div class="field" style="flex:1;min-width:200px"><label for="need">${L(`कुल कितना ${cropName(f.crop)} चाहिए?`, `How much ${cropName(f.crop)} do you need in all?`)}</label>
        <div class="with-unit"><input class="input num" id="need" name="need" inputmode="numeric" value="${f.need}"><span class="unit">${L('क्विंटल', 'qtl')}</span></div>
        <p class="hint">${L('सबसे सस्ती पर्चियों से शुरू करके आपकी मात्रा पूरी होने तक थोक सूची भर देंगे।', 'We fill your buying list from the lowest-priced slips up to this quantity.')}</p></div>
      <button class="btn">${L('थोक सूची भरें', 'Fill buying list')}</button>
    </form>` : ''}

    ${listings.length ? html`<div class="slips">${listings.map((l) => listingSlip(l, { actions: slipActions(l) }))}</div>`
      : html`<div class="empty"><h3>${L('इस खोज में कोई फसल नहीं मिली', 'No crop matches this search')}</h3>
          <p>${L('ज़िला हटाकर या भाव की सीमा बढ़ाकर देखें। चाहें तो अपनी माँग डाल दें।', 'Try removing the district or raising the price limit. Or post your demand.')}</p>
          <div class="row" style="justify-content:center"><button class="btn quiet" data-clear>${L('खोज साफ़ करें', 'Clear search')}</button><a class="btn" href="#/needs">${L('नई माँग डालें', 'Post new demand')}</a></div></div>`}`;

  return {
    html: page,
    mount(root) {
      const form = root.querySelector('#filters');
      form.addEventListener('change', (e) => {
        const next = formData(form);
        if (e.target.name === 'state') next.district = '';
        Object.assign(f, next);
        refresh();
      });
      form.addEventListener('submit', (e) => e.preventDefault());
      root.querySelector('[data-clear]')?.addEventListener('click', () => {
        Object.assign(f, { crop: '', state: '', district: '', status: '', minQty: '', maxPrice: '', verified: true, organic: false, sort: 'new' });
        refresh();
      });
      bindSlipActions(root, listings);
      root.querySelector('#autofill')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const target = Number(formData(e.currentTarget).need);
        if (!(target > 0)) return showFormError(e.currentTarget, { field: 'need', message: L('मात्रा क्विंटल में लिखें, जैसे 500', 'Enter a quantity in quintal, for example 500') });
        f.need = target;
        let left = target;
        const picked = [];
        for (const l of listings.filter((x) => !x.myOpenOfferId).sort((a, b) => a.pricePerQ - b.pricePerQ)) {
          if (left <= 0) break;
          const take = Math.min(l.qtyLeftQ, left);
          picked.push({ listingId: l.id, qtyQ: take, pricePerQ: l.pricePerQ });
          left -= take;
        }
        const others = readBasket().filter((i) => !picked.some((p) => p.listingId === i.listingId));
        writeBasket([...others, ...picked]);
        toast(left > 0
          ? L(`सिर्फ़ ${n0(target - left)} क्विंटल ही मिला। ${picked.length} पर्चियाँ सूची में जोड़ीं`, `Only ${n0(target - left)} qtl available. Added ${picked.length} slips to your list`)
          : L(`${picked.length} किसानों की पर्चियाँ सूची में जोड़ीं`, `Added slips from ${picked.length} farmers to your list`));
        go('#/basket');
      });
    },
  };
}

// ---------- buying list ----------

export async function basket() {
  const items = readBasket();
  const { listings } = items.length ? await get('/listings') : { listings: [] };
  const lines = items.map((i) => ({ ...i, listing: listings.find((l) => l.id === i.listingId) }));
  const gone = lines.filter((x) => !x.listing);
  const live = lines.filter((x) => x.listing);

  const page = html`
    <div class="page-head"><div><h1>${L('थोक सूची', 'Buying list')}</h1>
      <p>${L('कई किसानों की फसल यहाँ जोड़ें, हर एक की मात्रा और भाव तय करें, फिर सबको एक साथ भाव भेजें।', 'Collect crops from many farmers here, set a quantity and price for each, then send every offer together.')}</p></div></div>

    ${gone.length ? html`<div class="notice" style="margin-bottom:14px"><div><strong>${L(`${gone.length} पर्चियाँ अब बिक्री में नहीं हैं`, `${gone.length} slips are no longer on sale`)}</strong>
      <p>${L('इन्हें सूची से हटा दिया गया है।', 'They have been removed from your list.')}</p></div></div>` : ''}

    ${live.length ? html`
    <form id="bulk" novalidate class="stack">
      <div class="table-wrap"><table class="lines">
        <thead><tr>
          <th>${L('फसल और किसान', 'Crop and farmer')}</th>
          <th class="n">${L('उपलब्ध', 'Available')}</th>
          <th class="n">${L('माँगा भाव', 'Asking')}</th>
          <th>${L('आपकी मात्रा (क्विंटल)', 'Your quantity (qtl)')}</th>
          <th>${L('आपका भाव (₹/क्विंटल)', 'Your price (₹/qtl)')}</th>
          <th><span class="sr-only">${L('हटाएँ', 'Remove')}</span></th>
        </tr></thead>
        <tbody>${live.map(({ listing: l, qtyQ, pricePerQ }) => html`
          <tr data-row="${l.id}">
            <td><a href="#/listing/${l.id}"><strong>${cropName(l.crop)}</strong> ${l.variety}</a><br>
              <span class="small">${l.farmer.name} ${verifiedMark(l.farmer)}</span><br><span class="small muted">${placeName(l.farmer)}</span></td>
            <td class="n" data-label="${L('उपलब्ध (क्विंटल)', 'Available (qtl)')}">${n1(l.qtyLeftQ)}</td>
            <td class="n" data-label="${L('माँगा भाव', 'Asking price')}">${rupee(l.pricePerQ)}</td>
            <td data-label="${L('आपकी मात्रा (क्विंटल)', 'Your quantity (qtl)')}"><input class="input num" style="min-width:96px" name="qty-${l.id}" inputmode="decimal" value="${Math.min(qtyQ, l.qtyLeftQ)}" aria-label="${L(`${l.farmer.name} से मात्रा`, `Quantity from ${l.farmer.name}`)}"></td>
            <td data-label="${L('आपका भाव (₹/क्विंटल)', 'Your price (₹/qtl)')}"><input class="input num" style="min-width:104px" name="price-${l.id}" inputmode="decimal" value="${pricePerQ}" aria-label="${L(`${l.farmer.name} के लिए भाव`, `Price for ${l.farmer.name}`)}"></td>
            <td><button type="button" class="link-btn" data-remove="${l.id}">${L('हटाएँ', 'Remove')}</button></td>
          </tr>`)}</tbody>
      </table></div>

      <div class="strip" id="totals" aria-live="polite"></div>

      <div class="panel form">
        <div class="field"><label for="b-note">${L('सभी किसानों के लिए संदेश (वैकल्पिक)', 'Message to all farmers (optional)')}</label>
          <textarea class="input" id="b-note" name="note" maxlength="300" placeholder="${L('जैसे: उठान हमारी गाड़ी से, भुगतान 24 घंटे में', 'e.g. we arrange pickup, payment within 24 hours')}"></textarea></div>
        <div id="bulk-error"></div>
        <button class="btn block" id="send-all"></button>
      </div>
    </form>`
    : html`<div class="empty"><h3>${L('थोक सूची खाली है', 'Your buying list is empty')}</h3>
        <p>${L('फसलें खोजें और जो चाहिए उन्हें सूची में जोड़ें।', 'Search crops and add the ones you want.')}</p>
        <a class="btn" href="#/market">${L('फसलें खोजें', 'Find crops')}</a></div>`}`;

  return {
    html: page,
    mount(root) {
      if (gone.length) writeBasket(items.filter((i) => live.some((x) => x.listingId === i.listingId)));
      const form = root.querySelector('#bulk');
      if (!form) return;
      const read = () => live.map(({ listing: l }) => ({ listingId: l.id, qtyQ: Number(form.elements[`qty-${l.id}`].value), pricePerQ: Number(form.elements[`price-${l.id}`].value) }));
      const totals = () => {
        const rows = read();
        const qty = rows.reduce((s, r) => s + (r.qtyQ || 0), 0);
        const value = rows.reduce((s, r) => s + (r.qtyQ || 0) * (r.pricePerQ || 0), 0);
        const farmers = new Set(live.map((x) => x.listing.farmer.id)).size;
        root.querySelector('#totals').innerHTML = html`
          <div><p class="figure">${n0(farmers)}</p><p class="what">${L('किसान', farmers === 1 ? 'farmer' : 'farmers')}</p></div>
          <div><p class="figure">${n0(qty)}</p><p class="what">${L('क्विंटल कुल', 'quintal in all')}</p></div>
          <div><p class="figure">${rupee(qty ? value / qty : 0)}</p><p class="what">${L('औसत भाव प्रति क्विंटल', 'average price per quintal')}</p></div>
          <div><p class="figure">${rupee(value)}</p><p class="what">${L('कुल रकम', 'total value')}</p></div>`.toString();
        root.querySelector('#send-all').textContent = L(`सभी ${rows.length} किसानों को भाव भेजें`, rows.length === 1 ? 'Send offer to 1 farmer' : `Send offers to all ${rows.length} farmers`);
        writeBasket(rows);
      };
      form.addEventListener('input', totals);
      totals();
      root.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => { removeFromBasket(Number(b.dataset.remove)); refresh(); }));
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (needVerify('#/basket')) return;
        const errBox = root.querySelector('#bulk-error');
        errBox.innerHTML = '';
        form.querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
        withBusy(root.querySelector('#send-all'), async () => {
          try {
            const r = await post('/offers/bulk', { items: read(), note: form.elements.note.value });
            writeBasket([]);
            toast(L(`${r.offers.length} किसानों को भाव भेज दिए गए`, r.offers.length === 1 ? 'Offer sent to 1 farmer' : `Offers sent to ${r.offers.length} farmers`));
            go('#/offers');
          } catch (err) {
            // Nothing is sent unless every line is valid; point at the line that failed.
            const row = err.listingId && live.find((x) => x.listing.id === err.listingId);
            if (row) {
              const input = form.elements[`${err.field === 'pricePerQ' ? 'price' : 'qty'}-${err.listingId}`];
              input.setAttribute('aria-invalid', 'true');
              input.focus();
            }
            errBox.innerHTML = html`<div class="notice bad" role="alert"><div><strong>${L('कोई भाव नहीं भेजा गया', 'No offers were sent')}</strong>
              <p>${row ? L(`${row.listing.farmer.name} की पर्ची में दिक्कत: `, `Problem with ${row.listing.farmer.name}’s slip: `) : ''}${err.message}</p></div></div>`.toString();
          }
        });
      });
    },
  };
}

// ---------- my demand ----------

export async function needs() {
  const u = state.user;
  const { requirements } = await get('/requirements?mine=1');
  const page = html`
    <div class="page-head"><div><h1>${L('खरीद की माँग', 'Buying demand')}</h1>
      <p>${L('बताएँ क्या चाहिए। यह माँग किसानों को दिखेगी और मेल खाती फसल वाले किसान सीधे भेज सकेंगे।', 'Say what you need. Farmers see this and can send a matching crop straight to you.')}</p></div></div>
    <div class="grid side">
      <form class="form panel" novalidate>
        <h2>${L('नई माँग', 'New demand')}</h2>
        ${u.verified ? '' : verifyNotice(L('माँग डालने के लिए सत्यापन ज़रूरी है।', 'You need to verify before posting demand.'))}
        <div class="field"><label for="r-crop">${L('फसल', 'Crop')}</label><select class="input" id="r-crop" name="crop">${cropOptions(u.buys[0])}</select></div>
        <div class="pair">
          <div class="field"><label for="r-qty">${L('मात्रा', 'Quantity')}</label>
            <div class="with-unit"><input class="input num" id="r-qty" name="qtyQ" inputmode="numeric"><span class="unit">${L('क्विंटल', 'qtl')}</span></div></div>
          <div class="field"><label for="r-price">${L('आपका भाव', 'Your price')}</label>
            <div class="with-unit"><input class="input num" id="r-price" name="pricePerQ" inputmode="numeric"><span class="unit">${L('₹/क्विंटल', '₹/qtl')}</span></div></div>
        </div>
        <div class="pair">
          <div class="field"><label for="r-by">${L('कब तक चाहिए', 'Needed by')}</label><input class="input" type="date" id="r-by" name="neededBy" min="${todayIso()}"></div>
          <div class="field"><label for="r-grade">${L('गुणवत्ता', 'Quality')}</label><select class="input" id="r-grade" name="grade">${gradeOptions()}</select></div>
        </div>
        <label class="check"><input type="checkbox" name="pickup" checked><span>${L('माल हम खेत से उठाएँगे', 'We pick up from the farm')}</span></label>
        <div class="field"><label for="r-note">${L('और कोई शर्त (वैकल्पिक)', 'Any other terms (optional)')}</label><textarea class="input" id="r-note" name="note" maxlength="300"></textarea></div>
        <button class="btn block">${L('माँग डालें', 'Post demand')}</button>
      </form>
      <section>
        <h2 style="margin-bottom:12px">${L('मेरी माँग', 'My demand')}</h2>
        ${requirements.length ? html`<div class="slips">${requirements.map((r) => requirementSlip(r, { showMerchant: false,
            actions: r.status === 'open' ? html`<button class="btn small quiet" data-close="${r.id}">${L('माँग बंद करें', 'Close demand')}</button>` : '' }))}</div>`
          : html`<div class="empty"><p>${L('आपने अभी कोई माँग नहीं डाली है।', 'You have not posted any demand yet.')}</p></div>`}
      </section>
    </div>`;
  return {
    html: page,
    mount(root) {
      const form = root.querySelector('form');
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (needVerify('#/needs')) return;
        withBusy(form.querySelector('button.btn'), async () => {
          try {
            await post('/requirements', formData(form));
            toast(L('माँग डाल दी गई', 'Demand posted'));
            refresh();
          } catch (err) {
            showFormError(form, err, {
              crop: L('फसल चुनें', 'Choose a crop'), qtyQ: L('मात्रा क्विंटल में लिखें', 'Enter the quantity in quintal'),
              pricePerQ: L('भाव रुपये प्रति क्विंटल में लिखें', 'Enter the price in rupees per quintal'), neededBy: L('आज या आगे की तारीख चुनें', 'Pick today or a later date'),
            });
          }
        });
      });
      root.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => withBusy(b, async () => {
        try { await patch(`/requirements/${b.dataset.close}`); toast(L('माँग बंद कर दी गई', 'Demand closed')); refresh(); } catch (err) { toast(err.message, 'bad'); }
      })));
    },
  };
}

export { vsMsp };
