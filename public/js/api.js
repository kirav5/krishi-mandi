import { L } from './ui.js';

// Plain-language wording for errors the server can return.
function wording(code, data) {
  const m = {
    LOGIN_REQUIRED: L('पहले लॉग इन करें', 'Log in first'),
    KYC_REQUIRED: L('यह करने के लिए पहले पहचान सत्यापित करें', 'Verify your identity to do this'),
    WRONG_ROLE: L('यह काम आपके खाते से नहीं हो सकता', 'Your account type cannot do this'),
    OTP_WRONG: L('कोड गलत है। दोबारा देखें', 'That code is wrong. Check it again'),
    OTP_EXPIRED: L('कोड की समय-सीमा खत्म हो गई। नया कोड माँगें', 'The code has expired. Ask for a new one'),
    OTP_LOCKED: L('कई बार गलत कोड डाला गया। नया कोड माँगें', 'Too many wrong tries. Ask for a new code'),
    QTY_TOO_HIGH: L(`इतनी फसल बची नहीं है। अधिकतम ${data.max ?? ''} क्विंटल`, `Not that much left. Maximum ${data.max ?? ''} qtl`),
    LISTING_CLOSED: L('यह फसल अब बिक्री में नहीं है', 'This crop is no longer on sale'),
    OFFER_EXISTS: L('इस फसल पर आपका एक भाव पहले से खुला है', 'You already have an open offer on this crop'),
    OFFER_CLOSED: L('यह भाव पहले ही बंद हो चुका है', 'This offer is already closed'),
    NOT_YOUR_MOVE: L('अभी सामने वाले के जवाब का इंतज़ार है', 'Waiting for the other side to reply'),
    REQUIREMENT_CLOSED: L('यह माँग बंद हो चुकी है', 'This demand is closed'),
    CROP_MISMATCH: L('यह माँग दूसरी फसल की है', 'This demand is for a different crop'),
    CONSENT_DENIED: L('आपने अनुमति नहीं दी, इसलिए सत्यापन नहीं हुआ', 'You did not allow sharing, so nothing was verified'),
    NAME_MISMATCH: L('दस्तावेज़ का नाम आपके खाते के नाम से नहीं मिला', 'The name on the document does not match your account'),
    KYC_STATE: L('यह जाँच पुरानी हो गई। दोबारा शुरू करें', 'This check has expired. Start again'),
    ALREADY_RATED: L('आप इस सौदे को रेटिंग दे चुके हैं', 'You already rated this deal'),
    EMPTY: L('थोक सूची खाली है', 'Your buying list is empty'),
    SERVER: L('सर्वर में गड़बड़ी हुई। थोड़ी देर में दोबारा कोशिश करें', 'Something broke on the server. Try again shortly'),
    NETWORK: L('सर्वर से संपर्क नहीं हो पाया। इंटरनेट जाँचें', 'Could not reach the server. Check your connection'),
  };
  return m[code];
}

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    // The static (GitHub Pages) build has no server: it runs the same API code in the page.
    const local = globalThis.krishiLocalFetch;
    res = local
      ? await local(`/api${path}`, { method, body: body ? JSON.stringify(body) : undefined })
      : await fetch(`/api${path}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        credentials: 'same-origin',
      });
  } catch {
    const e = { error: 'NETWORK', message: wording('NETWORK', {}) };
    throw e;
  }
  let data = {};
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    data.status = res.status;
    data.localMessage = wording(data.error, data);
    if (data.localMessage) data.message = data.localMessage;
    throw data;
  }
  return data;
}

export const get = (path) => api(path);
export const post = (path, body = {}) => api(path, { method: 'POST', body });
export const patch = (path, body = {}) => api(path, { method: 'PATCH', body });

export function qs(params) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== '' && v != null && v !== false) p.set(k, v === true ? '1' : v);
  const s = p.toString();
  return s ? `?${s}` : '';
}
