// Mantenimiento al arrancar (idempotente: sólo toca lo que ha cambiado).
//
// 1. Actualiza las copias de la biblioteca que el usuario NO ha modificado
//    (siguen teniendo exactamente los valores antiguos) a los valores
//    contrastados con el libro.
// 2. Recalcula las propiedades derivadas (PAC, POD, lactosa…) de todos los
//    ingredientes con los coeficientes actuales. El PAC/POD introducido a mano
//    se respeta.
// 3. Refresca el resumen de las recetas que usan ingredientes modificados.
import { Ingredient, IngredientRecipe, Recipe } from '../database/index.js';
import { deriveIngredient } from '../domain/ingredient.js';
import { LIBRARY } from '../domain/library.js';
import { loadFullRecipe, summaryFields } from './recipes.js';
import { visibleUserIds } from './access.js';

const FIELDS = ['PAC', 'POD', 'MG', 'MGV', 'percentCocoa', 'percentCocoaButter', 'otherSolids', 'lactose', 'water'];

// Valores que tenía la biblioteca antes de ajustarla al libro
const OLD_LIBRARY = {
    'Leche entera': { ST: 12.4, LPD: 8.8 },
    'Leche desnatada': { ST: 9, LPD: 8.8 },
    'Nata 35 %': { ST: 40.5, LPD: 5.5 },
    'Leche en polvo desnatada': { ST: 97, MG: 1, LPD: 96 },
    'Azúcar invertido': { PAC: 142, POD: 98 },
    'Glucosa atomizada DE 38-40': { ST: 95, PAC: 90, POD: 45 },
    'Maltodextrina DE 18': { ST: 95, PAC: 34, POD: 12 },
    'Miel': { PAC: 152, POD: 104 },
    'Chocolate negro 70 %': { ST: 99, percentsugar: 29, percentCocoa: 30, percentCocoaButter: 40 },
    'Pasta de avellana tostada': { ST: 99, percentsugar: 4, MG: 62 },
    'Pasta de pistacho pura': { ST: 98, percentsugar: 6, MG: 50 },
    'Pasta de cacahuete': { ST: 98, percentsugar: 5, MG: 50 },
    'Yema de huevo': { ST: 50 },
    'Fresa': { percentsugar: 7 },
    'Frambuesa': { percentsugar: 4.5 },
    'Plátano': { percentsugar: 17 },
    'Mango': { percentsugar: 14 },
    'Zumo de limón': { ST: 9, percentsugar: 2.5 },
};
const LIB_BY_NAME = Object.fromEntries(LIBRARY.map(l => [l.name, l]));
const same = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.01;

function libraryPatch(row) {
    const old = OLD_LIBRARY[row.name];
    const lib = LIB_BY_NAME[row.name];
    if (!old || !lib || Number(row.ingredientType) !== lib.ingredientType) return null;
    if (!Object.entries(old).every(([k, v]) => same(row[k], v))) return null;
    const patch = {};
    for (const k of ['ST', 'MG', 'LPD', 'percentsugar', 'percentCocoa', 'percentCocoaButter', 'PAC', 'POD', 'description']) {
        if (lib[k] !== undefined) patch[k] = lib[k];
    }
    return patch;
}

export async function recalculateDerivedIngredients() {
    const rows = await Ingredient.findAll();
    const changedIds = [];
    let fromLibrary = 0;
    for (const row of rows) {
        const lib = libraryPatch(row);
        const { PAC, POD, ...input } = { ...row.toJSON(), ...(lib || {}) };
        // Si el PAC/POD se introdujo a mano (o viene de la biblioteca) se respeta
        if (row.pacSource === 'manual' || lib?.PAC !== undefined) input.PAC = PAC;
        if (row.podSource === 'manual' || lib?.POD !== undefined) input.POD = POD;
        const { warnings, ...derived } = deriveIngredient(input);
        const patch = { ...(lib || {}) };
        for (const f of FIELDS) {
            if (!same(row[f], derived[f])) patch[f] = derived[f];
        }
        if (Object.keys(patch).length) {
            await row.update(patch);
            changedIds.push(row.ingredientId);
            if (lib) fromLibrary++;
        }
    }
    if (!changedIds.length) return { ingredients: 0, library: 0, recipes: 0 };

    const uses = await IngredientRecipe.findAll({ where: { ingredientId: changedIds } });
    const recipeIds = [...new Set(uses.map(u => u.recipeId))];
    for (const id of recipeIds) {
        const recipe = await Recipe.findByPk(id);
        if (!recipe) continue;
        const full = await loadFullRecipe(id, await visibleUserIds(recipe.userId), recipe.userId);
        await recipe.update(summaryFields(full.analysis));
    }
    return { ingredients: changedIds.length, library: fromLibrary, recipes: recipeIds.length };
}
