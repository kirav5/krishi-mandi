// Recommended practice per crop, used by the yield estimator.
//
// SOURCED (from the pages listed under each crop, read in December 2026):
//   seed.rec/min/max, spacing, npk, yield.avg, yield.good, durationDays.
//   All per hectare. Yields are in quintal per hectare (1 q = 100 kg); figures
//   the sources give per acre or in tonnes were converted (1 acre = 0.4047 ha).
//
// NOT SOURCED (modelling assumptions of this app, shown to the person as such):
//   standBy          whether plant stand is set by spacing or by seed rate
//   standSensitivity how much yield depends on hitting the recommended stand
//   soilSupply       share of yield the soil alone gives with none of a nutrient
//   lodges           whether heavy excess nitrogen is penalised (cereals)
//
// Recommendations differ by state and soil. Where a university's own yield
// figures were used, its own dose was used with them so the two belong together.

const PAU_KHARIF = 'https://www.pau.edu/content/ccil/pf/pp_kharif.pdf';
const PAU_RABI = 'https://www.pau.edu/content/ccil/pf/pp_rabi.pdf';
const ECON_SURVEY = 'https://indiabudget.gov.in/economicsurvey/doc/stat/tab117.pdf';
const RBI_T22 = 'https://www.rbi.org.in/scripts/PublicationsView.aspx?id=23196';

const src = (hi, en, url) => ({ what: { hi, en }, url });
const NATIONAL = src('देश की औसत उपज 2023-24', 'National average yield 2023-24', ECON_SURVEY);

