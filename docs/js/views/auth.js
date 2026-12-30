import { html, raw, L, toast, formData, showFormError, withBusy, fmtDate } from '../ui.js';
import { get, post } from '../api.js';
import { state, go, refreshUser, refreshSummary, cropName } from '../app.js';
import { listingSlip, stamp, stateOptions, districtOptions, linkStateDistrict } from './parts.js';

async function enter(user) {
  state.user = user;
  await refreshSummary();
  go('#/');
}

// ---------- landing + login ----------

export async function landing() {
  const { listings, totalQtyQ } = await get('/listings?verified=1&sort=new');
  const sample = listings.find((l) => l.status === 'ready') || listings[0];

  const page = html`
  <div class="landing">
    <div class="l-head">
      <h1 class="hero-line">
        <span>${L('फसल आपकी।', 'Your crop.')}</span>
        <span>${L('भाव आपका।', 'Your price.')}</span>
        <span>${L('सौदा सीधा।', 'A direct deal.')}</span>
      </h1>
      <p class="hero-sub">${L(
        'किसान अपनी फसल दर्ज करें और सत्यापित व्यापारियों से सीधे भाव पाएँ। व्यापारी एक ही जगह से कई किसानों से थोक में खरीदें।',
        'Farmers list their crop and get offers straight from verified merchants. Merchants buy in bulk from many farmers in one place.')}</p>
    </div>

    ${sample ? html`<div class="l-slip"><div class="hero-slip" role="img" aria-label="${L(`नमूना पर्ची: ${cropName(sample.crop)}, ${sample.qtyLeftQ} क्विंटल, ₹${sample.pricePerQ} प्रति क्विंटल, सत्यापित किसान`, `Sample slip: ${cropName(sample.crop)}, ${sample.qtyLeftQ} quintal, ₹${sample.pricePerQ} per quintal, verified farmer`)}" inert>
        ${listingSlip({ ...sample, farmer: { ...sample.farmer, verified: false } }, { wide: false })}
        <span class="stamp-spot">${stamp('big thump')}</span>
      </div></div>` : ''}

      <section class="panel login-box l-login" id="login" aria-labelledby="login-h">
        <h2 id="login-h">${L('लॉग इन या नया खाता', 'Log in or sign up')}</h2>
        <div id="login-step"></div>
        <hr style="border:0;border-top:1.5px solid var(--line);margin:18px 0 14px">
        <p class="small muted" style="margin-bottom:8px">${L('बिना खाता बनाए पूरा ऐप देखें:', 'See the whole app without signing up:')}</p>
        <div class="demo-row">
          <button class="btn haldi" data-demo="farmer">${L('डेमो किसान', 'Demo farmer')}</button>
          <button class="btn haldi" data-demo="merchant">${L('डेमो व्यापारी', 'Demo merchant')}</button>
        </div>
      </section>

    <div class="for-who l-who">
      <section class="panel">
        <h2>${L('किसान के लिए', 'For farmers')}</h2>
        <ul>
          <li>${L('फसल दर्ज करें: तैयार हो या अभी खेत में खड़ी हो', 'List your crop, whether harvested or still standing in the field')}</li>
          <li>${L('अपने ज़िले और फसल के व्यापारी खोजें, उनकी खरीद की माँग देखें', 'Find merchants for your crop and district, and see what they want to buy')}</li>
          <li>${L('बीज दर, दूरी और खाद से उपज का अनुमान लगाएँ', 'Estimate your yield from seed rate, spacing and fertilizer')}</li>
          <li>${L('हर भाव की तुलना MSP और मंडी भाव से देखें', 'See every offer against MSP and mandi rates')}</li>
        </ul>
      </section>
      <section class="panel">
        <h2>${L('व्यापारी के लिए', 'For merchants')}</h2>
        <ul>
          <li>${L('फसल, ज़िले, मात्रा और भाव से किसानों की फसलें खोजें', 'Search crops by type, district, quantity and price')}</li>
          <li>${L('कई किसानों की फसल एक थोक सूची में जोड़ें और सबको एक साथ भाव भेजें', 'Add crops from many farmers to one buying list and send all offers together')}</li>
          <li>${L('अपनी खरीद की माँग डालें, किसान खुद संपर्क करेंगे', 'Post what you need and let farmers come to you')}</li>
          <li>${L(`अभी ${Math.round(totalQtyQ).toLocaleString('en-IN')} क्विंटल फसल बिक्री में है`, `${Math.round(totalQtyQ).toLocaleString('en-IN')} quintal on sale right now`)}</li>
        </ul>
      </section>
    </div>
  </div>`;

  return {
    html: page,
    mount(root) {
      const step = root.querySelector('#login-step');
      const phoneStep = (phone = '') => {
        step.innerHTML = html`
          <form class="form" novalidate>
            <div class="field">
              <label for="phone">${L('मोबाइल नंबर', 'Mobile number')}</label>
              <input class="input" id="phone" name="phone" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="98XXXXXXXX" value="${phone}" required>
              <p class="hint">${L('10 अंकों का नंबर। इसी पर कोड आएगा।', '10 digits. We send a code to this number.')}</p>
            </div>
            <button class="btn block">${L('कोड भेजें', 'Send code')}</button>
          </form>`.toString();
        const form = step.querySelector('form');
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const { phone: p } = formData(form);
          if (!/^[6-9]\d{9}$/.test(p)) return showFormError(form, { field: 'phone', message: L('10 अंकों का सही मोबाइल नंबर डालें', 'Enter a valid 10-digit mobile number') });
          withBusy(form.querySelector('button'), async () => {
            try { codeStep(p, await post('/auth/otp', { phone: p })); } catch (err) { showFormError(form, err); }
          });
        });
      };
      const codeStep = (phone, sent) => {
        step.innerHTML = html`
          <form class="form" novalidate>
            <div class="notice plain"><div>
              <strong>${L('डेमो: SMS नहीं भेजा जाता', 'Demo: no SMS is sent')}</strong>
              <p>${L('आपका कोड यह है', 'Your code is')} <span class="num otp-demo">${sent.demoOtp}</span></p>
            </div></div>
            <div class="field">
              <label for="code">${L(`${phone} पर भेजा गया 6 अंकों का कोड`, `6-digit code sent to ${phone}`)}</label>
              <input class="input num" id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required>
            </div>
            <button class="btn block">${sent.registered ? L('लॉग इन करें', 'Log in') : L('आगे बढ़ें', 'Continue')}</button>
            <button type="button" class="link-btn" data-back>${L('नंबर बदलें', 'Change number')}</button>
          </form>`.toString();
        const form = step.querySelector('form');
        form.querySelector('#code').focus();
        form.querySelector('[data-back]').addEventListener('click', () => phoneStep(phone));
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const { code } = formData(form);
          withBusy(form.querySelector('button'), async () => {
            try {
              const r = await post('/auth/verify', { phone, code });
              if (r.needsSignup) {
                sessionStorage.setItem('krishi_signup', JSON.stringify({ phone, code }));
                return go('#/signup');
              }
              toast(L(`नमस्ते, ${r.user.name}`, `Welcome, ${r.user.name}`));
              await enter(r.user);
            } catch (err) { showFormError(form, err); }
          });
        });
      };
      phoneStep();

      root.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', () => withBusy(b, async () => {
        try { await enter((await post('/auth/demo', { role: b.dataset.demo })).user); } catch (err) { toast(err.message, 'bad'); }
      })));
    },
  };
}

