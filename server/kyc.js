// Identity verification behind one small provider interface.
//
// The step sequence mirrors an OAuth 2.0 authorization-code flow, the way a
// document-locker service such as DigiLocker works for a requester app:
//
//   begin()     -> the app gets a `state` and a place to send the person for consent
//   authorize() -> (provider side) the person allows or denies; a one-time `code` comes back
//   finish()    -> the app's server exchanges the code and reads the identity + documents
//
// Today only `mock` is wired. It issues clearly-marked demo documents and never
// asks for, receives or stores a real ID number. To go live, implement the same
// three functions in `digilocker` (authorize URL + PKCE, token exchange, then the
// user-details and issued-documents calls) and set KYC_PROVIDER=digilocker.

import { randomBytes, createHash } from 'node:crypto';

const codes = new Map(); // code -> { state, allow, expires }

function demoDigits(seed, n) {
  const h = createHash('sha256').update(String(seed)).digest('hex');
  let out = '';
  for (let i = 0; out.length < n; i++) out += parseInt(h.slice(i * 2, i * 2 + 2), 16) % 10;
  return out;
}

function mockDocuments(user) {
  const last4 = demoDigits('id' + user.phone, 4);
  const identity = {
    type: 'identity',
    number: `XXXX XXXX ${last4}`,
    name: user.name,
    yearOfBirth: 1960 + (Number(demoDigits('y' + user.phone, 2)) % 40),
    issuer: 'demo',
  };
  if (user.role === 'farmer') {
    return [
      identity,
      {
        type: 'farmer_id',
        number: `FR-DEMO-${demoDigits('f' + user.phone, 6)}`,
        name: user.name,
        issuer: 'demo',
      },
      {
        type: 'land_record',
        number: `DEMO/${demoDigits('k' + user.phone, 3)}/${demoDigits('s' + user.phone, 2)}`,
        name: user.name,
        place: [user.village, user.district, user.state].filter(Boolean).join(', '),
        areaAcres: user.land_acres || null,
        issuer: 'demo',
      },
    ];
  }
  return [
    identity,
    {
      type: 'gst',
      number: `DEMO-GST-${demoDigits('g' + user.phone, 6)}`,
      name: user.firm_name || user.name,
      issuer: 'demo',
    },
    {
      type: 'trade_licence',
      number: `DEMO-APMC-${demoDigits('l' + user.phone, 5)}`,
      name: user.firm_name || user.name,
      place: `${user.district}, ${user.state}`,
      issuer: 'demo',
    },
  ];
}

const mock = {
  id: 'mock',
  isDemo: true,
  begin({ user, state }) {
    return {
      state,
      // A real provider returns its own https authorize URL here.
      authorizeUrl: `#/kyc/consent/${state}`,
      documents: mockDocuments(user),
    };
  },
  authorize({ state, allow }) {
    const code = randomBytes(12).toString('hex');
    codes.set(code, { state, allow: !!allow, expires: Date.now() + 5 * 60_000 });
    return { code };
  },
  finish({ user, state, code }) {
    const rec = codes.get(code);
    codes.delete(code);
    if (!rec || rec.state !== state || rec.expires < Date.now()) {
      return { verified: false, reason: 'CODE_INVALID' };
    }
    if (!rec.allow) return { verified: false, reason: 'CONSENT_DENIED' };
    const documents = mockDocuments(user);
    return {
      verified: true,
      identity: { name: documents[0].name, yearOfBirth: documents[0].yearOfBirth, maskedId: documents[0].number },
      documents: documents.map(({ type, number, place, areaAcres }) => ({ type, number, place, areaAcres })),
    };
  },
};

const digilocker = {
  id: 'digilocker',
  isDemo: false,
  begin() {
    throw new Error('DigiLocker provider is not configured yet. Needs partner client id, secret and redirect URI.');
  },
  authorize() {
    throw new Error('Consent happens on the provider site, not in this app.');
  },
  finish() {
    throw new Error('DigiLocker provider is not configured yet.');
  },
};

const providers = { mock, digilocker };

/** The stored record for an account verified through the mock (used for demo data). */
export function demoRecord(user) {
  const documents = mockDocuments(user);
  return {
    provider: 'mock',
    identity: { name: documents[0].name, yearOfBirth: documents[0].yearOfBirth, maskedId: documents[0].number },
    documents: documents.map(({ type, number, place, areaAcres }) => ({ type, number, place, areaAcres })),
  };
}

export function kycProvider() {
  return providers[process.env.KYC_PROVIDER || 'mock'] || mock;
}

export function newState() {
  return randomBytes(16).toString('hex');
}

// Names from a document rarely match a typed name character for character.
export function namesMatch(a, b) {
  const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{M} ]/gu, '').split(/\s+/).filter(Boolean).sort().join(' ');
  return norm(a) === norm(b);
}
