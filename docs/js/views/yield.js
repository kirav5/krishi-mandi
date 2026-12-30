import { html, raw, L, n0, n1, rupee, todayIso } from '../ui.js';
import { state, go, crop, cropName } from '../app.js';
import { cropOptions } from './parts.js';
import { estimateYield, nutrientsFromBags, recommendedBags, HA_PER_ACRE, WATER } from '../yield-model.js';

const perAcre = (perHa) => perHa * HA_PER_ACRE;
const round = (v, step = 1) => Math.round(v / step) * step;

const SEED_UNIT = {
  kg: ['किलो/एकड़', 'kg/acre'],
  q: ['क्विंटल/एकड़', 'qtl/acre'],
  setts: ['टुकड़े/एकड़', 'setts/acre'],
  packets: ['पैकेट/एकड़', 'packets/acre'],
};

// What the person last typed, kept while they move around the app.
const form = { crop: '', area: 2, areaUnit: 'acre', seed: 0, row: 0, plant: 0, bags: {}, water: 'irrigated' };

function loadDefaults(c) {
  const a = c.agro;
  form.crop = c.id;
  form.seed = Number(round(perAcre(a.seed.rec), a.seed.unit === 'setts' ? 100 : a.seed.unit === 'packets' ? 0.5 : 0.1).toFixed(1));
  form.row = a.spacing.row;
  form.plant = a.spacing.plant || 0;
  form.bags = { urea: 0, dap: 0, mop: 0, ssp: 0, npk: 0, ...recommendedBags(c, state.meta.fertilizers) };
  form.water = 'irrigated';
}

function compute(c) {
  const areaHa = form.areaUnit === 'acre' ? form.area * HA_PER_ACRE : form.area;
  const npk = nutrientsFromBags(form.bags, state.meta.fertilizers);
  const out = estimateYield(c, {
    areaHa: areaHa || 0,
    seedPerHa: form.seed / HA_PER_ACRE,
    rowCm: form.row || c.agro.spacing.row,
    plantCm: form.plant || c.agro.spacing.plant || 1,
    ...npk,
    water: form.water,
  });
  return { ...out, npk, areaHa };
}

function factorRow(f, c, r) {
  const a = c.agro;
  const pct = Math.round((f.value - 1) * 100);
  const cls = f.value < 0.85 ? 'low' : f.value < 0.97 ? 'mid' : '';
  const kgAc = (v) => n0(perAcre(v));
  let name, why;
  if (f.id === 'stand') {
    name = L(`पौध संख्या: सिफ़ारिश की ${n0(f.ratio * 100)}%`, `Plant stand: ${n0(f.ratio * 100)}% of recommended`);
    why = f.seedLimited ? L('बीज कम है, इसलिए इस दूरी पर भी खेत पूरा नहीं भरेगा। बीज दर बढ़ाएँ।', 'There is not enough seed to fill the field at this spacing. Raise the seed rate.')
      : f.ratio < 0.9 ? (a.standBy === 'spacing' ? L('पौधे कम हैं। दूरी घटाएँ।', 'Too few plants. Reduce the spacing.') : L('पौधे कम हैं। बीज दर बढ़ाएँ।', 'Too few plants. Raise the seed rate.'))
      : f.ratio > 1.15 ? L('पौधे ज़्यादा घने हैं, आपस में होड़ होगी और बीज का खर्च बेकार जाएगा।', 'Plants are too dense. They compete with each other and the extra seed is wasted.')
      : f.value < 0.97 ? L('कतार की दूरी सिफ़ारिश से अलग है।', 'Row spacing differs from the recommendation.')
      : L('सिफ़ारिश के अनुसार है।', 'Matches the recommendation.');
  } else if (f.id === 'water') {
    name = L('पानी', 'Water');
    why = form.water === 'irrigated' ? L('पूरी सिंचाई मानी गई है।', 'Full irrigation assumed.')
      : form.water === 'limited' ? L('कम सिंचाई से उपज लगभग 20% घटती मानी गई है।', 'Limited irrigation is assumed to cost about 20% of yield.')
      : L('सिर्फ़ बारिश पर उपज लगभग 38% घटती मानी गई है। बारिश अच्छी हो तो ज़्यादा मिल सकती है।', 'Rain alone is assumed to cost about 38% of yield. A good monsoon can do better.');
  } else {
    const label = { n: L('नाइट्रोजन (N)', 'Nitrogen (N)'), p: L('फॉस्फोरस (P)', 'Phosphorus (P)'), k: L('पोटाश (K)', 'Potash (K)') }[f.id];
    const rec = a.npk[f.id];
    if (!rec) return '';
    name = L(`${label}: ${kgAc(r.npk[f.id])} किलो/एकड़, सिफ़ारिश ${kgAc(rec)}`, `${label}: ${kgAc(r.npk[f.id])} kg/acre, recommended ${kgAc(rec)}`);
    why = f.excess ? L('नाइट्रोजन बहुत ज़्यादा है। फसल गिर सकती है और खर्च बेकार जाएगा।', 'Far too much nitrogen. The crop may lodge and the money is wasted.')
      : f.ratio < 0.9 ? L('सिफ़ारिश से कम है।', 'Below the recommended dose.')
      : f.ratio > 1.25 ? L('सिफ़ारिश से ज़्यादा है। इससे उपज नहीं बढ़ती, सिर्फ़ खर्च बढ़ता है।', 'Above the recommended dose. It adds cost, not yield.')
      : L('सिफ़ारिश के आसपास है।', 'Close to the recommended dose.');
  }
  return html`<li class="factor ${cls}">
    <span>${name}</span><span class="effect">${pct === 0 ? L('ठीक', 'OK') : `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`}</span>
    <span class="bar"><i style="width:${Math.max(4, Math.min(100, f.value * 100)).toFixed(0)}%"></i></span>
    <span class="why">${why}</span></li>`;
}

