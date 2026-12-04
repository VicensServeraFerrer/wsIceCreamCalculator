// Test de integración de la API. Necesita PostgreSQL configurado en
// config/.env (o DATABASE_URL). Si no hay base de datos, se omite.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

let server, base, token, db;
let skip = false;

before(async () => {
    try {
        db = await import('../database/index.js');
        await db.initDatabase();
    } catch (e) {
        skip = `Sin base de datos: ${e.message}`;
        return;
    }
    const { createApp } = await import('../app.js');
    server = createApp().listen(0);
    base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
    server?.close();
    await db?.sequelize.close();
});

async function api(method, path, body) {
    const res = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
}

test('flujo completo: registro → ingredientes → optimizar → guardar → producir', async t => {
    if (skip) return t.skip(skip);
    const email = `test-${Date.now()}@example.com`;

    let r = await api('POST', '/auth/register', { name: 'Test', email, password: 'secreto123' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.ok(r.body.importedIngredients > 30);
    token = r.body.jwt;

    r = await api('POST', '/auth/login', { email, password: 'mal' });
    assert.equal(r.status, 401);

    r = await api('GET', '/ingredients');
    const byName = Object.fromEntries(r.body.map(i => [i.name, i]));
    assert.ok(byName['Leche entera'].allergens.some(a => a.code === 'milk'));

    // Precio vía proveedor
    r = await api('POST', '/providers', { name: 'Lácteos del Norte', tlf: '600000000' });
    assert.equal(r.status, 201);
    const provId = r.body.id;
    r = await api('PUT', `/providers/${provId}/ingredients`, { ingredientId: byName['Leche entera'].id, price: 0.95 });
    assert.equal(r.body.ingredients[0].price, 0.95);

    const ids = ['Leche entera', 'Nata 35 %', 'Leche en polvo desnatada', 'Sacarosa', 'Dextrosa', 'Glucosa atomizada DE 38-40'].map(n => byName[n].id);
    r = await api('POST', '/recipes/optimize', {
        TS: -12, profileCode: 'cream', batch: 1000,
        ingredients: [...ids.map(id => ({ id })), { id: byName['Neutro para cremas'].id, fixed: 4 }],
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.status, 'optimal', JSON.stringify(r.body.unmet) + JSON.stringify(r.body.lines));
    const pac = r.body.analysis.checks.find(c => c.key === 'pac');
    assert.equal(pac.target, 300);

    r = await api('POST', '/families', { name: 'Cremas', description: 'Bases blancas' });
    const famId = r.body.id;

    r = await api('POST', '/recipes', {
        name: 'Fiordilatte', description: 'Base blanca', familyId: famId, TS: -12, profileCode: 'cream',
        ingredients: r.body?.lines ? [] : [], // se rellena abajo
    });
    assert.equal(r.status, 400); // sin ingredientes

    const opt = await api('POST', '/recipes/optimize', { TS: -12, profileCode: 'cream', ingredients: ids.map(id => ({ id })) });
    r = await api('POST', '/recipes', {
        name: 'Fiordilatte', description: 'Base blanca', familyId: famId, TS: -12, profileCode: 'cream',
        ingredients: opt.body.lines.map(l => ({ id: l.id, quantity: l.quantity })),
    });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const recipeId = r.body.id;
    assert.ok(r.body.analysis.score >= 90);
    assert.ok(Math.abs(r.body.PACTotal - 300) <= 10);

    r = await api('GET', '/recipes?q=fiord');
    assert.equal(r.body.length, 1);
    assert.equal(r.body[0].family.name, 'Cremas');

    r = await api('POST', `/recipes/${recipeId}/duplicate`, {});
    assert.equal(r.status, 201);
    assert.equal(r.body.name, 'Fiordilatte (copia)');

    // Analizar sin guardar
    r = await api('POST', '/recipes/analyze', { TS: -11, profileCode: 'cream', ingredients: [{ id: byName['Leche entera'].id, quantity: 900 }, { id: byName['Sacarosa'].id, quantity: 100 }] });
    assert.equal(r.status, 200);
    assert.ok(r.body.diagnostics.some(d => d.level === 'error'));

    // Producción
    r = await api('POST', '/productions', { recipeId, amount: 6, machineCapacity: 2.5, save: true });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.batches.length, 3);
    assert.match(r.body.production.lot, /^L\d{8}-\d{2}$/);

    // Ingrediente en uso no se borra (se puede archivar)
    r = await api('DELETE', `/ingredients/${byName['Sacarosa'].id}`);
    assert.equal(r.status, 409);

    // Crear ingrediente propio
    r = await api('POST', '/ingredients', { name: 'Pasta de pistacho Bronte', ingredientType: 5, ST: 98, MG: 52, percentsugar: 5, allergens: [8], pricePerKg: 60 });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.PAC, 5 - 52 * 1.4);
    assert.equal(r.body.pricePerKg, 60);

    // Validación
    r = await api('POST', '/ingredients', { name: 'x', ingredientType: 1, ST: 200 });
    assert.equal(r.status, 400);

    // Sin token
    token = null;
    r = await api('GET', '/recipes');
    assert.equal(r.status, 401);
});
