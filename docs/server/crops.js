// Crops the app knows about: names, support price, and (from agronomy.js) the
// recommended practice the yield estimator compares against.
import { AGRONOMY } from './agronomy.js';

// Minimum support prices, Rs per quintal, from the CCEA announcements
// (PIB press notes, read from the copies hosted by TNAU).
const KHARIF = {
  season: { hi: 'खरीफ़ विपणन 2026-27', en: 'Kharif marketing 2026-27' },
  source: 'PIB, 13 May 2026',
  url: 'https://agritech.tnau.ac.in/ta/agri_info/pdf/MSP%20Kharif%202026-27%20Press%20Note.pdf',
};
const RABI = {
  season: { hi: 'रबी विपणन 2027-28', en: 'Rabi marketing 2027-28' },
  source: 'PIB, 30 Sep 2026',
  url: 'https://agritech.tnau.ac.in/ta/agri_info/pdf/MSP%20Rabi%202027-28%20Press%20Note.pdf',
};

const BASE = [
  { id: 'wheat', en: 'Wheat', hi: 'गेहूँ', season: 'rabi', msp: { value: 2610, ...RABI } },
  { id: 'paddy', en: 'Paddy', hi: 'धान', season: 'kharif', msp: { value: 2441, ...KHARIF } },
  { id: 'maize', en: 'Maize', hi: 'मक्का', season: 'kharif', msp: { value: 2410, ...KHARIF } },
  { id: 'mustard', en: 'Mustard', hi: 'सरसों', season: 'rabi', msp: { value: 6613, ...RABI } },
  { id: 'gram', en: 'Gram (chana)', hi: 'चना', season: 'rabi', msp: { value: 5958, ...RABI } },
  { id: 'soybean', en: 'Soybean', hi: 'सोयाबीन', season: 'kharif', msp: { value: 5708, ...KHARIF } },
  { id: 'cotton', en: 'Cotton', hi: 'कपास', season: 'kharif', msp: { value: 8267, ...KHARIF } },
  { id: 'groundnut', en: 'Groundnut', hi: 'मूँगफली', season: 'kharif', msp: { value: 7517, ...KHARIF } },
  { id: 'potato', en: 'Potato', hi: 'आलू', season: 'rabi', msp: null },
  { id: 'sugarcane', en: 'Sugarcane', hi: 'गन्ना', season: 'annual', msp: null,
    mspNote: { hi: 'गन्ने का MSP नहीं होता। केंद्र सरकार हर साल इसका FRP (उचित और लाभकारी मूल्य) अलग से घोषित करती है।', en: 'Sugarcane has no MSP. The central government announces a separate FRP (fair and remunerative price) each year.' } },
];

export const CROPS = BASE.map((c) => {
  const a = AGRONOMY[c.id];
  if (!a) throw new Error(`No agronomy data for ${c.id}`);
  return { ...c, agro: a.agro, sources: a.sources, note: a.note || null };
});
export const CROP_IDS = CROPS.map((c) => c.id);

// Standard fertilizer grades and bag sizes sold in India (nutrient % by weight).
export const FERTILIZERS = [
  { id: 'urea', hi: 'यूरिया', en: 'Urea', bagKg: 45, n: 46, p: 0, k: 0 },
  { id: 'dap', hi: 'डीएपी', en: 'DAP', bagKg: 50, n: 18, p: 46, k: 0 },
  { id: 'mop', hi: 'पोटाश (MOP)', en: 'Potash (MOP)', bagKg: 50, n: 0, p: 0, k: 60 },
  { id: 'ssp', hi: 'सुपर (SSP)', en: 'Super (SSP)', bagKg: 50, n: 0, p: 16, k: 0 },
  { id: 'npk', hi: 'NPK 12:32:16', en: 'NPK 12:32:16', bagKg: 50, n: 12, p: 32, k: 16 },
];

export const GRADES = [
  { id: 'A', hi: 'उत्तम (ए ग्रेड)', en: 'Grade A' },
  { id: 'FAQ', hi: 'औसत अच्छी (FAQ)', en: 'Fair average (FAQ)' },
  { id: 'B', hi: 'सामान्य', en: 'Ordinary' },
];
