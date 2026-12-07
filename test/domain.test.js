import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriveIngredient } from '../domain/ingredient.js';
import { analyzeRecipe, resolveTargets } from '../domain/analyzer.js';
import { optimizeRecipe, OptimizerError } from '../domain/optimizer.js';
import { pacTargetForTemperature, temperatureForPAC } from '../domain/serving.js';
import { scaleRecipe, mixMassFor } from '../domain/production.js';
import { LIBRARY } from '../domain/library.js';
import { DEFAULT_PROFILES, TYPE } from '../domain/constants.js';

const lib = Object.fromEntries(LIBRARY.map((l, i) => [l.name, { ...deriveIngredient(l), ingredientId: i + 1 }]));
const profile = code => DEFAULT_PROFILES.find(p => p.code === code);

test('PAC objetivo según la tabla del libro (-11 ºC → 261-280, -18 ºC → 401-420)', () => {
    assert.equal(pacTargetForTemperature(-11).target, 270);
    assert.equal(pacTargetForTemperature(-11).min, 260);
    assert.equal(pacTargetForTemperature(-11).max, 280);
    assert.equal(pacTargetForTemperature(-18).target, 410);
    assert.equal(pacTargetForTemperature(-10).target, 250);
    assert.equal(temperatureForPAC(290), -12);
    assert.equal(pacTargetForTemperature(12).temperature, -12); // admite positivo
});

test('ingredientes: lácteos derivan PAC/POD de la lactosa', () => {
    // libro: 490 g de leche entera → 41 g de LPD → 21 puntos de PAC, sin dulzor
    const milk = deriveIngredient({ ingredientType: TYPE.MILK, ST: 12, MG: 3.6, LPD: 8.4 });
    assert.ok(Math.abs(milk.lactose - 4.2) < 0.01);
    assert.ok(Math.abs(milk.PAC * 4.9 - 20.6) < 0.1);
    assert.equal(milk.POD, 0);
    assert.equal(milk.otherSolids, 0);
});

test('ingredientes: corrección del PAC de frutos secos (grasa resta 1,4 por %)', () => {
    const nut = deriveIngredient({ ingredientType: TYPE.NUT, ST: 98, percentsugar: 6, MG: 50 });
    assert.equal(nut.PAC, 6 - 50 * 1.4);
    assert.equal(nut.MGV, 50);
});

test('ingredientes: la sal tiene PAC 100, como la sacarosa (libro)', () => {
    const salt = deriveIngredient({ ingredientType: TYPE.SALTY, ST: 100, percentsalt: 100 });
    assert.equal(salt.PAC, 100);
});

test('frutos secos: 100 g de pasta de avellana (65 % grasa) endurecen 91 puntos', () => {
    assert.equal(Math.round(lib['Pasta de avellana tostada'].PAC), -91);
    // tabla general del libro (p. 411)
    const book = { 'Pasta de almendra': -84, 'Pasta de nuez': -90, 'Pasta de piñones': -87, 'Pasta de pistacho pura': -70, 'Pasta de cacahuete': -70, 'Pasta de turrón 50 % almendra': -2 };
    for (const [name, pac] of Object.entries(book)) assert.equal(Math.round(lib[name].PAC), pac, name);
    // pasta de turrón: 50 % almendra (60 % grasa) + 40 % azúcar → −42 + 40 = −2
    const turron = deriveIngredient({ ingredientType: TYPE.NUT, ST: 95, percentsugar: 40, MG: 30 });
    assert.equal(Math.round(turron.PAC), -2);
});

