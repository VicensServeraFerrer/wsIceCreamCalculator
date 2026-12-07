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
    // Todos los valores están contrastados con el libro (páginas citadas de la
    // edición digitalizada de «Los secretos del helado»).
    //
    // Lactosa: PAC 100 (igual que la sacarosa), POD 16. En las tablas del libro
    // la lactosa suma PAC (leche entera 490 g → 41 de LPD → 21 de PAC) pero NO
    // suma dulzor: la columna «dulzor» sólo recoge los azúcares añadidos. Para
    // que los números coincidan con los del libro el dulzor de la lactosa no se
    // cuenta en el POD de la mezcla (LACTOSE_POD_IN_MIX = 0).
    LACTOSE_PAC: 1.0,
    LACTOSE_POD: 0.16,
    LACTOSE_POD_IN_MIX: 0,
    // La leche en polvo desnatada (LPD) tiene un 50 % de lactosa (p. 58)
    LACTOSE_IN_LPD: 0.5,
    // Azúcares de la fruta: cuentan 1:1 como sacarosa en PAC y en dulzor
    // (sorbete de limón: 300 g de zumo → 15 de dulzor y 15 de PAC)
    FRUIT_SUGAR_PAC: 1.0,
    FRUIT_SUGAR_POD: 1.0,
    // Azúcares genéricos (chocolate, frutos secos, licores…) ≈ sacarosa
    SUGAR_PAC: 1.0,
    SUGAR_POD: 1.0,
    // Endurecimiento del cacao: cacao puro (sin grasa) · 1,8 y manteca · 0,9
    // (60 g de cacao en polvo = 47 g cacao puro + 13 g grasa → −97)
    COCOA_SOLIDS_PAC: -1.8,
    COCOA_BUTTER_PAC: -0.9,
    // Endurecimiento de la grasa vegetal de los frutos secos: · 1,4
    // (100 g de pasta de avellana con 65 % de grasa → −91)
    VEGETABLE_FAT_PAC: -1.4,
    // Alcohol: 9 puntos de PAC por cada grado (100 g de destilado de 40º → 360)
    ALCOHOL_PAC_PER_DEGREE: 9,
    // Densidad del etanol: convierte % vol a % peso aproximado
    ETHANOL_DENSITY: 0.789,
    // Sal: «igual que la sacarosa, es anticongelante y tiene un PAC de 100»
    // (cremas saladas, 4-8 g por kg de mezcla)
    SALT_PAC: 1.0,
    // Dulzor mínimo en los helados de licor: 15 % de sacarosa → 150 puntos de
    // PAC que se reservan a los azúcares
    MIN_SUGAR_PAC: 150,
};

// ---- Temperatura de servicio → PAC objetivo --------------------------------
// Tabla del libro (p. 76): cada grado más de frío pide 20 puntos más de PAC
//   -10 ºC → 241-260 · -11 ºC → 261-280 · … · -18 ºC → 401-420
// es decir, PAC = 20·|T| + 50 ± 10 (-11 ºC → 270, -18 ºC → 410), que es lo que
// usa el libro en sus fórmulas (270 y 410 puntos en los helados de licor).
export const SERVING = {
    SLOPE: 20,
    INTERCEPT: 50,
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
    // Parámetros del libro para cada familia a -11 ºC (MG, dulzor, LPD, ST).
    // El «dulzor» del libro es el POD de la mezcla en %: 18 % ⇢ 180 puntos.
    {
        code: 'cream', name: 'Helado de crema (base blanca)',
        description: 'Cremas blancas, vainilla, yogur, huevo. Libro: MG 8 %, dulzor 18 % (17-22), LPD 10 % máx., ST ≈ 36 %.',
        servingTemperature: -11,
        targets: {
            sugars:      { min: 15, target: 17.5, max: 21 },
            fat:         { min: 6,  target: 8,    max: 10 },
            lpd:         { min: 8,  target: 9.5,  max: 10 },
            otherSolids: { min: 0,  target: 0.5,  max: 3 },
            totalSolids: { min: 34, target: 36,   max: 40 },
            pod:         { min: 170, target: 180, max: 220 },
        },
    },
    {
        code: 'chocolate', name: 'Helado de chocolate',
        description: 'Cacao en polvo o coberturas. Libro: MG 8 % (contando la manteca de la cobertura), LPD 8 %, dulzor ≈ 25 % para compensar el amargor, ST ≈ 38 %.',
        servingTemperature: -11,
        targets: {
            sugars:      { min: 15, target: 17,  max: 21 },
            fat:         { min: 6,  target: 8,   max: 10 },
            lpd:         { min: 6,  target: 8,   max: 9 },
            otherSolids: { min: 3,  target: 5.5, max: 8 },
            totalSolids: { min: 36, target: 38,  max: 41 },
            pod:         { min: 220, target: 250, max: 270 },
            cocoa:       { min: 3,  target: 4.7, max: 7 },
        },
    },
    {
        code: 'nuts', name: 'Helado de frutos secos',
        description: 'Pastas de avellana, pistacho, almendra, turrón… Libro: MG 8 %, LPD 8 %, dulzor ≈ 24 %, ST ≈ 39 %.',
        servingTemperature: -11,
        targets: {
            sugars:      { min: 18, target: 21.5, max: 24 },
            fat:         { min: 7,  target: 8,    max: 10 },
            lpd:         { min: 6,  target: 8,    max: 9 },
            otherSolids: { min: 2,  target: 4.5,  max: 7 },
            totalSolids: { min: 36, target: 39,   max: 41 },
            pod:         { min: 210, target: 236, max: 260 },
        },
    },
    {
        code: 'milk_fruit', name: 'Crema de frutas',
        description: 'Fruta con leche y nata. Libro: MG entre 4 y 6 % como máximo, LPD hasta 10 %, dulzor como las cremas blancas (≈ 18 %).',
        servingTemperature: -11,
        targets: {
            sugars:      { min: 16, target: 18,  max: 22 },
            fat:         { min: 4,  target: 5,   max: 6 },
            lpd:         { min: 6,  target: 8,   max: 10 },
            otherSolids: { min: 0.5, target: 1.5, max: 4 },
            totalSolids: { min: 30, target: 33,  max: 37 },
            pod:         { min: 170, target: 180, max: 220 },
        },
    },
    {
        code: 'sorbet', name: 'Sorbete de fruta',
        description: 'Sin grasa ni leche. Libro: agua ≥ 70 %, dulzor entre 5 y 8 puntos por encima de las cremas (sorbete de limón: 23 %).',
        servingTemperature: -11,
        targets: {
            sugars:      { min: 22, target: 25,  max: 30 },
            fat:         { min: 0,  target: 0,   max: 1 },
            lpd:         { min: 0,  target: 0,   max: 1 },
            otherSolids: { min: 0.3, target: 1,  max: 4 },
            totalSolids: { min: 25, target: 28,  max: 32 },
            pod:         { min: 220, target: 240, max: 260 },
        },
    },
    {
        code: 'savory', name: 'Crema salada',
        description: 'Queso, foie, salmón, aceite… Libro: MG entre 4 y 6 % (hasta 8 % con ingredientes grasos), LPD hasta 10 %, dulzor mínimo con dextrosa, 4-8 g de sal por kg.',
        servingTemperature: -11,
        targets: {
            sugars:      { min: 4,  target: 9,  max: 14 },
            fat:         { min: 4,  target: 6,  max: 8 },
            lpd:         { min: 6,  target: 9,  max: 10 },
            otherSolids: { min: 0,  target: 3,  max: 10 },
            totalSolids: { min: 26, target: 32, max: 38 },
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