function resultPanel(c) {
  const a = c.agro;
  const r = compute(c);
  if (!(form.area > 0) || !(form.seed > 0)) {
    return html`<div class="panel estimate"><h2>${L('अनुमानित उपज', 'Estimated yield')}</h2>
      <p class="muted">${L('रकबा और बीज दर भरें, अनुमान यहाँ दिखेगा।', 'Enter the area and seed rate to see the estimate here.')}</p></div>`;
  }
  const acres = r.areaHa / HA_PER_ACRE;
  const hasAvg = a.yield.avg != null;
  const scaleMax = a.yield.good * 1.15;
  const pos = (perHa) => `${Math.max(0, Math.min(100, (perHa / scaleMax) * 100)).toFixed(1)}%`;
  const low = r.perHa * (1 - r.spread), high = Math.min(scaleMax, r.perHa * (1 + r.spread * 0.6));
  const lim = r.limiting;
  const limName = lim && { stand: L('पौध संख्या', 'plant stand'), n: L('नाइट्रोजन', 'nitrogen'), p: L('फॉस्फोरस', 'phosphorus'), k: L('पोटाश', 'potash'), water: L('पानी', 'water') }[lim.id];
  const value = c.msp ? r.total * c.msp.value : null;

  return html`<div class="panel estimate stack">
    <div>
      <h2>${L('अनुमानित उपज', 'Estimated yield')}</h2>
      <p class="big">${n0(r.total)} <small>${L('क्विंटल', 'quintal')}</small></p>
      <p>${L(`${n1(acres)} एकड़ से। संभावित दायरा ${n0(r.lowTotal)} से ${n0(r.highTotal)} क्विंटल।`, `From ${n1(acres)} acres. Likely range ${n0(r.lowTotal)} to ${n0(r.highTotal)} quintal.`)}</p>
      <p class="num">${L(`यानी ${n1(r.perAcre)} क्विंटल प्रति एकड़`, `That is ${n1(r.perAcre)} quintal per acre`)}</p>
    </div>

    <div>
      <div class="range-bar" role="img" aria-label="${L(`आपका अनुमान ${n1(r.perAcre)} क्विंटल प्रति एकड़; ${hasAvg ? `देश का औसत ${n1(perAcre(a.yield.avg))}; ` : ''}अच्छी खेती में ${n1(perAcre(a.yield.good))}`, `Your estimate ${n1(r.perAcre)} qtl per acre; ${hasAvg ? `national average ${n1(perAcre(a.yield.avg))}; ` : ''}with good practice ${n1(perAcre(a.yield.good))}`)}">
        <span class="band" style="left:${pos(low)};right:calc(100% - ${pos(high)})"></span>
        ${hasAvg ? html`<span class="mark" style="left:${pos(a.yield.avg)}"><span>${L('देश का औसत', 'National avg')}</span></span>` : ''}
        <span class="mark" style="left:${pos(a.yield.good)}"><span>${L('अच्छी खेती', 'Good practice')}</span></span>
      </div>
      <div class="range-ends"><span>0</span><span>${hasAvg ? L(`औसत ${n1(perAcre(a.yield.avg))}, `, `Average ${n1(perAcre(a.yield.avg))}, `) : ''}${L(`अच्छी खेती ${n1(perAcre(a.yield.good))} क्विंटल/एकड़`, `good practice ${n1(perAcre(a.yield.good))} qtl/acre`)}</span></div>
    </div>

    ${lim ? html`<div class="notice"><div><strong>${L(`सबसे बड़ी कमी: ${limName}`, `Biggest gap: ${limName}`)}</strong>
      <p>${L(`सिर्फ़ इसे ठीक करने से लगभग ${n0(r.gainIfFixed)} क्विंटल और मिल सकता है।`, `Fixing this alone could add about ${n0(r.gainIfFixed)} quintal.`)}</p></div></div>`
      : html`<div class="notice good"><p><strong>${L('आपकी बीज दर, दूरी और खाद सिफ़ारिश के अनुसार हैं।', 'Your seed rate, spacing and fertilizer match the recommendation.')}</strong></p></div>`}

    <div>
      <h3>${L('किस चीज़ से कितना फ़र्क पड़ा', 'What moved the estimate')}</h3>
      <ul class="factors">${r.factors.map((f) => factorRow(f, c, r))}</ul>
    </div>

    ${value ? html`<p>${L(`MSP ${rupee(c.msp.value)}/क्विंटल पर इसकी कीमत लगभग`, `At MSP ${rupee(c.msp.value)}/qtl this is worth about`)} <strong class="num">${rupee(value)}</strong></p>` : ''}

    ${state.user.role === 'farmer' ? html`<button class="btn block" id="to-listing">${L('इस अनुमान से फसल दर्ज करें', 'List this crop using the estimate')}</button>` : ''}

    <details class="assume">
      <summary>${L('यह अनुमान कैसे निकला और इसकी सीमाएँ', 'How this is worked out, and its limits')}</summary>
      <ul>
        <li>${L(`शुरुआत सिफ़ारिश की खेती में मिलने वाली उपज से होती है: ${n1(perAcre(a.yield.good))} क्विंटल/एकड़। फिर पौध संख्या, N, P, K और पानी के हिसाब से घटाई जाती है।`,
          `It starts from the yield under recommended practice, ${n1(perAcre(a.yield.good))} qtl/acre, then scales it down for plant stand, N, P, K and water.`)}</li>
        <li>${L('खाद का असर घटते प्रतिफल के नियम से लिया गया है: सिफ़ारिश तक फ़ायदा, उसके बाद लगभग नहीं।', 'Fertilizer follows diminishing returns: it helps up to the recommended dose and barely beyond it.')}</li>
        <li>${L('मौसम, किस्म, कीट-रोग, बुवाई का समय और मिट्टी की जाँच इसमें शामिल नहीं हैं। असली उपज अलग हो सकती है।', 'Weather, variety, pests, sowing date and soil test are not included. Your real yield can differ.')}</li>
        <li>${L('खाद की मात्रा तय करने के लिए मिट्टी की जाँच (सॉइल हेल्थ कार्ड) को इस अनुमान से ऊपर रखें।', 'For fertilizer doses, trust a soil test (Soil Health Card) over this estimate.')}</li>
        ${c.note ? html`<li>${L(c.note.hi, c.note.en)}</li>` : ''}
        ${c.sources.map((s) => html`<li>${L('स्रोत', 'Source')} (${L(s.what.hi, s.what.en)}): <a href="${s.url}" target="_blank" rel="noopener">${new URL(s.url).hostname}</a></li>`)}
      </ul>
    </details>
  </div>`;
}