export const AGRONOMY = {
  wheat: {
    agro: {
      seed: { rec: 100, min: 75, max: 125, unit: 'kg' },
      spacing: { row: 20, plant: null },
      standBy: 'seed', standSensitivity: 0.45,
      npk: { n: 150, p: 60, k: 40 },
      soilSupply: { n: 0.45, p: 0.8, k: 0.9 }, lodges: true,
      yield: { avg: 36.15, good: 57 },
      durationDays: [148, 158],
    },
    sources: [
      src('बीज दर, दूरी, NPK', 'Seed rate, spacing, NPK', 'https://en.vikaspedia.in/viewcontent/agriculture/crop-production/package-of-practices/cereals-and-millets/wheat?lgn=en'),
      src('अच्छी खेती की उपज, अवधि', 'Yield under good practice, duration', PAU_RABI),
      NATIONAL,
    ],
    note: {
      hi: 'सिंचित, समय पर बोए गेहूँ के लिए। NPK 150:60:40 उत्तर-पश्चिमी और उत्तर-पूर्वी मैदानों की सिफ़ारिश है; मध्य और प्रायद्वीपीय भारत में 120:60:40। अच्छी खेती की उपज पंजाब (PAU) की किस्मों का औसत है।',
      en: 'For irrigated, timely-sown wheat. NPK 150:60:40 is the recommendation for the north-western and north-eastern plains; central and peninsular India use 120:60:40. Good-practice yield is the average of Punjab (PAU) varieties.',
    },
  },

  paddy: {
    agro: {
      seed: { rec: 20, min: 20, max: 60, unit: 'kg', note: { hi: 'यह नर्सरी में डाले जाने वाले बीज की मात्रा है', en: 'This is the seed sown in the nursery' } },
      spacing: { row: 20, plant: 15 },
      standBy: 'spacing', standSensitivity: 0.45,
      npk: { n: 104, p: 30, k: 30 },
      soilSupply: { n: 0.45, p: 0.9, k: 0.9 }, lodges: true,
      // The national figure is published for rice, not paddy, so it is not comparable here.
      yield: { avg: null, good: 76 },
      durationDays: [118, 152],
    },
    sources: [
      src('बीज, दूरी, NPK, उपज, अवधि', 'Seed, spacing, NPK, yield, duration', PAU_KHARIF),
      src('तमिलनाडु की सिफ़ारिश', 'Tamil Nadu recommendation', 'https://agritech.tnau.ac.in/agriculture/agri_cropproduction_cereals_rice_tranpudlow_mainfield_nutrient_mgmt_inorganic.html'),
    ],
    note: {
      hi: 'रोपाई वाले धान के लिए; उपज धान (छिलके सहित) में है। सिफ़ारिश और उपज पंजाब (PAU) की हैं: 20 x 15 सेमी, एक जगह 2 पौध, NPK 104:30:30। तमिलनाडु (TNAU) में मध्यम और लंबी अवधि की किस्मों के लिए 150:50:50 की सिफ़ारिश है। देश का औसत चावल में छपता है, इसलिए यहाँ नहीं दिखाया गया।',
      en: 'For transplanted paddy; yield is in paddy (unhusked). Practice and yield are Punjab’s (PAU): 20 x 15 cm, 2 seedlings per hill, NPK 104:30:30. Tamil Nadu (TNAU) recommends 150:50:50 for medium and long-duration varieties. The national average is published as rice, so it is not shown here.',
    },
  },

  maize: {
    agro: {
      seed: { rec: 24.7, min: 20, max: 25, unit: 'kg' },
      spacing: { row: 60, plant: 20 },
      standBy: 'spacing', standSensitivity: 1.0,
      npk: { n: 124, p: 59, k: 30 },
      soilSupply: { n: 0.45, p: 0.8, k: 0.96 }, lodges: false,
      yield: { avg: 33.21, good: 60.5 },
      durationDays: [95, 99],
    },
    sources: [
      src('बीज, दूरी, NPK, उपज, अवधि', 'Seed, spacing, NPK, yield, duration', PAU_KHARIF),
      src('तमिलनाडु की सिफ़ारिश', 'Tamil Nadu recommendation', 'https://agritech.tnau.ac.in/CropProduction/Millets/millets_maize.html'),
      NATIONAL,
    ],
    note: {
      hi: 'खरीफ़ हाइब्रिड मक्का, पंजाब (PAU) की सिफ़ारिश: 60 x 20 सेमी, लगभग 33,000 पौधे प्रति एकड़। पोटाश तभी जब मिट्टी की जाँच में कमी हो। तमिलनाडु (TNAU): 60 x 25 सेमी, NPK 135:62.5:50।',
      en: 'Kharif hybrid maize, Punjab (PAU) recommendation: 60 x 20 cm, about 33,000 plants per acre. Potash only if a soil test shows it is low. Tamil Nadu (TNAU): 60 x 25 cm, NPK 135:62.5:50.',
    },
  },

  mustard: {
    agro: {
      seed: { rec: 4.35, min: 3.7, max: 5, unit: 'kg' },
      spacing: { row: 30, plant: 10 },
      standBy: 'spacing', standSensitivity: 0.4,
      npk: { n: 99, p: 30, k: 15 },
      soilSupply: { n: 0.5, p: 0.85, k: 0.96 }, lodges: false,
      yield: { avg: 14.43, good: 20.75 },
      durationDays: [140, 152],
    },
    sources: [
      src('बीज, कतार, NPK, उपज, अवधि', 'Seed, rows, NPK, yield, duration', PAU_RABI),
      src('पौधे की दूरी, बीज दर', 'Plant spacing, seed rate', 'https://www.rpcau.ac.in/wp-content/uploads/2024/02/Rai-Toria-Yellow-sarson-%E0%A4%B0%E0%A4%BE%E0%A4%88-%E0%A4%A4%E0%A5%8B%E0%A4%B0%E0%A4%BF%E0%A4%AF%E0%A4%BE-%E0%A4%AA%E0%A5%80%E0%A4%B2%E0%A5%80-%E0%A4%B8%E0%A4%B0%E0%A4%B8%E0%A5%8B%E0%A4%82.pdf'),
      NATIONAL,
    ],
    note: {
      hi: 'सिंचित राया/सरसों। बीज दर 3.7 (PAU) से 5 किलो/हेक्टेयर (RPCAU, बिहार); बुवाई के बाद छँटाई करके पौधे 10 सेमी पर रखें। NPK और उपज पंजाब (PAU) की हैं; पोटाश सिर्फ़ कमी वाली मिट्टी में। राजस्थान और हरियाणा की सिफ़ारिश अलग हो सकती है।',
      en: 'Irrigated raya/mustard. Seed rate 3.7 (PAU) to 5 kg/ha (RPCAU, Bihar); thin after sowing to keep plants 10 cm apart. NPK and yield are Punjab’s (PAU); potash only on deficient soils. Rajasthan and Haryana recommendations may differ.',
    },
  },

  gram: {
    agro: {
      seed: { rec: 40, min: 37, max: 44, unit: 'kg', note: { hi: 'मोटे दाने और काबुली किस्मों में ज़्यादा बीज लगता है (59 से 91 किलो/हेक्टेयर)', en: 'Bold-seeded and kabuli types need more seed (59 to 91 kg/ha)' } },
      spacing: { row: 30, plant: 10 },
      standBy: 'spacing', standSensitivity: 0.45,
      npk: { n: 18, p: 55, k: 18 },
      soilSupply: { n: 0.92, p: 0.7, k: 0.96 }, lodges: false,
      yield: { avg: 12.24, good: 17.5 },
      durationDays: [153, 170],
    },
    sources: [
      src('बीज, दूरी, NPK, उपज', 'Seed, spacing, NPK, yield', 'https://en.vikaspedia.in/viewcontent/agriculture/crop-production/package-of-practices/pulses/chick-pea?lgn=en'),
      src('किस्म के अनुसार बीज, अवधि', 'Seed by variety, duration', PAU_RABI),
      NATIONAL,
    ],
    note: {
      hi: 'देसी चना। NPK सीमाओं का मध्य है: N 15-20, P 50-60, K 17-20 (पोटाश सिर्फ़ कमी वाली मिट्टी में)। चना अपनी नाइट्रोजन खुद बनाता है, इसलिए N कम लगता है। अवधि पंजाब की किस्मों की है; मध्य भारत में फसल जल्दी पकती है।',
      en: 'Desi gram. NPK is the middle of the ranges: N 15-20, P 50-60, K 17-20 (potash only on deficient soils). Gram fixes its own nitrogen, so it needs little N. Duration is for Punjab varieties; the crop matures sooner in central India.',
    },
  },

  soybean: {
    agro: {
      seed: { rec: 65, min: 55, max: 80, unit: 'kg' },
      spacing: { row: 45, plant: 5 },
      standBy: 'spacing', standSensitivity: 0.5,
      npk: { n: 25, p: 60, k: 40 },
      soilSupply: { n: 0.92, p: 0.7, k: 0.9 }, lodges: false,
      yield: { avg: 9.85, good: 16.5 },
      durationDays: [139, 144],
    },
    sources: [
      src('बीज, दूरी, NPK (ICAR-IISR)', 'Seed, spacing, NPK (ICAR-IISR)', 'https://en.vikaspedia.in/viewcontent/agriculture/crop-production/package-of-practices/oilseeds/a-comprehensive-guide-to-soybean-cultivation?lgn=en'),
      src('अच्छी खेती की उपज, अवधि', 'Yield under good practice, duration', PAU_KHARIF),
      src('देश की औसत उपज 2023-24', 'National average yield 2023-24', RBI_T22),
    ],
    note: {
      hi: 'बीज, दूरी और NPK (25:60:40, साथ में 20 किलो गंधक) मध्य क्षेत्र की सिफ़ारिश है। अच्छी खेती की उपज और अवधि पंजाब (PAU) की किस्मों की है, क्योंकि मध्य भारत का पक्का आँकड़ा नहीं मिला। ज़्यादा बीज से फसल घनी होकर गिरती है।',
      en: 'Seed, spacing and NPK (25:60:40, plus 20 kg sulphur) are the central-zone recommendation. Good-practice yield and duration are from Punjab (PAU) varieties, because no confirmed central-India figure was found. Too much seed makes a dense crop that lodges.',
    },
  },

  cotton: {
    agro: {
      seed: { rec: 4.94, min: 4.2, max: 5.26, unit: 'packets', note: { hi: '475 ग्राम का पैकेट, जिसमें रिफ्यूज बीज मिला हो', en: '475 g packets with refuge seed already mixed in' } },
      spacing: { row: 90, plant: 60 },
      standBy: 'spacing', standSensitivity: 0.35,
      npk: { n: 120, p: 60, k: 60 },
      soilSupply: { n: 0.55, p: 0.8, k: 0.85 }, lodges: false,
      // The national figure is published for lint, not seed cotton, so it is not comparable here.
      yield: { avg: null, good: 30 },
      durationDays: [150, 165],
    },
    sources: [
      src('दूरी, NPK, उपज लक्ष्य (MPKV)', 'Spacing, NPK, yield targets (MPKV)', 'https://mpkv.ac.in/Uploads/Research/10.%20Cotton_20200110053832.pdf'),
      src('बीज के पैकेट, अवधि', 'Seed packets, duration', PAU_KHARIF),
    ],
    note: {
      hi: 'Bt हाइब्रिड कपास; उपज कच्चे कपास (बिना ओटे) में है। दूरी 90 x 60 सेमी और NPK 120:60:60 महाराष्ट्र (MPKV) की सिफ़ारिश है। MPKV का उपज लक्ष्य 30 से 45 क्विंटल/हेक्टेयर है; यहाँ निचला सिरा 30 लिया गया है। पंजाब (PAU) में Bt किस्मों का औसत लगभग 25 है। देश का औसत रुई में छपता है, इसलिए नहीं दिखाया गया।',
      en: 'Bt hybrid cotton; yield is seed cotton (unginned). Spacing 90 x 60 cm and NPK 120:60:60 are Maharashtra’s (MPKV) recommendation. MPKV’s yield target is 30 to 45 q/ha; the lower end, 30, is used here. Punjab (PAU) Bt varieties average about 25. The national average is published as lint, so it is not shown.',
    },
  },

  groundnut: {
    agro: {
      seed: { rec: 125, min: 75, max: 125, unit: 'kg', note: { hi: 'यह दाने (गिरी) का वज़न है; फैलने वाली किस्मों में 75 किलो/हेक्टेयर', en: 'This is the weight of kernels; spreading types need 75 kg/ha' } },
      spacing: { row: 30, plant: 10 },
      standBy: 'spacing', standSensitivity: 0.6,
      npk: { n: 20, p: 40, k: 40 },
      soilSupply: { n: 0.92, p: 0.75, k: 0.85 }, lodges: false,
      yield: { avg: 21.79, good: 30 },
      durationDays: [95, 110],
    },
    sources: [
      src('बीज, दूरी, NPK, उपज, अवधि', 'Seed, spacing, NPK, yield, duration', 'https://en.vikaspedia.in/viewcontent/agriculture/crop-production/package-of-practices/oilseeds/groundnut-package-and-practices?lgn=en'),
      src('तमिलनाडु की सिफ़ारिश', 'Tamil Nadu recommendation', 'https://agritech.tnau.ac.in/CropProduction/Oilseeds/oilseeds_groundnut01.html'),
      NATIONAL,
    ],
    note: {
      hi: 'खरीफ़ मूँगफली; उपज फली में है। गुच्छेदार किस्म 30 x 10 सेमी, फैलने वाली 30 x 15 सेमी। NPK 20:40:40 के साथ 20 किलो गंधक; सुपर न डालें तो लगभग 250 किलो/हेक्टेयर जिप्सम। अच्छी खेती में गुच्छेदार 15-20 और फैलने वाली 20-30 क्विंटल/हेक्टेयर देती है; यहाँ ऊपरी सीमा 30 ली गई है।',
      en: 'Kharif groundnut; yield is in pods. Bunch types 30 x 10 cm, spreading types 30 x 15 cm. NPK 20:40:40 plus 20 kg sulphur; about 250 kg/ha gypsum if no single superphosphate is used. Good practice gives 15-20 q/ha for bunch and 20-30 for spreading types; the upper end, 30, is used here.',
    },
  },

  potato: {
    agro: {
      seed: { rec: 25, min: 15, max: 25, unit: 'q', note: { hi: '30-40 ग्राम के बीज कंद', en: 'Seed tubers of 30-40 g each' } },
      spacing: { row: 60, plant: 20 },
      standBy: 'spacing', standSensitivity: 0.8,
      npk: { n: 210, p: 75, k: 108 },
      soilSupply: { n: 0.5, p: 0.75, k: 0.75 }, lodges: false,
      yield: { avg: 240, good: 300 },
      durationDays: [75, 120],
    },
    sources: [
      src('बीज, दूरी, NPK, उपज, अवधि (NHB)', 'Seed, spacing, NPK, yield, duration (NHB)', 'https://en.vikaspedia.in/viewcontent/agriculture/crop-production/package-of-practices/vegetables-1/potato?lgn=en'),
      src('खाद की मात्रा (NHB)', 'Fertilizer doses (NHB)', 'https://nhb.gov.in/pdf/vegetable/potato/pot007.pdf'),
      NATIONAL,
    ],
    note: {
      hi: 'गंगा के मैदानों की जलोढ़ मिट्टी के लिए। NPK सीमाओं का मध्य है: N 180-240, P 60-90, K 85-130। पहाड़ों और काली मिट्टी में मात्रा कम है। पछेती किस्मों की औसत उपज लगभग 300 और अगेती की 200 क्विंटल/हेक्टेयर बताई गई है।',
      en: 'For alluvial soils of the Indo-Gangetic plains. NPK is the middle of the ranges: N 180-240, P 60-90, K 85-130. Hills and black soils need less. Late varieties average about 300 q/ha and early ones about 200.',
    },
  },

  sugarcane: {
    agro: {
      seed: { rec: 49400, min: 49400, max: 49400, unit: 'setts', note: { hi: 'तीन आँख वाले टुकड़े; वज़न में 30-35 क्विंटल बीज गन्ना प्रति एकड़', en: 'Three-budded setts; by weight 30-35 quintal of seed cane per acre' } },
      spacing: { row: 75, plant: null },
      standBy: 'seed', standSensitivity: 0.5,
      npk: { n: 148, p: 30, k: 74 },
      soilSupply: { n: 0.5, p: 0.95, k: 0.95 }, lodges: false,
      yield: { avg: 790, good: 900 },
      durationDays: [300, 365],
    },
    sources: [
      src('टुकड़े, कतार, NPK, उपज', 'Setts, rows, NPK, yield', PAU_KHARIF),
      src('तमिलनाडु की सिफ़ारिश, अवधि', 'Tamil Nadu recommendation, duration', 'https://agritech.tnau.ac.in/CropProduction/Sugarcrops/sugarcrops_sugarcane.html'),
      NATIONAL,
    ],
    note: {
      hi: 'पौधा फसल, पंजाब (PAU) की सिफ़ारिश: कतार 75 सेमी, N 148 किलो/हेक्टेयर; फॉस्फोरस और पोटाश तभी जब मिट्टी में कमी हो। अच्छी खेती की उपज PAU की किस्मों (750-1,050 क्विंटल/हेक्टेयर) का मध्य है। तमिलनाडु (TNAU) में मात्रा बहुत ज़्यादा है: 275:62.5:112.5; वहाँ यह अनुमान कम बैठेगा।',
      en: 'Plant crop, Punjab (PAU) recommendation: rows 75 cm, N 148 kg/ha; phosphorus and potash only where the soil is low. Good-practice yield is the middle of PAU varieties (750-1,050 q/ha). Tamil Nadu (TNAU) uses far higher doses, 275:62.5:112.5, so this estimate will read low there.',
    },
  },
};