test('receta del libro: chocolate a -11 ºC (MG 8 %, LPD 8 %, dulzor 249, PAC ≈ 276)', () => {
    const caseina = deriveIngredient({ ingredientType: TYPE.MILK, ST: 100, LPD: 100, PAC: 0, POD: 0 });
    const a = analyzeRecipe({
        profile: profile('chocolate'),
        lines: [
            { ingredient: lib['Leche entera'], quantity: 572 },
            { ingredient: lib['Nata 35 %'], quantity: 115 },
            { ingredient: caseina, quantity: 10 },
            { ingredient: lib['Leche en polvo desnatada'], quantity: 15 },
            { ingredient: lib['Cacao en polvo 22 %'], quantity: 60 },
            { ingredient: lib['Sacarosa'], quantity: 54 },
            { ingredient: lib['Neutro para cremas'], quantity: 4 },
            { ingredient: lib['Yema de huevo'], quantity: 20 },
            { ingredient: lib['Azúcar invertido'], quantity: 150 },
        ],
    });
    assert.ok(Math.abs(a.values.fat - 8) < 0.1, `MG ${a.values.fat}`);
    assert.ok(Math.abs(a.values.lpd - 8) < 0.1, `LPD ${a.values.lpd}`);
    assert.ok(Math.abs(a.values.pod - 249) < 0.5, `POD ${a.values.pod}`);
    assert.ok(Math.abs(a.values.pac - 276) < 3, `PAC ${a.values.pac}`);
    assert.ok(a.values.pac >= 260 && a.values.pac <= 280);
});

test('receta del libro: sorbete de limón a -11 ºC (dulzor 230, PAC 278)', () => {
    const a = analyzeRecipe({
        profile: profile('sorbet'),
        lines: [
            { ingredient: lib['Agua'], quantity: 465 },
            { ingredient: lib['Sacarosa'], quantity: 187 },
            { ingredient: lib['Neutro para sorbetes'], quantity: 6 },
            { ingredient: lib['Dextrosa'], quantity: 40 },
            { ingredient: lib['Zumo de limón'], quantity: 300 },
        ],
    });
    // el libro suma también 2 g de piel rallada; aquí la mezcla pesa 998 g
    assert.ok(Math.abs(a.values.pod - 230) < 1, `POD ${a.values.pod}`);
    assert.ok(Math.abs(a.values.pac - 278) < 1, `PAC ${a.values.pac}`);
});

test('cacao: ejemplo del libro (50 g de cacao 22 % endurecen 80 puntos)', () => {
    const variants = [
        { ingredientType: TYPE.COCOA, ST: 100, percentCocoa: 78, percentCocoaButter: 22 },   // como el libro
        { ingredientType: TYPE.COCOA, ST: 100, MG: 22, percentCocoa: 78 },                   // grasa en MG
        { ingredientType: TYPE.COCOA, ST: 100, MG: 22 },                                     // sólo ST y grasa
        { ingredientType: TYPE.COCOA, ST: 100, percentCocoaButter: 22, totalCocoa: 100 },    // cacao total
    ];
    for (const v of variants) {
        const cocoa = deriveIngredient(v);
        const a = analyzeRecipe({ lines: [{ ingredient: cocoa, quantity: 50 }, { ingredient: lib['Agua'], quantity: 950 }] });
        assert.ok(Math.abs(a.values.pac - -80.1) < 0.05, `${JSON.stringify(v)} → ${a.values.pac}`);
        assert.equal(cocoa.MG, 22);
    }
    // 50 g de manteca de cacao endurecen 45 puntos
    const butter = deriveIngredient({ ingredientType: TYPE.COCOA, ST: 100, percentCocoaButter: 100 });
    assert.equal(butter.PAC * 50 / 100, -45);
    // cobertura 70 % del libro: 42 % manteca + 28 % cacao puro + 30 % azúcar
    const cob = deriveIngredient({ ingredientType: TYPE.COCOA, ST: 100, percentsugar: 30, MG: 42, totalCocoa: 70 });
    assert.equal(cob.percentCocoa, 28);
    assert.ok(Math.abs(cob.PAC - (30 - 28 * 1.8 - 42 * 0.9)) < 1e-9);
    // aviso si se confunde cacao total con cacao puro
    assert.ok(deriveIngredient({ ingredientType: TYPE.COCOA, ST: 100, percentCocoa: 100, percentCocoaButter: 22 }).warnings.length);
});