export async function estimator() {
  const u = state.user;
  if (!form.crop) {
    form.area = u.landAcres ? Math.min(u.landAcres, 5) : 2;
    loadDefaults(state.meta.crops[0]);
  }
  const c = crop(form.crop);
  const a = c.agro;
  const seedUnit = L(...SEED_UNIT[a.seed.unit]);
  const seedStep = a.seed.unit === 'setts' ? 100 : 0.5;
  const fmtSeed = (v) => (a.seed.unit === 'setts' ? n0(round(perAcre(v), 100)) : n1(perAcre(v)));

  const page = html`
    <div class="page-head"><div><h1>${L('उपज अनुमान', 'Yield estimate')}</h1>
      <p>${L('बीज दर, पौधों की दूरी और खाद भरें। देखें कि खेत से कितनी उपज की उम्मीद है और कौन-सी एक चीज़ बदलने से सबसे ज़्यादा फ़र्क पड़ेगा।',
        'Enter your seed rate, spacing and fertilizer. See what yield to expect and which single change would help most.')}</p></div></div>
    <div class="grid side">
      <form class="form panel" id="yf" novalidate>
        <div class="pair wrap">
          <div class="field"><label for="y-crop">${L('फसल', 'Crop')}</label><select class="input" id="y-crop" name="crop">${cropOptions(form.crop)}</select></div>
          <div class="field"><label for="y-area">${L('रकबा', 'Area')}</label>
            <div class="row" style="flex-wrap:nowrap">
              <input class="input num" id="y-area" name="area" inputmode="decimal" value="${form.area}" style="flex:1;min-width:0">
              <select class="input" name="areaUnit" aria-label="${L('रकबे की इकाई', 'Area unit')}" style="width:auto">
                <option value="acre" ${form.areaUnit === 'acre' ? raw('selected') : ''}>${L('एकड़', 'acres')}</option>
                <option value="ha" ${form.areaUnit === 'ha' ? raw('selected') : ''}>${L('हेक्टेयर', 'hectares')}</option></select>
            </div></div>
        </div>

        <div class="field"><label for="y-seed">${L('बीज दर', 'Seed rate')}</label>
          <div class="with-unit"><input class="input num" id="y-seed" name="seed" inputmode="decimal" step="${seedStep}" value="${form.seed}"><span class="unit">${seedUnit}</span></div>
          <p class="hint">${a.seed.min === a.seed.max
            ? L(`सिफ़ारिश: ${fmtSeed(a.seed.rec)} ${seedUnit}`, `Recommended: ${fmtSeed(a.seed.rec)} ${seedUnit}`)
            : L(`सिफ़ारिश: ${fmtSeed(a.seed.min)} से ${fmtSeed(a.seed.max)} ${seedUnit}`, `Recommended: ${fmtSeed(a.seed.min)} to ${fmtSeed(a.seed.max)} ${seedUnit}`)}${a.seed.note ? html`${L('। ', '. ')}${L(a.seed.note.hi, a.seed.note.en)}` : ''}</p></div>

        <fieldset>
          <legend>${L('दूरी', 'Spacing')}</legend>
          <div class="pair">
            <div class="field"><label for="y-row" class="small">${L('कतार से कतार', 'Row to row')}</label>
              <div class="with-unit"><input class="input num" id="y-row" name="row" inputmode="decimal" value="${form.row}"><span class="unit">${L('सेमी', 'cm')}</span></div></div>
            ${a.spacing.plant ? html`<div class="field"><label for="y-plant" class="small">${L('पौधे से पौधा', 'Plant to plant')}</label>
              <div class="with-unit"><input class="input num" id="y-plant" name="plant" inputmode="decimal" value="${form.plant}"><span class="unit">${L('सेमी', 'cm')}</span></div></div>` : html`<p class="hint" style="align-self:end">${L('यह फसल कतार में लगातार बोई जाती है, इसलिए पौधे की दूरी बीज दर से तय होती है।', 'This crop is drilled continuously in rows, so plant spacing follows from the seed rate.')}</p>`}
          </div>
          <p class="hint" style="margin-top:6px">${L(`सिफ़ारिश: ${a.spacing.row}${a.spacing.plant ? ` × ${a.spacing.plant}` : ''} सेमी`, `Recommended: ${a.spacing.row}${a.spacing.plant ? ` × ${a.spacing.plant}` : ''} cm`)}</p>
        </fieldset>

        <fieldset>
          <legend>${L('खाद, बोरी प्रति एकड़', 'Fertilizer, bags per acre')}</legend>
          <div class="bags">${state.meta.fertilizers.map((fz) => html`<div class="field">
            <label for="b-${fz.id}" class="small">${L(fz.hi, fz.en)} <span class="muted">${fz.bagKg} ${L('किलो', 'kg')}</span></label>
            <input class="input num" id="b-${fz.id}" name="bag-${fz.id}" type="number" min="0" step="0.5" inputmode="decimal" value="${form.bags[fz.id] || 0}"></div>`)}</div>
          <p class="npk-line" id="npk-line" style="margin-top:10px" aria-live="polite"></p>
          <button type="button" class="link-btn" id="fill-rec">${L('सिफ़ारिश की मात्रा भरें', 'Fill the recommended dose')}</button>
        </fieldset>

        <fieldset>
          <legend>${L('पानी', 'Water')}</legend>
          <div class="pills">${[['irrigated', L('पूरी सिंचाई', 'Full irrigation')], ['limited', L('1-2 सिंचाई', '1 or 2 irrigations')], ['rainfed', L('सिर्फ़ बारिश', 'Rain only')]]
            .map(([v, t]) => html`<label class="pill"><input type="radio" name="water" value="${v}" ${form.water === v ? raw('checked') : ''}><span>${t}</span></label>`)}</div>
        </fieldset>
      </form>
      <div id="result">${resultPanel(c)}</div>
    </div>`;

  return {
    html: page,
    mount(root) {
      const f = root.querySelector('#yf');
      const num = (name) => { const v = parseFloat(f.elements[name]?.value); return Number.isFinite(v) && v >= 0 ? v : 0; };
      const npkLine = () => {
        const npk = nutrientsFromBags(form.bags, state.meta.fertilizers);
        root.querySelector('#npk-line').innerHTML = html`<span>${L('इससे मिलेगा', 'This gives')}:</span>
          ${['n', 'p', 'k'].map((k) => html`<span class="num">${k.toUpperCase()} ${n0(perAcre(npk[k]))} <span class="muted">/ ${n0(perAcre(a.npk[k]))} ${L('किलो', 'kg')}</span></span>`)}`.toString();
      };
      const bindListing = () => root.querySelector('#to-listing')?.addEventListener('click', () => {
        const r = compute(c);
        const days = Math.round((a.durationDays[0] + a.durationDays[1]) / 2);
        const when = new Date(Date.now() + Math.round(days / 2) * 86400000).toISOString().slice(0, 10);
        sessionStorage.setItem('krishi_prefill', JSON.stringify({
          fromEstimate: true, crop: c.id, status: 'upcoming', qtyQ: Math.max(1, Math.round(r.lowTotal)), availableFrom: when > todayIso() ? when : '',
          areaAcres: Math.round((r.areaHa / HA_PER_ACRE) * 10) / 10, pricePerQ: c.msp?.value || '',
        }));
        go('#/sell');
      });
      const update = () => {
        form.area = num('area');
        form.areaUnit = f.elements.areaUnit.value;
        form.seed = num('seed');
        form.row = num('row');
        if (f.elements.plant) form.plant = num('plant');
        for (const fz of state.meta.fertilizers) form.bags[fz.id] = num(`bag-${fz.id}`);
        form.water = f.elements.water.value;
        root.querySelector('#result').innerHTML = resultPanel(c).toString();
        npkLine();
        bindListing();
      };
      f.addEventListener('input', (e) => { if (e.target.name !== 'crop') update(); });
      f.addEventListener('submit', (e) => e.preventDefault());
      f.elements.crop.addEventListener('change', () => {
        loadDefaults(crop(f.elements.crop.value));
        document.getElementById('main').dataset.keep = '1';
        go('#/yield');
      });
      root.querySelector('#fill-rec').addEventListener('click', () => {
        const rec = { urea: 0, dap: 0, mop: 0, ssp: 0, npk: 0, ...recommendedBags(c, state.meta.fertilizers) };
        for (const [k, v] of Object.entries(rec)) if (f.elements[`bag-${k}`]) f.elements[`bag-${k}`].value = v;
        update();
      });
      npkLine();
      bindListing();
    },
  };
}

export { cropName, WATER };
