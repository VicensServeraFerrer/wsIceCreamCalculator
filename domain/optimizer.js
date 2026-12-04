// =============================================================================
//  Optimizador de recetas (programación lineal por metas)
// -----------------------------------------------------------------------------
//  La versión original construía un sistema A·x = b y lo resolvía con
//  mínimos cuadrados en un script de Python (scipy). Problemas:
//    - dependía de Python + numpy + scipy y de una ruta relativa fija
//    - sólo usaba el límite superior del PAC y trataba los demás parámetros
//      como valores exactos (no como rangos)
//    - no garantizaba que la suma de cantidades fuera exactamente el lote
//    - no permitía límites por ingrediente ni optimizar el coste
//
//  Ahora se resuelve un programa lineal con GLPK (glpk.js, ya era dependencia
//  del proyecto) directamente en Node:
//
//    variables   x_i ≥ 0  gramos de cada ingrediente
//    restricción Σ x_i = lote
//                min_i ≤ x_i ≤ max_i       (o x_i fija)
//    por cada parámetro p con objetivo:
//       banda:  Σ c_ip·x_i + u_p − o_p ∈ [mín_p, máx_p]     (u, o ≥ 0)
//       meta:   Σ c_ip·x_i − d⁺_p + d⁻_p = objetivo_p        (d ≥ 0)
//
//    minimizar  Σ_p w_p·( M·(u_p + o_p) + d⁺_p + d⁻_p ) / escala_p
//               [+ λ · coste]   (modo "mínimo coste")
//
//  Las holguras u/o hacen que el problema SIEMPRE tenga solución: si un rango
//  no se puede cumplir con los ingredientes elegidos, el resultado lo indica
//  (parámetros no alcanzados) y se sugiere qué tipo de ingrediente añadir.
// =============================================================================
import GLPKFactory from 'glpk.js';
import { PARAMETERS, TYPE } from './constants.js';
import { coefficients, resolveTargets, analyzeRecipe } from './analyzer.js';
import { maxAlcoholicQuantity } from './ingredient.js';

let glpkInstance = null;
async function getGLPK() {
    if (!glpkInstance) glpkInstance = await GLPKFactory();
    return glpkInstance;
}

const PRIORITY = { pac: 3, pod: 2, totalSolids: 2, fat: 1.5, sugars: 1.5, lpd: 1.2, cocoa: 1, otherSolids: 0.8 };
const BAND_PENALTY = 1000;

const HINTS = {
    sugars:      { low: 'añade sacarosa o dextrosa', high: 'reduce los azúcares o usa ingredientes menos azucarados' },
    fat:         { low: 'añade un ingrediente graso (nata, mantequilla, yema, pasta de fruto seco)', high: 'usa leche o un lácteo más magro en lugar de nata' },
    lpd:         { low: 'añade leche en polvo desnatada (LPD)', high: 'usa menos lácteos o sustituye leche por agua' },
    otherSolids: { low: 'añade un neutro/estabilizante, fibra (inulina) o yema', high: 'reduce estabilizante, cacao o yema' },
    totalSolids: { low: 'añade sólidos: LPD, glucosa atomizada o maltodextrina', high: 'añade agua o leche' },
    pod:         { low: 'añade sacarosa (más dulce que la glucosa)', high: 'añade glucosa atomizada o maltodextrina (aportan sólidos con poco dulzor)' },
    pac:         { low: 'añade dextrosa o azúcar invertido (PAC 190)', high: 'añade glucosa atomizada o maltodextrina (PAC bajo)' },
    cocoa:       { low: 'añade cacao en polvo o chocolate con más cacao', high: 'reduce el cacao' },
};

const r1 = v => Math.round(v * 10) / 10;

/**
 * @param {object} opts
 * @param {Array<{ingredient: object, fixed?: number|null, min?: number|null, max?: number|null}>} opts.items
 * @param {object} [opts.profile]
 * @param {number} [opts.servingTemperature=-11]
 * @param {number} [opts.batch=1000]           gramos totales de la mezcla
 * @param {'balance'|'cost'} [opts.mode='balance']
 * @param {string[]} [opts.ignore]             parámetros a no tener en cuenta
 */
