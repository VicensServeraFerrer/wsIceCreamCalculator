// =============================================================================
//  Cálculo de las propiedades de un ingrediente a partir de los datos que
//  introduce el usuario (composición en % sobre peso).
//
//  Cada tipo de ingrediente pide unos datos distintos (los mismos que en el
//  formulario) y a partir de ellos se derivan:
//    - lactosa, otros sólidos, agua y alcohol
//    - PAC y POD (por 100 g de ingrediente, sacarosa = 100)
//    - cantidad máxima admisible (bebidas alcohólicas)
//
//  Correcciones respecto a la versión original:
//    - Frutos secos: el PAC era  azúcar + (MG - 1,4)  → ahora azúcar - 1,4·MG
//    - Queso/salado: la sal tiene PAC 100, como la sacarosa (según el libro)
//    - Genérico: el POD sumaba el PAC → ahora POD = azúcares (+ lactosa·0,16)
//    - Lácteos: si no se indica PAC/POD se derivan de la lactosa (LPD·0,5)
//    - La cantidad máxima de alcohol se expresa en gramos por kg de mezcla
// =============================================================================
import { COEF, TYPE, INGREDIENT_TYPES } from './constants.js';
import { pacTargetForTemperature } from './serving.js';

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : (v !== null && v !== '' && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : 0));
const has = v => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

// Campos que el formulario pide para cada tipo (sirve al front y al validador)
export const FIELDS_BY_TYPE = {
    [TYPE.MILK]:    ['ST', 'MG', 'LPD', 'percentsugar', 'PAC', 'POD'],
    [TYPE.SUGAR]:   ['ST', 'percentsugar', 'PAC', 'POD'],
    [TYPE.FRUIT]:   ['ST', 'percentsugar', 'MG', 'orientativeQuantity'],
    [TYPE.COCOA]:   ['ST', 'percentsugar', 'MG', 'totalCocoa', 'percentCocoaButter', 'percentCocoa', 'LPD'],
    [TYPE.NUT]:     ['ST', 'percentsugar', 'MG', 'orientativeQuantity'],
    [TYPE.SPICE]:   ['ST', 'proportion'],
    [TYPE.CHEESE]:  ['ST', 'MG', 'LPD', 'percentsalt', 'PAC'],
    [TYPE.SALTY]:   ['ST', 'MG', 'percentsalt', 'PAC'],
    [TYPE.ALCOHOL]: ['ST', 'grade', 'percentsugar'],
    [TYPE.GENERIC]: ['ST', 'MG', 'MGV', 'LPD', 'percentsugar', 'percentCocoa', 'percentCocoaButter', 'percentsalt', 'grade', 'PAC', 'POD', 'orientativeQuantity'],
    [TYPE.STABILIZER]: ['ST', 'percentsugar', 'PAC', 'POD', 'orientativeQuantity'],
    [TYPE.EGG]:     ['ST', 'MG'],
};

// Descripción de cada campo para el formulario dinámico del front
export const FIELD_META = {
    ST:                  { label: 'Sólidos totales', unit: '%', min: 0, max: 100, help: '100 − agua (− alcohol)' },
    MG:                  { label: 'Materia grasa', unit: '%', min: 0, max: 100 },
    MGV:                 { label: 'De la cual grasa vegetal', unit: '%', min: 0, max: 100, help: 'Endurece: resta 1,4 puntos de PAC por %' },
    LPD:                 { label: 'LPD (sólidos lácteos no grasos)', unit: '%', min: 0, max: 100, help: 'Leche entera ≈ 8,7 · Nata ≈ 5,5 · Leche en polvo desnatada ≈ 96' },
    percentsugar:        { label: 'Azúcares', unit: '%', min: 0, max: 100, help: 'Sin contar la lactosa' },
    totalCocoa:          { label: 'Cacao total (etiqueta)', unit: '%', min: 0, max: 100, help: 'Opcional. P. ej. 70 en una cobertura del 70 % (manteca + cacao puro)' },
    percentCocoa:        { label: 'Cacao puro (sin grasa)', unit: '%', min: 0, max: 100, help: 'Endurece 1,8 por gramo. Vacío: cacao total − manteca, o el resto de sólidos' },
    percentCocoaButter:  { label: 'Manteca de cacao', unit: '%', min: 0, max: 100, help: 'Endurece 0,9 por gramo. Vacío: toda la grasa es manteca' },
    percentsalt:         { label: 'Sal', unit: '%', min: 0, max: 100 },
    grade:               { label: 'Graduación alcohólica', unit: '% vol', min: 0, max: 100 },
    PAC:                 { label: 'PAC', unit: 'pts/100 g', help: 'Sacarosa = 100. Déjalo vacío para que se calcule.' },
    POD:                 { label: 'POD', unit: 'pts/100 g', help: 'Sacarosa = 100. Déjalo vacío para que se calcule.' },
    proportion:          { label: 'Dosis recomendada', unit: 'g/kg', min: 0 },
    orientativeQuantity: { label: 'Cantidad orientativa', unit: 'g/kg', min: 0, help: 'Dosis habitual en 1 kg de mezcla' },
};

