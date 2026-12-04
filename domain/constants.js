// =============================================================================
//  Constantes del método de balanceo (A. Corvitto, "Los secretos del helado")
// -----------------------------------------------------------------------------
//  Todo el conocimiento "numérico" del motor está centralizado aquí, de forma
//  que si quieres ajustar un coeficiente al valor exacto del libro sólo tienes
//  que cambiarlo en un único sitio. El resto del código nunca usa números
//  mágicos.
//
//  Convenciones de unidades usadas en todo el proyecto
//  ---------------------------------------------------
//  * Composición de un ingrediente: % en peso (g por cada 100 g).
//  * PAC y POD de un ingrediente: "puntos por 100 g" en la escala en la que la
//    sacarosa vale 100 (sacarosa → PAC 100, POD 100).
//  * PAC y POD de una receta: puntos por kg de mezcla, es decir
//        PAC_receta = Σ (gramos_i · PAC_i / 100) · 1000 / masa_total
//    Esto coincide con la forma de trabajar del libro: se balancea sobre
//    1000 g de mezcla y se suman las columnas.
//  * Sólidos de una receta (azúcares, MG, LPD, otros sólidos, ST): % en peso.
// =============================================================================

// ---- Tipos de ingrediente ---------------------------------------------------
// Los ids coinciden con los de la versión anterior del proyecto para no romper
// datos existentes.
export const INGREDIENT_TYPES = [
    { id: 1,  code: 'milk',    name: 'Lácteo',              icon: '🥛' },
    { id: 2,  code: 'sugar',   name: 'Azúcar / edulcorante', icon: '🍬' },
    { id: 3,  code: 'fruit',   name: 'Fruta',               icon: '🍓' },
    { id: 4,  code: 'cocoa',   name: 'Cacao / chocolate',   icon: '🍫' },
    { id: 5,  code: 'nut',     name: 'Frutos secos',        icon: '🥜' },
    { id: 6,  code: 'spice',   name: 'Especia / aroma',     icon: '🌿' },
    { id: 7,  code: 'cheese',  name: 'Queso',               icon: '🧀' },
    { id: 8,  code: 'salty',   name: 'Salado',              icon: '🧂' },
    { id: 9,  code: 'alcohol', name: 'Bebida alcohólica',   icon: '🍷' },
    { id: 10, code: 'generic', name: 'Genérico',            icon: '🧪' },
    { id: 11, code: 'stabilizer', name: 'Estabilizante / neutro', icon: '⚗️' },
    { id: 12, code: 'egg',     name: 'Huevo',               icon: '🥚' },
];

export const TYPE = Object.fromEntries(INGREDIENT_TYPES.map(t => [t.code.toUpperCase(), t.id]));

// ---- Coeficientes de PAC / POD ---------------------------------------------
export const COEF = {
    // Lactosa: PAC 100, POD 16 (sacarosa = 100)
    LACTOSE_PAC: 1.0,
    LACTOSE_POD: 0.16,
    // Fracción de lactosa dentro de los sólidos lácteos no grasos (LPD / SLNG).
    // Leche: ~4,7 g de lactosa en ~8,9 g de SLNG → 0,53
    LACTOSE_IN_LPD: 0.53,
    // Azúcares de la fruta (se toma la equivalencia simplificada 1:1 que usa
    // la versión original del proyecto)
    FRUIT_SUGAR_PAC: 1.0,
    FRUIT_SUGAR_POD: 1.0,
    // Azúcares genéricos (chocolate, frutos secos, licores…) ≈ sacarosa
    SUGAR_PAC: 1.0,
    SUGAR_POD: 1.0,
    // Endurecimiento provocado por los sólidos del cacao y la manteca de cacao
    COCOA_SOLIDS_PAC: -1.8,
    COCOA_BUTTER_PAC: -0.9,
    // Endurecimiento provocado por la grasa vegetal / de frutos secos
    VEGETABLE_FAT_PAC: -1.4,
    // Alcohol: puntos de PAC por cada grado (% vol) de la bebida
    ALCOHOL_PAC_PER_DEGREE: 9,
    // Densidad del etanol: convierte % vol a % peso aproximado
    ETHANOL_DENSITY: 0.789,
    // Sal (NaCl): PAC 585 por 100 g
    SALT_PAC: 5.85,
    // PAC mínimo que deben aportar los azúcares en una receta con alcohol
    // (se usa para calcular la cantidad máxima admisible de una bebida)
    MIN_SUGAR_PAC: 150,
};