// ---------- sign up ----------

export async function signup() {
  const pending = JSON.parse(sessionStorage.getItem('krishi_signup') || 'null');
  if (!pending) { go('#/'); return { html: html`` }; }

  const page = html`
  <div style="max-width:560px">
    <div class="page-head"><div>
      <h1>${L('नया खाता बनाएँ', 'Create your account')}</h1>
      <p>${L(`मोबाइल ${pending.phone} के लिए`, `For mobile ${pending.phone}`)}</p>
    </div></div>
    <form class="form panel" novalidate>
      <fieldset class="field">
        <legend>${L('आप कौन हैं?', 'Who are you?')}</legend>
        <div class="pills">
          <label class="pill"><input type="radio" name="role" value="farmer" checked><span>${L('किसान: फसल बेचनी है', 'Farmer: I sell crops')}</span></label>
          <label class="pill"><input type="radio" name="role" value="merchant"><span>${L('व्यापारी: थोक में खरीदना है', 'Merchant: I buy in bulk')}</span></label>
        </div>
      </fieldset>
      <div class="field"><label for="name">${L('पूरा नाम', 'Full name')}</label>
        <input class="input" id="name" name="name" autocomplete="name" required>
        <p class="hint">${L('वही नाम लिखें जो आपके पहचान पत्र पर है', 'Use the name on your ID document')}</p></div>
      <div class="field" data-for="merchant" hidden><label for="firmName">${L('फर्म या दुकान का नाम', 'Firm or shop name')}</label>
        <input class="input" id="firmName" name="firmName" autocomplete="organization"></div>
      <div class="pair wrap">
        <div class="field"><label for="state">${L('राज्य', 'State')}</label><select class="input" id="state" name="state" required>${stateOptions('')}</select></div>
        <div class="field"><label for="district">${L('ज़िला', 'District')}</label><select class="input" id="district" name="district" required disabled>${districtOptions('', '')}</select></div>
      </div>
      <div class="pair wrap" data-for="farmer">
        <div class="field"><label for="village">${L('गाँव', 'Village')}</label><input class="input" id="village" name="village"></div>
        <div class="field"><label for="landAcres">${L('कुल ज़मीन', 'Total land')}</label>
          <div class="with-unit"><input class="input" id="landAcres" name="landAcres" inputmode="decimal"><span class="unit">${L('एकड़', 'acres')}</span></div></div>
      </div>
      <fieldset class="field" data-for="merchant" hidden>
        <legend>${L('आप कौन-सी फसलें खरीदते हैं?', 'Which crops do you buy?')}</legend>
        <div class="pills">${state.meta.crops.map((c) => html`<label class="pill"><input type="checkbox" name="buys" data-multi="1" value="${c.id}"><span>${L(c.hi, c.en)}</span></label>`)}</div>
      </fieldset>
      <div class="field" data-for="merchant" hidden><label for="capacityQ">${L('महीने में कितनी खरीद', 'Monthly buying')}</label>
        <div class="with-unit"><input class="input" id="capacityQ" name="capacityQ" inputmode="numeric"><span class="unit">${L('क्विंटल', 'qtl')}</span></div></div>
      <button class="btn block">${L('खाता बनाएँ', 'Create account')}</button>
    </form>
  </div>`;

  return {
    html: page,
    mount(root) {
      const form = root.querySelector('form');
      linkStateDistrict(form);
      const sync = () => {
        const role = form.elements.role.value;
        form.querySelectorAll('[data-for]').forEach((el) => (el.hidden = el.dataset.for !== role));
      };
      form.addEventListener('change', (e) => e.target.name === 'role' && sync());
      sync();
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const f = formData(form);
        withBusy(form.querySelector('button.btn'), async () => {
          try {
            const r = await post('/auth/verify', { ...pending, signup: f });
            sessionStorage.removeItem('krishi_signup');
            toast(L('खाता बन गया', 'Account created'));
            state.user = r.user;
            await refreshSummary();
            go('#/verify');
          } catch (err) {
            if (['OTP_EXPIRED', 'OTP_WRONG', 'OTP_LOCKED'].includes(err.error)) {
              sessionStorage.removeItem('krishi_signup');
              toast(err.message, 'bad');
              return go('#/');
            }
            showFormError(form, err, {
              name: L('अपना नाम लिखें', 'Enter your name'),
              district: L('राज्य और ज़िला चुनें', 'Choose your state and district'),
              firmName: L('फर्म का नाम लिखें', 'Enter your firm name'),
              landAcres: L('ज़मीन एकड़ में लिखें, जैसे 4.5', 'Enter land in acres, for example 4.5'),
              capacityQ: L('मात्रा क्विंटल में लिखें', 'Enter the quantity in quintal'),
            });
          }
        });
      });
    },
  };
}