export function typeInfo(id) {
    return INGREDIENT_TYPES.find(t => t.id === Number(id)) || INGREDIENT_TYPES.find(t => t.id === TYPE.GENERIC);
}

/**
 * Deriva todas las propiedades de un ingrediente.
 * @param {object} input  datos del formulario (composición en %)
 * @returns {object}      ingrediente completo + `warnings`
 */
export function deriveIngredient(input = {}) {
    const type = Number(input.ingredientType) || TYPE.GENERIC;
    const warnings = [];

    let ST = num(input.ST);
    let MG = num(input.MG);
    let MGV = num(input.MGV);
    const LPD = num(input.LPD);
    let sugars = num(input.percentsugar);
    let cocoa = num(input.percentCocoa);
    let cocoaButter = num(input.percentCocoaButter);
    const salt = num(input.percentsalt);
    const grade = num(input.grade);

    const manualPAC = has(input.PAC);
    const manualPOD = has(input.POD);

    let lactose = 0;
    let PAC = 0;
    let POD = 0;

    switch (type) {
        case TYPE.MILK: {
            lactose = LPD * COEF.LACTOSE_IN_LPD;
            PAC = lactose * COEF.LACTOSE_PAC + sugars * COEF.SUGAR_PAC;
            POD = lactose * COEF.LACTOSE_POD_IN_MIX + sugars * COEF.SUGAR_POD;
            break;
        }
        case TYPE.SUGAR: {
            if (!sugars) sugars = ST;            // todo el sólido es azúcar
            PAC = sugars * COEF.SUGAR_PAC;       // por defecto equivalente a sacarosa
            POD = sugars * COEF.SUGAR_POD;
            if (!manualPAC || !manualPOD) warnings.push('Para azúcares indica el PAC y el POD de la ficha técnica; si no, se asume sacarosa.');
            break;
        }
        case TYPE.FRUIT: {
            PAC = sugars * COEF.FRUIT_SUGAR_PAC;
            POD = sugars * COEF.FRUIT_SUGAR_POD;
            break;
        }
        case TYPE.COCOA: {
            // Corvitto: el endurecimiento del cacao es la suma de
            //   cacao puro (sin grasa) · 1,8  +  manteca de cacao · 0,9
            // Ej.: cacao en polvo 22 % grasa / 78 % cacao puro → 50 g endurecen
            //      11·0,9 + 39·1,8 = 80 puntos.
            // Se admiten las formas habituales de dar los datos:
            //   - manteca de cacao vacía → toda la grasa (MG) es manteca de cacao
            //   - "cacao total" (etiqueta, p. ej. cobertura 70 %) → puro = total − manteca
            //   - cacao puro vacío → el resto de sólidos (ST − azúcares − MG − LPD)
            if (!(cocoaButter > 0) && MG > 0) {
                cocoaButter = MG;
                if (LPD > 0) warnings.push('Hay LPD (chocolate con leche): indica la manteca de cacao por separado, porque la grasa láctea no endurece como la manteca.');
            }
            MG = Math.max(MG, cocoaButter);
            if (!(cocoa > 0)) {
                if (num(input.totalCocoa) > 0) cocoa = Math.max(0, num(input.totalCocoa) - cocoaButter);
                else cocoa = Math.max(0, ST - sugars - MG - LPD);
            } else if (cocoa + cocoaButter > ST + 0.5) {
                warnings.push(`Cacao puro (${round(cocoa, 1)} %) + manteca (${round(cocoaButter, 1)} %) superan los sólidos: ¿has puesto el cacao total en vez del cacao puro sin grasa?`);
            }
            if (num(input.totalCocoa) > 0 && Math.abs(cocoa + cocoaButter - num(input.totalCocoa)) > 0.5) {
                warnings.push(`Cacao puro + manteca (${round(cocoa + cocoaButter, 1)} %) no coincide con el cacao total indicado (${round(num(input.totalCocoa), 1)} %).`);
            }
            lactose = LPD * COEF.LACTOSE_IN_LPD;
            PAC = sugars * COEF.SUGAR_PAC + cocoa * COEF.COCOA_SOLIDS_PAC + cocoaButter * COEF.COCOA_BUTTER_PAC + lactose * COEF.LACTOSE_PAC;
            POD = sugars * COEF.SUGAR_POD + lactose * COEF.LACTOSE_POD_IN_MIX;
            break;
        }
        case TYPE.NUT: {
            MGV = MG;                            // la grasa de los frutos secos es vegetal
            PAC = sugars * COEF.SUGAR_PAC + MG * COEF.VEGETABLE_FAT_PAC;
            POD = sugars * COEF.SUGAR_POD;
            break;
        }
        case TYPE.SPICE: {
            PAC = 0;
            POD = 0;
            break;
        }
        case TYPE.CHEESE:
        case TYPE.SALTY: {
            lactose = LPD * COEF.LACTOSE_IN_LPD;
            // Si el usuario aporta un PAC, se interpreta como el PAC "sin sal"
            const base = manualPAC ? num(input.PAC) : lactose * COEF.LACTOSE_PAC + sugars * COEF.SUGAR_PAC;
            PAC = base + salt * COEF.SALT_PAC;
            POD = lactose * COEF.LACTOSE_POD_IN_MIX + sugars * COEF.SUGAR_POD;
            break;
        }
        case TYPE.ALCOHOL: {
            PAC = sugars * COEF.SUGAR_PAC + grade * COEF.ALCOHOL_PAC_PER_DEGREE;
            POD = sugars * COEF.SUGAR_POD;
            if (!ST) ST = sugars;
            break;
        }
        case TYPE.EGG: {
            PAC = 0;
            POD = 0;
            break;
        }
        case TYPE.STABILIZER: {
            PAC = sugars * COEF.SUGAR_PAC;
            POD = sugars * COEF.SUGAR_POD;
            break;
        }
        default: { // Genérico
            lactose = LPD * COEF.LACTOSE_IN_LPD;
            PAC = sugars * COEF.SUGAR_PAC
                + lactose * COEF.LACTOSE_PAC
                + MGV * COEF.VEGETABLE_FAT_PAC
                + cocoa * COEF.COCOA_SOLIDS_PAC
                + cocoaButter * COEF.COCOA_BUTTER_PAC
                + grade * COEF.ALCOHOL_PAC_PER_DEGREE
                + salt * COEF.SALT_PAC;
            POD = sugars * COEF.SUGAR_POD + lactose * COEF.LACTOSE_POD_IN_MIX;
            if (cocoaButter > MG) MG = cocoaButter;
        }
    }

    // Valores introducidos manualmente (ficha técnica / libro) tienen prioridad
    let pacSource = 'calculated';
    let podSource = 'calculated';
    if (manualPAC && type !== TYPE.CHEESE && type !== TYPE.SALTY) { PAC = num(input.PAC); pacSource = 'manual'; }
    if (manualPOD) { POD = num(input.POD); podSource = 'manual'; }

    if (MGV > MG) { warnings.push('La grasa vegetal no puede superar la grasa total; se ajusta.'); MG = MGV; }

    const alcohol = grade * COEF.ETHANOL_DENSITY;  // % peso aproximado
    if (ST + alcohol > 100.01) warnings.push('Sólidos + alcohol superan el 100 %.');

    let otherSolids = ST - sugars - MG - LPD;
    if (otherSolids < -0.5) {
        warnings.push(`Azúcares + MG + LPD (${round(sugars + MG + LPD, 1)} %) superan los sólidos totales (${round(ST, 1)} %). Revisa la composición.`);
    }
    otherSolids = Math.max(0, otherSolids);
    const water = Math.max(0, 100 - ST - alcohol);

    // Cantidad máxima de bebida alcohólica (g por kg de mezcla) a -11 y -18 ºC
    const maxQty = t => {
        if (grade <= 0 || PAC <= 0) return 0;
        return round((pacTargetForTemperature(t).target - COEF.MIN_SUGAR_PAC) / (PAC / 100), 1);
    };

    return {
        name: input.name,
        description: input.description ?? '',
        ingredientType: type,
        ST: round(ST, 3),
        MG: round(MG, 3),
        MGV: round(MGV, 3),
        LPD: round(LPD, 3),
        percentsugar: round(sugars, 3),
        lactose: round(lactose, 3),
        otherSolids: round(otherSolids, 3),
        water: round(water, 3),
        alcohol: round(alcohol, 3),
        PAC: round(PAC, 3),
        POD: round(POD, 3),
        percentCocoa: round(cocoa, 3),
        percentCocoaButter: round(cocoaButter, 3),
        percentsalt: round(salt, 3),
        grade: round(grade, 3),
        proportion: num(input.proportion),
        orientativeQuantity: num(input.orientativeQuantity),
        CantMax11: maxQty(-11),
        CantMax18: maxQty(-18),
        pacSource,
        podSource,
        warnings,
    };
}

/**
 * Cantidad máxima (g/kg) de un ingrediente alcohólico para una temperatura
 * de servicio concreta.
 */
export function maxAlcoholicQuantity(ingredient, servingTemperature) {
    if (!num(ingredient.grade) || num(ingredient.PAC) <= 0) return null;
    return round((pacTargetForTemperature(servingTemperature).target - COEF.MIN_SUGAR_PAC) / (num(ingredient.PAC) / 100), 1);
}