// ---- Temperatura de servicio → PAC objetivo --------------------------------
// La versión anterior sólo contemplaba -11 ºC (PAC 280-299) y -18 ºC (PAC
// 400-419). Ambos puntos están sobre la recta PAC = 20·|T| + 60, por lo que se
// generaliza a cualquier temperatura de servicio entre -6 y -24 ºC.
export const SERVING = {
    SLOPE: 20,
    INTERCEPT: 60,
    TOLERANCE: 10,     // ± puntos aceptables alrededor del objetivo
    MIN_T: -24,
    MAX_T: -6,
};

// ---- Parámetros de balanceo -------------------------------------------------
// key        → clave usada en el análisis y en los perfiles
// unit       → '%' (sobre el peso) o 'pts' (puntos por kg)
export const PARAMETERS = [
    { key: 'sugars',      label: 'Azúcares',               short: 'Azúc.', unit: '%',   help: 'Azúcares añadidos y de la fruta (sin contar la lactosa, que va dentro de la LPD).' },
    { key: 'fat',         label: 'Materia grasa (MG)',     short: 'MG',    unit: '%',   help: 'Grasa total: láctea, vegetal, de frutos secos y manteca de cacao.' },
    { key: 'lpd',         label: 'LPD (sólidos lácteos no grasos)', short: 'LPD', unit: '%', help: 'Proteínas, lactosa y sales de la leche. Equivale a leche en polvo desnatada.' },
    { key: 'otherSolids', label: 'Otros sólidos',          short: 'Otros', unit: '%',   help: 'Fibra, sólidos de cacao, estabilizantes, yema, sólidos de fruta…' },
    { key: 'totalSolids', label: 'Sólidos totales (ST)',   short: 'ST',    unit: '%',   help: 'Suma de todos los sólidos. El resto es agua (y alcohol).' },
    { key: 'pod',         label: 'POD (poder edulcorante)', short: 'POD',  unit: 'pts', help: 'Dulzor relativo a la sacarosa, en puntos por kg de mezcla.' },
    { key: 'pac',         label: 'PAC (poder anticongelante)', short: 'PAC', unit: 'pts', help: 'Capacidad de bajar el punto de congelación, en puntos por kg. Determina la dureza a la temperatura de servicio.' },
    { key: 'cocoa',       label: 'Sólidos de cacao',       short: 'Cacao', unit: '%',   help: 'Cacao seco desgrasado.' },
];

export const PARAMETER_KEYS = PARAMETERS.map(p => p.key);

