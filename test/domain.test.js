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

test('PAC objetivo coincide con los valores originales (-11 y -18 ºC) y se generaliza', () => {
    assert.equal(pacTargetForTemperature(-11).target, 280);
    assert.equal(pacTargetForTemperature(-18).target, 420);
    assert.equal(pacTargetForTemperature(-14).target, 340);
    assert.equal(temperatureForPAC(300), -12);
    assert.equal(pacTargetForTemperature(12).temperature, -12); // admite positivo
});

test('ingredientes: lácteos derivan PAC/POD de la lactosa', () => {
    const milk = deriveIngredient({ ingredientType: TYPE.MILK, ST: 12.4, MG: 3.6, LPD: 8.8 });
    assert.ok(Math.abs(milk.lactose - 4.664) < 0.01);
    assert.ok(Math.abs(milk.PAC - 4.664) < 0.01);
    assert.ok(Math.abs(milk.POD - 0.746) < 0.01);
    assert.equal(milk.otherSolids, 0);
});

test('ingredientes: corrección del PAC de frutos secos (grasa resta 1,4 por %)', () => {
    const nut = deriveIngredient({ ingredientType: TYPE.NUT, ST: 98, percentsugar: 6, MG: 50 });
    assert.equal(nut.PAC, 6 - 50 * 1.4);
    assert.equal(nut.MGV, 50);
});

test('ingredientes: sal aporta 5,85 de PAC por %', () => {
    const salt = deriveIngredient({ ingredientType: TYPE.SALTY, ST: 100, percentsalt: 100 });
    assert.equal(salt.PAC, 585);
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
    // cobertura 70 %: 40 % manteca + 30 % cacao puro
    const cob = deriveIngredient({ ingredientType: TYPE.COCOA, ST: 99, percentsugar: 29, MG: 40, totalCocoa: 70 });
    assert.equal(cob.percentCocoa, 30);
    assert.equal(cob.PAC, 29 - 30 * 1.8 - 40 * 0.9);
    // aviso si se confunde cacao total con cacao puro
    assert.ok(deriveIngredient({ ingredientType: TYPE.COCOA, ST: 100, percentCocoa: 100, percentCocoaButter: 22 }).warnings.length);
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

test('analizador: suma de columnas sobre 1000 g', () => {
    const a = analyzeRecipe({
        lines: [
            { ingredient: lib['Leche entera'], quantity: 616 },
            { ingredient: lib['Nata 35 %'], quantity: 164 },
            { ingredient: lib['Leche en polvo desnatada'], quantity: 33 },
            { ingredient: lib['Sacarosa'], quantity: 130 },
            { ingredient: lib['Dextrosa'], quantity: 53 },
            { ingredient: lib['Neutro para cremas'], quantity: 4 },
        ],
        profile: profile('cream'),
        servingTemperature: -11,
    });
    assert.equal(a.totalMass, 1000);
    assert.ok(a.values.pac > 270 && a.values.pac < 290, `PAC ${a.values.pac}`);
    assert.ok(a.values.fat > 7.5 && a.values.fat < 8.5);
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
    assert.equal(t.pac.target, 340);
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
