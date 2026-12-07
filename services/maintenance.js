// Mantenimiento al arrancar: recalcula las propiedades derivadas de los
// ingredientes cuya fórmula ha cambiado (cacao y frutos secos) y el resumen de
// las recetas que los usan. Es idempotente: sólo toca lo que ha cambiado.
import { Ingredient, IngredientRecipe, Recipe } from '../database/index.js';
import { deriveIngredient } from '../domain/ingredient.js';
import { TYPE } from '../domain/constants.js';
import { loadFullRecipe, summaryFields } from './recipes.js';
import { visibleUserIds } from './access.js';

const RECALC_TYPES = [TYPE.COCOA, TYPE.NUT];
const FIELDS = ['PAC', 'POD', 'MG', 'MGV', 'percentCocoa', 'percentCocoaButter', 'otherSolids', 'lactose', 'water'];

export async function recalculateDerivedIngredients() {
    const rows = await Ingredient.findAll({ where: { ingredientType: RECALC_TYPES } });
    const changedIds = [];
    for (const row of rows) {
        const { PAC, POD, ...input } = row.toJSON();
        // Si el PAC/POD se introdujo a mano se respeta
        if (row.pacSource === 'manual') input.PAC = PAC;
        if (row.podSource === 'manual') input.POD = POD;
        const { warnings, ...derived } = deriveIngredient(input);
        const patch = {};
        for (const f of FIELDS) {
            if (Math.abs((Number(row[f]) || 0) - (derived[f] || 0)) > 0.01) patch[f] = derived[f];
        }
        if (Object.keys(patch).length) {
            await row.update(patch);
            changedIds.push(row.ingredientId);
        }
    }
    if (!changedIds.length) return { ingredients: 0, recipes: 0 };

    const uses = await IngredientRecipe.findAll({ where: { ingredientId: changedIds } });
    const recipeIds = [...new Set(uses.map(u => u.recipeId))];
    for (const id of recipeIds) {
        const recipe = await Recipe.findByPk(id);
        if (!recipe) continue;
        const full = await loadFullRecipe(id, await visibleUserIds(recipe.userId), recipe.userId);
        await recipe.update(summaryFields(full.analysis));
    }
    return { ingredients: changedIds.length, recipes: recipeIds.length };
}