// ---- Perfiles de balanceo por defecto ---------------------------------------
// Valores orientativos para cada familia de helados. Cada parámetro tiene un
// mínimo, un objetivo y un máximo. Los parámetros que no aparecen no se
// restringen. El PAC no se fija en el perfil: se deriva de la temperatura de
// servicio. Todos son editables desde la aplicación (perfiles de usuario).
export const DEFAULT_PROFILES = [
    {
        code: 'cream', name: 'Helado de crema (base blanca)',
        description: 'Fiordilatte, vainilla, yogur, cremas de sabor neutro.',
        servingTemperature: -11,
        targets: {
            sugars:      { min: 16, target: 18,  max: 22 },
            fat:         { min: 6,  target: 8,   max: 12 },
            lpd:         { min: 8,  target: 9.5, max: 11 },
            otherSolids: { min: 0,  target: 0.5, max: 5 },
            totalSolids: { min: 32, target: 37,  max: 42 },
            pod:         { min: 160, target: 175, max: 200 },
        },
    },
    {
        code: 'chocolate', name: 'Helado de chocolate',
        description: 'Chocolate negro o con leche, cacao en polvo.',
        servingTemperature: -11,
        targets: {
            sugars:      { min: 18, target: 20, max: 24 },
            fat:         { min: 6,  target: 9,  max: 13 },
            lpd:         { min: 6,  target: 8,  max: 10 },
            otherSolids: { min: 2,  target: 5,  max: 9 },
            totalSolids: { min: 36, target: 40, max: 44 },
            pod:         { min: 170, target: 190, max: 210 },
            cocoa:       { min: 2,  target: 4,  max: 8 },
        },
    },
    {
        code: 'nuts', name: 'Helado de frutos secos',
        description: 'Pistacho, avellana, almendra, cacahuete…',
        servingTemperature: -11,
        targets: {
            sugars:      { min: 16, target: 19, max: 22 },
            fat:         { min: 8,  target: 11, max: 14 },
            lpd:         { min: 6,  target: 8,  max: 10 },
            otherSolids: { min: 2,  target: 4,  max: 7 },
            totalSolids: { min: 36, target: 40, max: 44 },
            pod:         { min: 160, target: 180, max: 200 },
        },
    },
    {
        code: 'milk_fruit', name: 'Helado de fruta con leche',
        description: 'Plátano, fresa con nata, mango-yogur…',
        servingTemperature: -11,
        targets: {
            sugars:      { min: 20, target: 23, max: 26 },
            fat:         { min: 2,  target: 4,  max: 7 },
            lpd:         { min: 4,  target: 6,  max: 8 },
            otherSolids: { min: 0.5, target: 1.5, max: 4 },
            totalSolids: { min: 30, target: 34, max: 38 },
            pod:         { min: 190, target: 210, max: 240 },
        },
    },
    {
        code: 'sorbet', name: 'Sorbete de fruta',
        description: 'Sin lácteos: limón, frambuesa, mango…',
        servingTemperature: -11,
        targets: {
            sugars:      { min: 24, target: 27, max: 32 },
            fat:         { min: 0,  target: 0,  max: 2 },
            lpd:         { min: 0,  target: 0,  max: 1 },
            otherSolids: { min: 0.3, target: 1, max: 4 },
            totalSolids: { min: 28, target: 31, max: 35 },
            pod:         { min: 220, target: 250, max: 280 },
        },
    },
    {
        code: 'savory', name: 'Helado salado / gastronómico',
        description: 'Queso, aceite, foie, tomate… poco dulce; el PAC se compensa con sal y dextrosa.',
        servingTemperature: -11,
        targets: {
            sugars:      { min: 4,  target: 8,  max: 12 },
            fat:         { min: 6,  target: 10, max: 15 },
            lpd:         { min: 6,  target: 9,  max: 11 },
            otherSolids: { min: 0,  target: 3,  max: 10 },
            totalSolids: { min: 28, target: 34, max: 40 },
            pod:         { min: 40, target: 70, max: 100 },
        },
    },
];

// ---- Alérgenos (Reglamento UE 1169/2011, anexo II) --------------------------
export const ALLERGENS = [
    { id: 1,  code: 'gluten',    name: 'Gluten',            icon: '🌾' },
    { id: 2,  code: 'crustaceans', name: 'Crustáceos',     icon: '🦐' },
    { id: 3,  code: 'eggs',      name: 'Huevo',             icon: '🥚' },
    { id: 4,  code: 'fish',      name: 'Pescado',           icon: '🐟' },
    { id: 5,  code: 'peanuts',   name: 'Cacahuete',         icon: '🥜' },
    { id: 6,  code: 'soy',       name: 'Soja',              icon: '🫘' },
    { id: 7,  code: 'milk',      name: 'Leche',             icon: '🥛' },
    { id: 8,  code: 'nuts',      name: 'Frutos de cáscara', icon: '🌰' },
    { id: 9,  code: 'celery',    name: 'Apio',              icon: '🥬' },
    { id: 10, code: 'mustard',   name: 'Mostaza',           icon: '🟡' },
    { id: 11, code: 'sesame',    name: 'Sésamo',            icon: '⚪' },
    { id: 12, code: 'sulphites', name: 'Sulfitos',          icon: '🍷' },
    { id: 13, code: 'lupin',     name: 'Altramuz',          icon: '🌼' },
    { id: 14, code: 'molluscs',  name: 'Moluscos',          icon: '🐚' },
];

// ---- Umbrales para el diagnóstico -------------------------------------------
export const THRESHOLDS = {
    // Concentración de lactosa en el agua libre a partir de la cual hay
    // riesgo de cristalización (textura arenosa).
    LACTOSE_IN_WATER_WARN: 10,
    LACTOSE_IN_WATER_BAD: 12,
    // Alcohol en la mezcla (% peso) a partir del cual cuesta mantecar
    ALCOHOL_WARN: 2.5,
    ALCOHOL_BAD: 4,
};

// ---- Energía (kcal / g) ----------------------------------------------------
export const ENERGY = {
    FAT: 9,
    SUGAR: 4,
    LPD: 3.6,        // proteína + lactosa de la leche
    OTHER: 2.5,      // fibra, cacao, estabilizantes (media aproximada)
    ALCOHOL: 7,
};
