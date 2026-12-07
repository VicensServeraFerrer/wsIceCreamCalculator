// =============================================================================
//  Analizador de recetas (balanceo)
// -----------------------------------------------------------------------------
//  Recibe una lista de líneas { ingredient, quantity (g) } y devuelve:
//    - composición de la mezcla (azúcares, MG, LPD, otros sólidos, ST, agua…)
//    - PAC y POD por kg
//    - comparación con el perfil objetivo (min / objetivo / max)
//    - nota global de balanceo (0-100)
//    - temperatura de servicio ideal para el PAC obtenido
//    - diagnóstico con sugerencias de corrección
//    - coste, energía estimada y alérgenos
//  Es una función pura: no toca la base de datos, por lo que se usa tanto al
//  guardar como en el balanceo interactivo y en los tests.
// =============================================================================
import { COEF, PARAMETERS, THRESHOLDS, ENERGY } from './constants.js';
import { pacTargetForTemperature, temperatureForPAC, clampTemperature } from './serving.js';
import { maxAlcoholicQuantity } from './ingredient.js';

const n = v => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? 0 : Number(v));
const r = (v, d = 2) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);

/** Completa campos derivados que pueden faltar en ingredientes antiguos. */
export function normalizeIngredient(ing = {}) {
    const ST = n(ing.ST);
    const MG = n(ing.MG);
    const LPD = n(ing.LPD);
    const sugars = n(ing.percentsugar);
    const alcohol = ing.alcohol !== null && ing.alcohol !== undefined ? n(ing.alcohol) : n(ing.grade) * COEF.ETHANOL_DENSITY;
    return {
        ...ing,
        ST, MG, LPD,
        MGV: n(ing.MGV),
        percentsugar: sugars,
        lactose: ing.lactose !== null && ing.lactose !== undefined ? n(ing.lactose) : LPD * COEF.LACTOSE_IN_LPD,
        otherSolids: ing.otherSolids !== null && ing.otherSolids !== undefined ? n(ing.otherSolids) : Math.max(0, ST - sugars - MG - LPD),
        alcohol,
        water: ing.water !== null && ing.water !== undefined ? n(ing.water) : Math.max(0, 100 - ST - alcohol),
        PAC: n(ing.PAC),
        POD: n(ing.POD),
        percentCocoa: n(ing.percentCocoa),
        percentsalt: n(ing.percentsalt),
        grade: n(ing.grade),
    };
}

/**
 * Coeficientes de cada parámetro por gramo de ingrediente.
 * Para los % : gramos del componente por gramo de ingrediente.
 * Para PAC/POD: puntos por gramo (se normalizan después a puntos por kg).
 */
export function coefficients(ing) {
    const i = normalizeIngredient(ing);
    return {
        sugars: i.percentsugar / 100,
        fat: i.MG / 100,
        lpd: i.LPD / 100,
        otherSolids: i.otherSolids / 100,
        totalSolids: i.ST / 100,
        pod: i.POD / 100,
        pac: i.PAC / 100,
        cocoa: i.percentCocoa / 100,
        // auxiliares
        water: i.water / 100,
        alcohol: i.alcohol / 100,
        lactose: i.lactose / 100,
        salt: i.percentsalt / 100,
    };
}

/** Convierte un total (en gramos o puntos) a la unidad del parámetro. */
export function toUnit(key, total, mass) {
    if (!mass) return 0;
    const unit = PARAMETERS.find(p => p.key === key)?.unit;
    return unit === 'pts' ? (total * 1000) / mass : (total * 100) / mass;
}

/** Resuelve los objetivos: perfil + PAC derivado de la temperatura. */
export function resolveTargets(profile = {}, servingTemperature = -11) {
    const targets = {};
    for (const p of PARAMETERS) {
        const t = profile?.targets?.[p.key];
        if (t && (Number.isFinite(Number(t.min)) || Number.isFinite(Number(t.max)) || Number.isFinite(Number(t.target)))) {
            const min = Number.isFinite(Number(t.min)) && t.min !== null && t.min !== '' ? Number(t.min) : null;
            const max = Number.isFinite(Number(t.max)) && t.max !== null && t.max !== '' ? Number(t.max) : null;
            let target = Number.isFinite(Number(t.target)) && t.target !== null && t.target !== '' ? Number(t.target) : null;
            if (target === null && min !== null && max !== null) target = (min + max) / 2;
            targets[p.key] = { min, target, max };
        }
    }
    if (!targets.pac) {
        const { min, target, max } = pacTargetForTemperature(servingTemperature);
        targets.pac = { min, target, max, fromTemperature: true };
    }
    return targets;
}