export async function optimizeRecipe({ items: inputItems = [], profile = null, servingTemperature = -11, batch = 1000, mode = 'balance', ignore = [] } = {}) {
    let items = inputItems;
    if (!items.length) throw new OptimizerError('Añade al menos un ingrediente para calcular la receta.');
    const B = Number(batch) > 0 ? Number(batch) : 1000;
    items = withDefaultLimits(items, B, servingTemperature);

    // ---- Comprobaciones previas de factibilidad ---------------------------
    let fixedSum = 0;
    let minSum = 0;
    let maxSum = 0;
    for (const it of items) {
        if (isNum(it.fixed)) { fixedSum += Number(it.fixed); minSum += Number(it.fixed); maxSum += Number(it.fixed); }
        else {
            minSum += isNum(it.min) ? Number(it.min) : 0;
            maxSum += isNum(it.max) ? Number(it.max) : B;
        }
        if (!isNum(it.fixed) && isNum(it.min) && isNum(it.max) && Number(it.min) > Number(it.max)) {
            throw new OptimizerError(`${it.ingredient.name}: el mínimo es mayor que el máximo.`);
        }
    }
    if (fixedSum > B + 1e-6) throw new OptimizerError(`Las cantidades fijas suman ${r1(fixedSum)} g y superan el lote de ${B} g.`);
    if (minSum > B + 1e-6) throw new OptimizerError(`Los mínimos suman ${r1(minSum)} g y superan el lote de ${B} g.`);
    if (maxSum < B - 1e-6) throw new OptimizerError(`Con los máximos indicados sólo se llega a ${r1(maxSum)} g; el lote es de ${B} g. Añade ingredientes libres o sube los máximos.`);

    const glpk = await getGLPK();
    const targets = resolveTargets(profile, servingTemperature);
    const keys = PARAMETERS.map(p => p.key).filter(k => targets[k] && !ignore.includes(k));
    const coefs = items.map(it => coefficients(it.ingredient));
    const xName = i => `x${i}`;

    const toTotal = (key, v) => {
        const unit = PARAMETERS.find(p => p.key === key).unit;
        return unit === 'pts' ? (v * B) / 1000 : (v * B) / 100;
    };

    const subjectTo = [];
    const bounds = [];
    const objVars = [];

    // Variables de cantidad
    items.forEach((it, i) => {
        if (isNum(it.fixed)) bounds.push({ name: xName(i), type: glpk.GLP_FX, lb: Number(it.fixed), ub: Number(it.fixed) });
        else {
            const lb = isNum(it.min) ? Number(it.min) : 0;
            const ub = Math.min(isNum(it.max) ? Number(it.max) : B, B);
            bounds.push({ name: xName(i), type: lb === ub ? glpk.GLP_FX : glpk.GLP_DB, lb, ub });
        }
    });

    // Masa total
    subjectTo.push({
        name: 'mass',
        vars: items.map((_, i) => ({ name: xName(i), coef: 1 })),
        bnds: { type: glpk.GLP_FX, lb: B, ub: B },
    });

    const goalWeight = mode === 'cost' ? 0.02 : 1;
    for (const key of keys) {
        const t = targets[key];
        const lo = t.min !== null ? toTotal(key, t.min) : null;
        const hi = t.max !== null ? toTotal(key, t.max) : null;
        const tg = t.target !== null ? toTotal(key, t.target) : null;
        const scale = Math.max(lo !== null && hi !== null ? (hi - lo) / 2 : Math.abs(tg ?? lo ?? hi ?? 1) * 0.1, 1e-3);
        const w = PRIORITY[key] ?? 1;
        const row = items.map((_, i) => ({ name: xName(i), coef: coefs[i][key] }));

        if (lo !== null || hi !== null) {
            const u = `u_${key}`, o = `o_${key}`;
            subjectTo.push({
                name: `band_${key}`,
                vars: [...row, { name: u, coef: 1 }, { name: o, coef: -1 }],
                bnds: lo !== null && hi !== null
                    ? { type: lo === hi ? glpk.GLP_FX : glpk.GLP_DB, lb: lo, ub: hi }
                    : lo !== null ? { type: glpk.GLP_LO, lb: lo, ub: 0 } : { type: glpk.GLP_UP, lb: 0, ub: hi },
            });
            bounds.push({ name: u, type: glpk.GLP_LO, lb: 0, ub: 0 }, { name: o, type: glpk.GLP_LO, lb: 0, ub: 0 });
            objVars.push({ name: u, coef: (BAND_PENALTY * w) / scale }, { name: o, coef: (BAND_PENALTY * w) / scale });
        }
        if (tg !== null) {
            const dp = `dp_${key}`, dn = `dn_${key}`;
            subjectTo.push({
                name: `goal_${key}`,
                vars: [...row, { name: dp, coef: -1 }, { name: dn, coef: 1 }],
                bnds: { type: glpk.GLP_FX, lb: tg, ub: tg },
            });
            bounds.push({ name: dp, type: glpk.GLP_LO, lb: 0, ub: 0 }, { name: dn, type: glpk.GLP_LO, lb: 0, ub: 0 });
            objVars.push({ name: dp, coef: (goalWeight * w) / scale }, { name: dn, coef: (goalWeight * w) / scale });
        }
    }

    // Coste (€/kg → €/g). Se normaliza para que sea comparable a las metas.
    const missingPrice = [];
    if (mode === 'cost') {
        const prices = items.map(it => (isNum(it.ingredient.pricePerKg) ? Number(it.ingredient.pricePerKg) : null));
        const maxPrice = Math.max(...prices.filter(p => p !== null), 0.0001);
        items.forEach((it, i) => {
            if (prices[i] === null) missingPrice.push(it.ingredient.name);
            else objVars.push({ name: xName(i), coef: (prices[i] / maxPrice) * (1 / B) * 50 });
        });
    }

    // Desempate: preferir las cantidades actuales/sugeridas del usuario es
    // complejo en LP; se añade un mínimo peso a la "dispersión" para evitar
    // soluciones con cantidades absurdas en ingredientes irrelevantes.
    items.forEach((it, i) => {
        if (!isNum(it.fixed)) objVars.push({ name: xName(i), coef: 1e-6 });
    });

    const lp = {
        name: 'recipe',
        objective: { direction: glpk.GLP_MIN, name: 'obj', vars: mergeVars(objVars) },
        subjectTo,
        bounds,
    };

    const res = await glpk.solve(lp, { msglev: glpk.GLP_MSG_OFF, presol: true });
    const status = res?.result?.status;
    if (status !== glpk.GLP_OPT && status !== glpk.GLP_FEAS) {
        throw new OptimizerError('No se ha encontrado una solución con las restricciones indicadas.');
    }

    // ---- Redondeo a 0,1 g conservando la masa exacta -----------------------
    const raw = items.map((_, i) => Math.max(0, res.result.vars[xName(i)] || 0));
    const quantities = raw.map(r1);
    const diff = r1(B - quantities.reduce((s, v) => s + v, 0));
    if (Math.abs(diff) >= 0.05) {
        let idx = -1;
        quantities.forEach((q, i) => { if (!isNum(items[i].fixed) && (idx < 0 || q > quantities[idx])) idx = i; });
        if (idx >= 0) quantities[idx] = r1(quantities[idx] + diff);
    }

    const lines = items.map((it, i) => ({ ingredient: it.ingredient, quantity: quantities[i] }));
    const analysis = analyzeRecipe({ lines, profile, servingTemperature });

    const unmet = analysis.checks
        .filter(c => c.status !== 'ok' && keys.includes(c.key))
        .map(c => ({ key: c.key, label: c.label, value: c.value, min: c.min, max: c.max, status: c.status, hint: HINTS[c.key]?.[c.status] }));

    return {
        status: unmet.length ? 'partial' : 'optimal',
        mode,
        batch: B,
        lines: lines.map((l, i) => ({
            id: l.ingredient.ingredientId ?? l.ingredient.id,
            name: l.ingredient.name,
            quantity: l.quantity,
            fixed: isNum(items[i].fixed),
            autoMax: items[i].autoMax ? r1(items[i].max) : null,
        })),
        unmet,
        missingPrice,
        analysis,
    };
}