test('cacao y lácteos: PAC de la tabla general del libro (pp. 410-411)', () => {
    const book = {
        'Cacao en polvo 22 %': -160, 'Manteca de cacao': -90, 'Chocolate negro 70 %': -58,
        'Cobertura negra 65 %': -46, 'Cobertura negra 60 %': -34, 'Cobertura negra 55 %': -23,
        'Cobertura de leche 40 %': 4, 'Chocolate blanco': 25,
        'Leche en polvo desnatada': 50, 'Leche en polvo 22 % grasa': 39, 'Leche en polvo semidesnatada': 45,
        'Yogur natural entero': 5, 'Lactosa': 100, 'Caramelo': 100,
    };
    for (const [name, pac] of Object.entries(book)) assert.ok(Math.abs(lib[name].PAC - pac) <= 0.6, `${name}: ${lib[name].PAC} ≠ ${pac}`);
});

test('ingredientes: chocolate y alcohol', () => {
    const choc = deriveIngredient({ ingredientType: TYPE.COCOA, ST: 99, percentsugar: 29, percentCocoa: 30, percentCocoaButter: 40 });
    assert.equal(choc.PAC, 29 - 30 * 1.8 - 40 * 0.9);
    assert.equal(choc.MG, 40);
    const rum = deriveIngredient({ ingredientType: TYPE.ALCOHOL, ST: 0, grade: 40 });
    assert.equal(rum.PAC, 360);
    assert.ok(rum.CantMax11 > 30 && rum.CantMax11 < 40);
});

test('ingredientes: PAC/POD manuales tienen prioridad', () => {
    const dex = deriveIngredient({ ingredientType: TYPE.SUGAR, ST: 100, PAC: 190, POD: 70 });
    assert.equal(dex.PAC, 190);
    assert.equal(dex.pacSource, 'manual');
    assert.equal(dex.percentsugar, 100);
});

test('receta del libro: crema blanca a -11 ºC (MG 8, dulzor 18, LPD 10, PAC 266)', () => {
    // azúcares del ejemplo del libro: 140 sacarosa + 20 dextrosa + 20 invertido + 50 lactosa = 266
    const a = analyzeRecipe({
        lines: [
            { ingredient: lib['Leche entera'], quantity: 611 },
            { ingredient: lib['Nata 35 %'], quantity: 166 },
            { ingredient: lib['Leche en polvo desnatada'], quantity: 39 },
            { ingredient: lib['Sacarosa'], quantity: 140 },
            { ingredient: lib['Dextrosa'], quantity: 20 },
            { ingredient: lib['Azúcar invertido'], quantity: 20 },
            { ingredient: lib['Neutro para cremas'], quantity: 4 },
        ],
        profile: profile('cream'),
        servingTemperature: -11,
    });
    assert.equal(a.totalMass, 1000);
    assert.ok(Math.abs(a.values.pac - 266) < 0.5, `PAC ${a.values.pac}`);
    assert.equal(a.values.pod, 180);
    assert.ok(Math.abs(a.values.fat - 8) < 0.05);
    assert.ok(Math.abs(a.values.lpd - 10) < 0.05);
    assert.ok(a.score >= 90);
    assert.equal(a.diagnostics[0].level, 'success');
});

test('analizador: detecta PAC bajo y lo explica', () => {
    const a = analyzeRecipe({
        lines: [{ ingredient: lib['Leche entera'], quantity: 800 }, { ingredient: lib['Sacarosa'], quantity: 120 }],
        profile: profile('cream'), servingTemperature: -11,
    });
    const pac = a.checks.find(c => c.key === 'pac');
    assert.equal(pac.status, 'low');
    assert.ok(a.diagnostics.some(d => d.key === 'pac' && d.level === 'error'));
});

test('analizador: alérgenos y coste', () => {
    const a = analyzeRecipe({
        lines: [
            { ingredient: { ...lib['Leche entera'], pricePerKg: 1, allergens: [{ id: 7, name: 'Leche' }] }, quantity: 500 },
            { ingredient: { ...lib['Sacarosa'], pricePerKg: 2 }, quantity: 500 },
        ],
    });
    assert.equal(a.cost.total, 1.5);
    assert.equal(a.cost.perKg, 1.5);
    assert.deepEqual(a.allergens.map(x => x.id), [7]);
});