const WEIGHTS = { pac: 2, pod: 1.5, totalSolids: 1.5, sugars: 1, fat: 1, lpd: 1, otherSolids: 0.6, cocoa: 0.8 };

function scoreParameter(value, t) {
    const { min, max } = t;
    const target = t.target ?? ((min ?? value) + (max ?? value)) / 2;
    const half = Math.max(((max ?? target) - (min ?? target)) / 2, Math.abs(target) * 0.05, 0.5);
    if ((min === null || value >= min - 1e-9) && (max === null || value <= max + 1e-9)) {
        return Math.max(70, 100 - (30 * Math.abs(value - target)) / half);
    }
    const out = min !== null && value < min ? min - value : value - max;
    return Math.max(0, 70 - (70 * out) / half);
}

/**
 * Analiza una receta.
 * @param {object} opts
 * @param {Array<{ingredient: object, quantity: number}>} opts.lines
 * @param {object} [opts.profile]  { targets: { key: {min,target,max} } }
 * @param {number} [opts.servingTemperature]
 */
export function analyzeRecipe({ lines = [], profile = null, servingTemperature = -11 } = {}) {
    const T = clampTemperature(servingTemperature);
    const valid = lines.filter(l => l && l.ingredient && n(l.quantity) > 0);
    const mass = valid.reduce((s, l) => s + n(l.quantity), 0);

    const keys = [...PARAMETERS.map(p => p.key), 'water', 'alcohol', 'lactose', 'salt'];
    const totals = Object.fromEntries(keys.map(k => [k, 0]));

    const breakdown = valid.map(l => {
        const q = n(l.quantity);
        const c = coefficients(l.ingredient);
        const contrib = {};
        for (const k of keys) {
            totals[k] += c[k] * q;
            contrib[k] = c[k] * q;
        }
        return {
            ingredientId: l.ingredient.ingredientId ?? l.ingredient.id ?? null,
            name: l.ingredient.name,
            ingredientType: l.ingredient.ingredientType,
            quantity: r(q, 2),
            percent: mass ? r((q * 100) / mass, 2) : 0,
            pacPoints: mass ? r((contrib.pac * 1000) / mass, 1) : 0,
            podPoints: mass ? r((contrib.pod * 1000) / mass, 1) : 0,
        };
    });

    const values = {};
    for (const p of PARAMETERS) values[p.key] = r(toUnit(p.key, totals[p.key], mass), 2);
    values.water = mass ? r((totals.water * 100) / mass, 2) : 0;
    values.alcohol = mass ? r((totals.alcohol * 100) / mass, 2) : 0;
    values.lactose = mass ? r((totals.lactose * 100) / mass, 2) : 0;
    values.salt = mass ? r((totals.salt * 100) / mass, 3) : 0;
    values.lactoseInWater = totals.water > 0 ? r((totals.lactose * 100) / (totals.water + totals.lactose), 2) : 0;

    // ---- Comparación con objetivos ----------------------------------------
    const targets = resolveTargets(profile, T);
    const checks = [];
    let scoreSum = 0;
    let weightSum = 0;
    for (const p of PARAMETERS) {
        const t = targets[p.key];
        if (!t) continue;
        const v = values[p.key];
        // Tolerancia de redondeo: lo que se muestra como 170 no es «bajo» frente a 170
        const tol = p.unit === 'pts' ? 0.5 : 0.05;
        let status = 'ok';
        if (t.min !== null && v < t.min - tol) status = 'low';
        else if (t.max !== null && v > t.max + tol) status = 'high';
        const score = mass ? scoreParameter(v, t) : 0;
        scoreSum += score * (WEIGHTS[p.key] ?? 1);
        weightSum += WEIGHTS[p.key] ?? 1;
        checks.push({ key: p.key, label: p.label, short: p.short, unit: p.unit, value: v, ...t, status, score: r(score, 0) });
    }
    const score = weightSum ? Math.round(scoreSum / weightSum) : 0;

    // ---- Coste ---------------------------------------------------------------
    let cost = 0;
    const missingPrices = [];
    for (const l of valid) {
        const price = l.pricePerKg ?? l.ingredient.pricePerKg;
        if (price === null || price === undefined || price === '') missingPrices.push(l.ingredient.name);
        else cost += (n(price) * n(l.quantity)) / 1000;
    }

    // ---- Energía estimada (kcal / 100 g) -------------------------------------
    const energy = mass ? r(
        (totals.fat * ENERGY.FAT + totals.sugars * ENERGY.SUGAR + totals.lpd * ENERGY.LPD
            + (totals.otherSolids) * ENERGY.OTHER + totals.alcohol * ENERGY.ALCOHOL) * 100 / mass, 0) : 0;

    // ---- Alérgenos --------------------------------------------------------------
    const allergenMap = new Map();
    for (const l of valid) {
        for (const a of l.ingredient.allergens || l.allergens || []) {
            const id = a.allergenId ?? a.id;
            if (!allergenMap.has(id)) allergenMap.set(id, { id, name: a.name ?? a.description, icon: a.icon, ingredients: [] });
            allergenMap.get(id).ingredients.push(l.ingredient.name);
        }
    }

    const result = {
        servingTemperature: T,
        totalMass: r(mass, 2),
        values,
        targets,
        checks,
        score,
        idealServingTemperature: mass ? temperatureForPAC(values.pac) : null,
        energyKcal100g: energy,
        cost: {
            total: r(cost, 4),
            perKg: mass ? r((cost * 1000) / mass, 3) : 0,
            complete: missingPrices.length === 0,
            missing: missingPrices,
        },
        allergens: [...allergenMap.values()].sort((a, b) => a.id - b.id),
        breakdown,
    };
    result.diagnostics = diagnose(result, valid);
    return result;
}