/**
 * Límites automáticos cuando el usuario no indica ninguno, para evitar que el
 * optimizador use un ingrediente "técnico" como si fuera un ingrediente base:
 *   - estabilizantes / neutros y especias: máx. 1,5 × dosis orientativa
 *   - bebidas alcohólicas: máx. cantidad admisible a la temperatura de servicio
 */
export function withDefaultLimits(items, B, servingTemperature) {
    return items.map(it => {
        if (isNum(it.fixed) || isNum(it.max)) return it;
        const ing = it.ingredient;
        const type = Number(ing.ingredientType);
        let maxPerKg = null;
        if (type === TYPE.STABILIZER || type === TYPE.SPICE) {
            const dose = Number(ing.orientativeQuantity) || Number(ing.proportion) || 0;
            if (dose > 0) maxPerKg = dose * 1.5;
        }
        if (type === TYPE.ALCOHOL || Number(ing.grade) > 0) {
            const m = maxAlcoholicQuantity(ing, servingTemperature);
            if (m !== null) maxPerKg = m;
        }
        if (maxPerKg === null) return it;
        const max = (maxPerKg * B) / 1000;
        return { ...it, max: isNum(it.min) ? Math.max(max, Number(it.min)) : max, autoMax: true };
    });
}

export class OptimizerError extends Error {
    constructor(message) { super(message); this.status = 422; this.expose = true; }
}

function isNum(v) {
    return v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
}

function mergeVars(vars) {
    const m = new Map();
    for (const v of vars) m.set(v.name, (m.get(v.name) || 0) + v.coef);
    return [...m.entries()].map(([name, coef]) => ({ name, coef }));
}
