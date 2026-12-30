// Yield estimate from seed rate, spacing and fertilizer.
//
// estimate = attainable yield under recommended practice
//            x stand factor   (plant population vs the recommended population)
//            x N factor x P factor x K factor   (dose vs the recommended dose)
//            x water factor
//
// The recommended seed rate, spacing, NPK dose and attainable yield per crop come
// from published packages of practices (see server/crops.js for the source of
// each number). The SHAPE of each response curve below is a modelling
// assumption, shown to the person on screen. It is a planning aid, not a
// forecast: weather, variety, pests and soil are not inputs.

export const HA_PER_ACRE = 0.404686;

// Stand: yield rises with plant population up to the recommended stand, then
// falls slowly from crowding. f(d) = d^b * exp(b(1-d)) peaks at 1 when d = 1.
// b is how strongly the crop depends on hitting the stand: tillering and
// branching crops compensate for gaps (small b); single-stalk crops do not.
export function standFactor(d, b) {
  if (!(d > 0)) return 0;
  return Math.pow(d, b) * Math.exp(b * (1 - d));
}

// Nutrients: diminishing returns (Mitscherlich). `zero` is the share of yield
// the soil alone gives with none of that nutrient applied. Scaled so the
// recommended dose gives exactly 1; going over adds almost nothing.
const CURVE = 3;
export function nutrientFactor(doseRatio, zero) {
  const f = (x) => 1 - (1 - zero) * Math.exp(-CURVE * x);
  return f(Math.max(0, doseRatio)) / f(1);
}

// Too much nitrogen in cereals means lodging and late maturity.
export function excessNPenalty(doseRatio, lodges) {
  if (!lodges || doseRatio <= 1.5) return 1;
  return Math.max(0.75, 1 - 0.2 * (doseRatio - 1.5));
}

export const WATER = { irrigated: 1, limited: 0.8, rainfed: 0.62 };

/**
 * @param crop   one entry of CROPS (needs crop.agro)
 * @param input  { areaHa, seedPerHa, rowCm, plantCm, n, p, k (kg/ha), water }
 */
export function estimateYield(crop, input) {
  const a = crop.agro;
  const seedRatio = input.seedPerHa / a.seed.rec;

  // Plant population relative to the recommended stand.
  let density;
  let seedLimited = false;
  let rowFactor = 1;
  if (a.standBy === 'spacing' && a.spacing.plant) {
    const recArea = a.spacing.row * a.spacing.plant;
    const area = input.rowCm * input.plantCm;
    density = recArea / area;
    // You cannot have more plants than the seed you sowed.
    if (seedRatio < density) {
      density = seedRatio;
      seedLimited = true;
    }
  } else {
    density = seedRatio;
    // Same seed in much wider or narrower rows uses the ground less evenly.
    const off = Math.abs(Math.log(input.rowCm / a.spacing.row));
    rowFactor = Math.max(0.85, 1 - 0.15 * off);
  }

  const stand = standFactor(density, a.standSensitivity) * rowFactor;
  const nRatio = input.n / a.npk.n;
  const pRatio = input.p / a.npk.p;
  const kRatio = a.npk.k > 0 ? input.k / a.npk.k : 1;
  const fN = nutrientFactor(nRatio, a.soilSupply.n) * excessNPenalty(nRatio, a.lodges);
  const fP = nutrientFactor(pRatio, a.soilSupply.p);
  const fK = a.npk.k > 0 ? nutrientFactor(kRatio, a.soilSupply.k) : 1;
  const water = WATER[input.water] ?? 1;

  const perHa = a.yield.good * stand * fN * fP * fK * water;

  // The further the inputs are from recommended practice, the less sure the estimate.
  const distance = Math.abs(1 - stand) + Math.abs(1 - fN) + Math.abs(1 - fP) + Math.abs(1 - fK) + (1 - water) * 0.5;
  const spread = Math.min(0.3, 0.12 + distance * 0.2);

  const factors = [
    { id: 'stand', value: stand, ratio: density, seedLimited },
    { id: 'n', value: fN, ratio: nRatio, excess: a.lodges && nRatio > 1.5 },
    { id: 'p', value: fP, ratio: pRatio },
    { id: 'k', value: fK, ratio: kRatio },
    { id: 'water', value: water },
  ];
  const limiting = factors.filter((f) => f.value < 0.97).sort((x, y) => x.value - y.value)[0] || null;

  return {
    perHa,
    perAcre: perHa * HA_PER_ACRE,
    total: perHa * input.areaHa,
    lowTotal: perHa * (1 - spread) * input.areaHa,
    highTotal: perHa * (1 + spread * 0.6) * input.areaHa,
    spread,
    potentialPerHa: a.yield.good,
    averagePerHa: a.yield.avg,
    factors,
    limiting,
    // What fixing the weakest factor alone would add.
    gainIfFixed: limiting ? (perHa / limiting.value - perHa) * input.areaHa : 0,
    density,
    seedRatio,
  };
}

/** Bags per acre of each product -> kg/ha of N, P2O5, K2O. */
export function nutrientsFromBags(bagsPerAcre, fertilizers) {
  let n = 0, p = 0, k = 0;
  for (const f of fertilizers) {
    const kgPerHa = ((Number(bagsPerAcre[f.id]) || 0) * f.bagKg) / HA_PER_ACRE;
    n += (kgPerHa * f.n) / 100;
    p += (kgPerHa * f.p) / 100;
    k += (kgPerHa * f.k) / 100;
  }
  return { n, p, k };
}

/** The bag counts per acre that would meet the recommended NPK dose (DAP first for P, MOP for K, urea for the rest of N). */
export function recommendedBags(crop, fertilizers) {
  const by = Object.fromEntries(fertilizers.map((f) => [f.id, f]));
  const { n, p, k } = crop.agro.npk;
  const dapKg = p / (by.dap.p / 100);
  const mopKg = k / (by.mop.k / 100);
  const ureaKg = Math.max(0, n - (dapKg * by.dap.n) / 100) / (by.urea.n / 100);
  const perAcre = (kgHa, f) => Math.round(((kgHa * HA_PER_ACRE) / f.bagKg) * 2) / 2;
  return { urea: perAcre(ureaKg, by.urea), dap: perAcre(dapKg, by.dap), mop: perAcre(mopKg, by.mop) };
}