test('perfil: el PAC sale de la temperatura de servicio', () => {
    const t = resolveTargets(profile('cream'), -14);
    assert.equal(t.pac.target, 330);
});

test('optimizador: equilibra una base blanca dentro de todos los rangos', async () => {
    const res = await optimizeRecipe({
        items: ['Leche entera', 'Nata 35 %', 'Leche en polvo desnatada', 'Sacarosa', 'Dextrosa', 'Glucosa atomizada DE 38-40']
            .map(n => ({ ingredient: lib[n] }))
            .concat([{ ingredient: lib['Neutro para cremas'], fixed: 4 }]),
        profile: profile('cream'), servingTemperature: -11,
    });
    assert.equal(res.status, 'optimal');
    const sum = res.lines.reduce((s, l) => s + l.quantity, 0);
    assert.ok(Math.abs(sum - 1000) < 0.01, `suma ${sum}`);
    assert.equal(res.lines.find(l => l.name === 'Neutro para cremas').quantity, 4);
    assert.ok(res.analysis.checks.every(c => c.status === 'ok'));
});

test('optimizador: temperatura -18 ºC exige más PAC', async () => {
    const items = ['Leche entera', 'Nata 35 %', 'Leche en polvo desnatada', 'Sacarosa', 'Dextrosa', 'Glucosa atomizada DE 38-40'].map(n => ({ ingredient: lib[n] }));
    const res = await optimizeRecipe({ items, profile: profile('cream'), servingTemperature: -18 });
    const pac = res.analysis.checks.find(c => c.key === 'pac');
    assert.ok(pac.value > 380, `PAC ${pac.value}`);
});

test('optimizador: informa de parámetros inalcanzables', async () => {
    const res = await optimizeRecipe({
        items: [{ ingredient: lib['Leche entera'] }, { ingredient: lib['Sacarosa'] }],
        profile: profile('cream'), servingTemperature: -11,
    });
    assert.equal(res.status, 'partial');
    assert.ok(res.unmet.length > 0);
    assert.ok(res.unmet.every(u => u.hint));
});

test('optimizador: errores de factibilidad claros', async () => {
    await assert.rejects(
        optimizeRecipe({ items: [{ ingredient: lib['Sacarosa'], fixed: 1200 }], profile: profile('cream') }),
        OptimizerError,
    );
    await assert.rejects(optimizeRecipe({ items: [] }), OptimizerError);
});

test('optimizador: modo coste abarata sin salirse de rango', async () => {
    const priced = (n, p) => ({ ingredient: { ...lib[n], pricePerKg: p } });
    const items = [priced('Leche entera', 1), priced('Nata 35 %', 4.5), priced('Leche en polvo desnatada', 4), priced('Sacarosa', 1.1),
        priced('Dextrosa', 1.6), priced('Glucosa atomizada DE 38-40', 2), priced('Mantequilla', 9)];
    const balance = await optimizeRecipe({ items, profile: profile('cream'), mode: 'balance' });
    const cost = await optimizeRecipe({ items, profile: profile('cream'), mode: 'cost' });
    assert.equal(cost.status, 'optimal');
    assert.ok(cost.analysis.cost.total <= balance.analysis.cost.total + 1e-6);
});

test('producción: escalado, overrun y tandas', () => {
    const lines = [{ name: 'A', quantity: 600, pricePerKg: 1 }, { name: 'B', quantity: 400, pricePerKg: 2 }];
    const s = scaleRecipe(lines, { mode: 'mass', amount: 5, machineCapacity: 2 });
    assert.equal(s.mixKg, 5);
    assert.equal(s.lines[0].grams, 3000);
    assert.equal(s.batches.length, 3);
    assert.equal(s.cost, 7);
    assert.ok(Math.abs(mixMassFor({ mode: 'volume', amount: 13, overrun: 30 }) - 11) < 1e-9);
});