// =============================================================================
//  Diagnóstico: traduce las desviaciones a consejos prácticos
// =============================================================================
function diagnose(a, lines) {
    const out = [];
    if (!a.totalMass) {
        out.push({ level: 'info', key: 'empty', message: 'Añade ingredientes con cantidad para ver el balanceo.' });
        return out;
    }
    const byKey = Object.fromEntries(a.checks.map(c => [c.key, c]));
    const fmt = (v, d = 1) => (v === null || v === undefined ? '—' : Number(v).toFixed(d).replace('.', ','));
    const T = a.servingTemperature;

    const pac = byKey.pac;
    if (pac?.status === 'low') out.push({ level: 'error', key: 'pac', message: `PAC bajo (${fmt(pac.value, 0)} < ${fmt(pac.min, 0)}): a ${T} ºC el helado quedará demasiado duro (ideal a ${fmt(a.idealServingTemperature)} ºC). Sustituye parte de la sacarosa por dextrosa o azúcar invertido (PAC 190).` });
    if (pac?.status === 'high') out.push({ level: 'error', key: 'pac', message: `PAC alto (${fmt(pac.value, 0)} > ${fmt(pac.max, 0)}): a ${T} ºC quedará demasiado blando (ideal a ${fmt(a.idealServingTemperature)} ºC). Sustituye dextrosa/invertido por sacarosa o glucosa atomizada.` });

    const pod = byKey.pod;
    if (pod?.status === 'high') out.push({ level: 'warning', key: 'pod', message: `Demasiado dulce (POD ${fmt(pod.value, 0)}). Reduce sacarosa y compensa los sólidos con glucosa atomizada, maltodextrina o LPD.` });
    if (pod?.status === 'low') out.push({ level: 'warning', key: 'pod', message: `Poco dulce (POD ${fmt(pod.value, 0)}). Aumenta la sacarosa o sustituye glucosa atomizada por sacarosa.` });

    const st = byKey.totalSolids;
    if (st?.status === 'low') out.push({ level: 'warning', key: 'totalSolids', message: `Sólidos totales bajos (${fmt(st.value)} %): demasiada agua libre, textura helada y cristales. Sube sólidos con LPD, glucosa atomizada, fibra o más ingrediente principal.` });
    if (st?.status === 'high') out.push({ level: 'warning', key: 'totalSolids', message: `Sólidos totales altos (${fmt(st.value)} %): textura pastosa/pesada. Añade agua o leche.` });

    const fat = byKey.fat;
    if (fat?.status === 'low') out.push({ level: 'warning', key: 'fat', message: `Materia grasa baja (${fmt(fat.value)} %): poca cremosidad y estructura. Sustituye leche por nata.` });
    if (fat?.status === 'high') out.push({ level: 'warning', key: 'fat', message: `Materia grasa alta (${fmt(fat.value)} %): sensación grasa y riesgo de mantequillado al mantecar. Sustituye nata por leche.` });

    const lpd = byKey.lpd;
    if (lpd?.status === 'low') out.push({ level: 'warning', key: 'lpd', message: `LPD baja (${fmt(lpd.value)} %): poco cuerpo y menor capacidad de incorporar aire. Añade leche en polvo desnatada.` });
    if (lpd?.status === 'high') out.push({ level: 'warning', key: 'lpd', message: `LPD alta (${fmt(lpd.value)} %): riesgo de arenosidad por cristalización de la lactosa y sabor a leche cocida.` });

    const sug = byKey.sugars;
    if (sug?.status === 'low') out.push({ level: 'warning', key: 'sugars', message: `Azúcares bajos (${fmt(sug.value)} %).` });
    if (sug?.status === 'high') out.push({ level: 'warning', key: 'sugars', message: `Azúcares altos (${fmt(sug.value)} %): helado pegajoso y empalagoso.` });

    const oth = byKey.otherSolids;
    if (oth?.status === 'high') out.push({ level: 'warning', key: 'otherSolids', message: `Otros sólidos altos (${fmt(oth.value)} %): textura gomosa o harinosa. Revisa la dosis de estabilizante, cacao o yema.` });
    if (oth?.status === 'low') out.push({ level: 'info', key: 'otherSolids', message: `Otros sólidos bajos (${fmt(oth.value)} %): considera añadir un neutro/estabilizante (3-5 g/kg).` });

    const cocoa = byKey.cocoa;
    if (cocoa?.status === 'low') out.push({ level: 'info', key: 'cocoa', message: `Poco cacao (${fmt(cocoa.value)} %): el sabor a chocolate será suave.` });
    if (cocoa?.status === 'high') out.push({ level: 'warning', key: 'cocoa', message: `Mucho cacao (${fmt(cocoa.value)} %): endurece y amarga; compensa el PAC.` });

    // Lactosa disuelta en el agua → arenosidad
    const lw = a.values.lactoseInWater;
    if (lw > THRESHOLDS.LACTOSE_IN_WATER_BAD) out.push({ level: 'error', key: 'lactose', message: `Lactosa en agua ${fmt(lw)} %: alto riesgo de textura arenosa. Reduce la LPD.` });
    else if (lw > THRESHOLDS.LACTOSE_IN_WATER_WARN) out.push({ level: 'warning', key: 'lactose', message: `Lactosa en agua ${fmt(lw)} %: riesgo moderado de arenosidad si el helado se conserva mucho tiempo.` });

    // Alcohol
    const alc = a.values.alcohol;
    if (alc > THRESHOLDS.ALCOHOL_BAD) out.push({ level: 'error', key: 'alcohol', message: `Alcohol ${fmt(alc)} %: la mezcla puede no llegar a congelar en la mantecadora.` });
    else if (alc > THRESHOLDS.ALCOHOL_WARN) out.push({ level: 'warning', key: 'alcohol', message: `Alcohol ${fmt(alc)} %: mantecado lento y helado muy blando.` });
    for (const l of lines) {
        const max = maxAlcoholicQuantity(l.ingredient, T);
        if (max !== null && n(l.quantity) * 1000 / a.totalMass > max) {
            out.push({ level: 'warning', key: 'alcohol', message: `${l.ingredient.name}: ${fmt(n(l.quantity) * 1000 / a.totalMass, 0)} g/kg supera el máximo recomendado a ${T} ºC (${fmt(max, 0)} g/kg).` });
        }
        const dose = n(l.ingredient.orientativeQuantity) || n(l.ingredient.proportion);
        if (dose > 0 && n(l.quantity) * 1000 / a.totalMass > dose * 1.5) {
            out.push({ level: 'info', key: 'dose', message: `${l.ingredient.name}: ${fmt(n(l.quantity) * 1000 / a.totalMass, 0)} g/kg, por encima de la dosis orientativa (${fmt(dose, 0)} g/kg).` });
        }
    }

    if (a.cost && !a.cost.complete && a.cost.missing.length) {
        out.push({ level: 'info', key: 'cost', message: `Sin precio: ${a.cost.missing.join(', ')}. Asocia un proveedor o un precio de referencia para calcular el coste.` });
    }

    if (!out.some(d => d.level !== 'info')) {
        out.unshift({ level: 'success', key: 'ok', message: `Receta equilibrada para servir a ${T} ºC. ¡Lista para producir!` });
    }
    return out;
}