// ---------- identity check (demo) ----------

export const DOC_NAMES = {
  identity: ['पहचान पत्र', 'Identity document'],
  farmer_id: ['किसान आईडी', 'Farmer ID'],
  land_record: ['भूमि रिकॉर्ड (खसरा-खतौनी)', 'Land record'],
  gst: ['GST पंजीकरण', 'GST registration'],
  trade_licence: ['मंडी व्यापार लाइसेंस', 'Mandi trading licence'],
};
export const docList = (docs) => html`<ul class="doc-list">${docs.map((d) => html`
  <li><span>${L(...DOC_NAMES[d.type])}${d.place ? html`<br><span class="small muted">${d.place}${d.areaAcres ? L(`, ${d.areaAcres} एकड़`, `, ${d.areaAcres} acres`) : ''}</span>` : ''}</span>
  <span class="num">${d.number}</span></li>`)}</ul>`;

export async function verifyIdentity() {
  const u = state.user;
  const back = sessionStorage.getItem('krishi_after_verify') || '#/';

  if (u.verified) {
    return { html: html`
      <div style="max-width:560px" class="stack">
        <div class="page-head"><h1>${L('पहचान सत्यापित है', 'Your identity is verified')}</h1></div>
        <div class="panel id-card">
          <div class="row"><strong>${u.name}</strong>${stamp('big')}</div>
          <p class="muted">${L(`${fmtDate(u.kycAt, true)} को सत्यापित`, `Verified on ${fmtDate(u.kycAt, true)}`)}</p>
          ${u.kyc ? docList(u.kyc.documents) : ''}
        </div>
        <a class="btn" href="${back}">${L('आगे बढ़ें', 'Continue')}</a>
      </div>` };
  }

  const started = await post('/kyc/start');
  const farmer = u.role === 'farmer';

  const page = html`
  <div style="max-width:560px" class="stack">
    <div class="page-head"><div>
      <h1>${L('पहचान सत्यापित करें', 'Verify your identity')}</h1>
      <p>${farmer
        ? L('सत्यापन के बाद ही आप फसल बिक्री में डाल सकते हैं, भाव स्वीकार कर सकते हैं और व्यापारी का फ़ोन नंबर देख सकते हैं।', 'Once verified you can put crops on sale, accept offers and see merchants’ phone numbers.')
        : L('सत्यापन के बाद ही आप किसानों को भाव भेज सकते हैं, माँग डाल सकते हैं और किसान का फ़ोन नंबर देख सकते हैं।', 'Once verified you can send offers to farmers, post demand and see farmers’ phone numbers.')}</p>
    </div></div>

    <div class="notice plain"><div>
      <strong>${L('यह डेमो सत्यापन है', 'This is a demo check')}</strong>
      <p>${L('कोई असली दस्तावेज़ या नंबर नहीं माँगा जाता। नीचे के दस्तावेज़ नमूने हैं। असली ऐप में यही कदम DigiLocker की सहमति स्क्रीन से होगा।',
        'No real document or number is asked for. The documents below are samples. In the live app this step will be the DigiLocker consent screen.')}</p>
    </div></div>

    <section class="panel" id="consent">
      <h2>${L('ये दस्तावेज़ साझा होंगे', 'These documents will be shared')}</h2>
      <p class="muted" style="margin-bottom:12px">${L(`नाम: ${u.name}`, `Name: ${u.name}`)}</p>
      ${docList(started.documents)}
      <p class="small muted" style="margin:12px 0 16px">${L('हम पूरा पहचान नंबर कभी नहीं रखते, सिर्फ़ आख़िरी 4 अंक।', 'We never keep the full ID number, only the last 4 digits.')}</p>
      <div id="kyc-error"></div>
      <div class="row">
        <button class="btn" data-allow="1">${L('अनुमति दें और सत्यापित करें', 'Allow and verify')}</button>
        <button class="btn quiet" data-allow="0">${L('अनुमति न दें', 'Do not allow')}</button>
      </div>
    </section>
  </div>`;

  return {
    html: page,
    mount(root) {
      root.querySelectorAll('[data-allow]').forEach((b) => b.addEventListener('click', () => withBusy(b, async () => {
        const errBox = root.querySelector('#kyc-error');
        try {
          const { code } = await post('/kyc/mock-consent', { state: started.state, allow: b.dataset.allow === '1' });
          const r = await post('/kyc/complete', { state: started.state, code });
          state.user = r.user;
          sessionStorage.removeItem('krishi_after_verify');
          root.innerHTML = html`
            <div style="max-width:560px" class="stack">
              <div class="panel id-card" style="text-align:center;padding:36px 20px">
                <div style="padding:10px 0 14px">${stamp('big thump')}</div>
                <h1 style="--delay:0s">${L('आपकी पहचान सत्यापित हो गई', 'Your identity is verified')}</h1>
                <p class="muted">${L('अब आपके नाम के साथ हर जगह यह मोहर दिखेगी।', 'This stamp now shows next to your name everywhere.')}</p>
                <a class="btn" href="${back}">${back.startsWith('#/sell') ? L('फसल दर्ज करना जारी रखें', 'Continue listing your crop') : L('आगे बढ़ें', 'Continue')}</a>
              </div>
            </div>`.toString();
          root.querySelector('.stamp').style.setProperty('--delay', '.1s');
          root.querySelector('a.btn').focus();
          await refreshUser();
        } catch (err) {
          errBox.innerHTML = html`<div class="notice bad" role="alert" style="margin-bottom:14px"><div>
            <strong>${L('सत्यापन नहीं हुआ', 'Not verified')}</strong><p>${err.message}</p>
            <button class="link-btn" data-retry>${L('दोबारा शुरू करें', 'Start again')}</button></div></div>`.toString();
          root.querySelectorAll('[data-allow]').forEach((x) => (x.hidden = true));
          errBox.querySelector('[data-retry]').addEventListener('click', () => go('#/verify'));
        }
      })));
    },
  };
}
