// =============================================================================
//  Producción: escalado de recetas, overrun y reparto en tandas
// =============================================================================

const n = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const r = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

// Densidad media de una mezcla de helado (kg/L)
export const MIX_DENSITY = 1.1;

/**
 * Calcula los kg de mezcla necesarios.
 * @param {object} p
 * @param {'mass'|'volume'} p.mode    producir X kg de mezcla o X litros de helado
 * @param {number} p.amount           kg o litros
 * @param {number} [p.overrun]        % de aire incorporado (sólo modo volumen)
 */
export function mixMassFor({ mode = 'mass', amount, overrun = 30 }) {
    const a = n(amount);
    if (mode === 'volume') {
        // 1 L de helado con un overrun del 30 % contiene 1/1,3 L de mezcla
        return (a / (1 + n(overrun) / 100)) * MIX_DENSITY;
    }
    return a;
}

/**
 * Escala una receta y la reparte en tandas.
 * @param {Array<{name:string, quantity:number, pricePerKg?:number}>} lines  cantidades en g
 * @param {object} p ver mixMassFor + machineCapacity (kg por tanda)
 */
export function scaleRecipe(lines, { mode = 'mass', amount = 1, overrun = 30, machineCapacity = null } = {}) {
    const base = lines.reduce((s, l) => s + n(l.quantity), 0);
    if (!base) return { mixKg: 0, batches: [], lines: [], cost: 0 };
    const mixKg = mixMassFor({ mode, amount, overrun });
    const factor = (mixKg * 1000) / base;

    const scaled = lines.map(l => {
        const grams = n(l.quantity) * factor;
        return {
            name: l.name,
            grams: r(grams, 1),
            display: formatGrams(grams),
            percent: r((n(l.quantity) * 100) / base, 2),
            cost: l.pricePerKg !== null && l.pricePerKg !== undefined ? r((n(l.pricePerKg) * grams) / 1000, 2) : null,
        };
    });

    const cap = n(machineCapacity);
    const batchCount = cap > 0 ? Math.ceil(mixKg / cap - 1e-9) : 1;
    const perBatchFactor = 1 / batchCount;
    const batches = Array.from({ length: batchCount }, (_, i) => ({
        number: i + 1,
        mixKg: r(mixKg * perBatchFactor, 3),
        lines: scaled.map(l => ({ name: l.name, grams: r(l.grams * perBatchFactor, 1), display: formatGrams(l.grams * perBatchFactor) })),
    }));

    const finishedLitres = r((mixKg / MIX_DENSITY) * (1 + n(overrun) / 100), 2);
    const cost = scaled.reduce((s, l) => s + (l.cost ?? 0), 0);

    return {
        mixKg: r(mixKg, 3),
        finishedLitres,
        overrun: n(overrun),
        factor: r(factor, 4),
        lines: scaled,
        batches,
        cost: r(cost, 2),
        costComplete: scaled.every(l => l.cost !== null),
    };
}

export function formatGrams(g) {
    if (g >= 1000) return `${r(g / 1000, 3).toLocaleString('es-ES')} kg`;
    if (g < 10) return `${r(g, 2).toLocaleString('es-ES')} g`;
    return `${r(g, 1).toLocaleString('es-ES')} g`;
}
