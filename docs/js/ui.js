// Small rendering helpers. Every interpolated value is escaped unless it is
// itself the result of html`` (or raw()).

class Raw {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}
export const raw = (s) => new Raw(String(s ?? ''));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function part(v) {
  if (v === null || v === undefined || v === false) return '';
  if (v === true) return 'true';
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(part).join('');
  return esc(v);
}
export function html(strings, ...vals) {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) out += part(vals[i]) + strings[i + 1];
  return new Raw(out);
}

// ---- language ----
// A link can pick the language: add ?lang=en (or ?lang=hi) to the address.
const linkLang = new URLSearchParams(location.search).get('lang');
if (linkLang === 'en' || linkLang === 'hi') localStorage.setItem('krishi_lang', linkLang);
let lang = localStorage.getItem('krishi_lang') || 'hi';
export const getLang = () => lang;
export function setLang(l) {
  lang = l === 'en' ? 'en' : 'hi';
  localStorage.setItem('krishi_lang', lang);
  document.documentElement.lang = lang;
}
/** Pick the Hindi or English wording. */
export const L = (hi, en) => (lang === 'en' ? en : hi);

// ---- formatting ----
const nf0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
export const n0 = (v) => nf0.format(Math.round(Number(v) || 0));
export const n1 = (v) => nf1.format(Number(v) || 0);
export const rupee = (v) => `₹${n0(v)}`;
export const qtl = (v) => `${n1(v)} ${L('क्विंटल', 'qtl')}`;
export const perQ = (v) => `${rupee(v)}${L('/क्विंटल', '/qtl')}`;

export function fmtDate(iso, withYear = false) {
  if (!iso) return '';
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso.replace(' ', 'T') + 'Z');
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-IN' : 'hi-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) }).format(d);
}
/** Today's date where the person is (not the UTC date, which is a day behind in India until 05:30). */
export function todayIso() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function daysFromNow(iso) {
  return Math.round((new Date(`${iso}T00:00:00`) - new Date(`${todayIso()}T00:00:00`)) / 86400000);
}

// ---- toast ----
let toastTimer;
export function toast(message, kind = 'ok') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.dataset.kind = kind;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3800);
}

// ---- bottom sheet / dialog ----
export function openSheet(title, bodyHtml, onMount) {
  const dlg = document.getElementById('sheet');
  dlg.innerHTML = html`
    <form method="dialog" class="sheet-head">
      <h2 id="sheet-title">${title}</h2>
      <button class="icon-btn" value="close" aria-label="${L('बंद करें', 'Close')}">✕</button>
    </form>
    <div class="sheet-body">${bodyHtml}</div>`.toString();
  dlg.setAttribute('aria-labelledby', 'sheet-title');
  if (!dlg.open) dlg.showModal();
  onMount?.(dlg.querySelector('.sheet-body'), () => dlg.close());
  return dlg;
}
export const closeSheet = () => document.getElementById('sheet').close();

// ---- forms ----
export function formData(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') {
      if (el.dataset.multi) (out[el.name] ||= []), el.checked && out[el.name].push(el.value);
      else out[el.name] = el.checked;
    } else if (el.type === 'radio') {
      if (el.checked) out[el.name] = el.value;
    } else out[el.name] = el.value.trim();
  }
  return out;
}

/** Show a server validation error next to its field, or as a toast. */
export function showFormError(form, err, messages = {}) {
  form.querySelectorAll('.field-error, .form-error').forEach((e) => e.remove());
  form.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
  // A specific server reason (e.g. 'only 45 quintal left') beats the generic wording for the field.
  const text = messages[err.error] || (err.error === 'INVALID_FIELD' && messages[err.field]) || err.localMessage || messages[err.field] || err.message;
  const input = err.field && form.elements[err.field];
  const el = input && (input.length && !input.tagName ? input[0] : input);
  if (el && el.closest) {
    el.setAttribute('aria-invalid', 'true');
    const p = document.createElement('p');
    p.className = 'field-error';
    p.textContent = text;
    (el.closest('.field') || el.parentElement).append(p);
    el.focus?.();
  } else {
    // Not tied to one field. Shown in the form itself: a toast would sit underneath an open sheet.
    const box = document.createElement('div');
    box.className = 'notice bad form-error';
    box.setAttribute('role', 'alert');
    const p = document.createElement('p');
    p.textContent = text;
    box.append(p);
    const submit = form.querySelector('button.btn:not([type=button])') || form.lastElementChild;
    submit.before(box);
    box.scrollIntoView({ block: 'nearest' });
  }
}

export async function withBusy(button, fn) {
  if (button.disabled) return;
  button.disabled = true;
  button.dataset.busy = '1';
  try {
    return await fn();
  } finally {
    button.disabled = false;
    delete button.dataset.busy;
  }
}
