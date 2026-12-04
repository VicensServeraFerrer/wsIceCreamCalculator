import { Recipe, IngredientRecipe, Ingredient, Family, sequelize } from '../database/index.js';
import { analyzeRecipe } from '../domain/analyzer.js';
import { HttpError, notFound } from '../middleware/errors.js';
import { loadIngredients, serializeIngredient } from './ingredients.js';
import { resolveProfile } from './profiles.js';

/**
 * Convierte las líneas {id, quantity} del cliente en líneas con el
 * ingrediente completo, comprobando que el usuario puede usarlos.
 */
export async function hydrateLines(userIds, lines, currentUserId) {
    const ids = [...new Set(lines.map(l => l.id))];
    const found = await loadIngredients(userIds, ids);
    const map = new Map(found.map(i => [i.ingredientId, serializeIngredient(i, currentUserId)]));
    const missing = ids.filter(id => !map.has(id));
    if (missing.length) throw new HttpError(404, `Ingredientes no encontrados: ${missing.join(', ')}`);
    return lines.map(l => ({ ingredient: map.get(l.id), quantity: l.quantity, ...l, id: undefined }));
}

/** Campos resumen que se guardan en la tabla Recipe (columnas originales + nuevas). */
export function summaryFields(analysis) {
    const v = analysis.values;
    return {
        PACTotal: v.pac,
        PODTotal: v.pod,
        MGTotal: v.fat,
        STTotal: v.totalSolids,
        LPDTotal: v.lpd,
        percentCocoa: v.cocoa,
        sugarsTotal: v.sugars,
        otherSolidsTotal: v.otherSolids,
        score: analysis.score,
        energy: analysis.energyKcal100g,
        price: analysis.cost.complete ? analysis.cost.perKg : null,
        totalMass: analysis.totalMass,
    };
}

export async function findOwnRecipe(id, userId) {
    const recipe = await Recipe.findOne({ where: { id, userId } });
    if (!recipe) throw notFound('Receta');
    return recipe;
}

/** Carga una receta visible para el usuario con sus líneas y su análisis. */
export async function loadFullRecipe(id, userIds, currentUserId) {
    const recipe = await Recipe.findOne({ where: { id, userId: userIds }, include: [{ model: Family }] });
    if (!recipe) throw notFound('Receta');
    const rows = await IngredientRecipe.findAll({ where: { recipeId: id }, order: [['position', 'ASC'], ['createdAt', 'ASC']] });
    const ingredients = await loadIngredients(userIds.concat(recipe.userId), rows.map(r => r.ingredientId));
    const map = new Map(ingredients.map(i => [i.ingredientId, serializeIngredient(i, currentUserId)]));
    const lines = rows
        .filter(r => map.has(r.ingredientId))
        .map(r => ({ ingredient: map.get(r.ingredientId), quantity: r.quantity }));
    const profile = await resolveProfile(recipe.userId, { profileId: recipe.profileId, profileCode: recipe.profileCode });
    const analysis = analyzeRecipe({ lines, profile, servingTemperature: recipe.TS ?? -11 });
    return serializeRecipe(recipe, lines, analysis, profile, currentUserId);
}

export function serializeRecipe(recipe, lines, analysis, profile, currentUserId) {
    const r = recipe.toJSON ? recipe.toJSON() : recipe;
    return {
        ...r,
        family: r.Family ? { id: r.Family.id, name: r.Family.name, color: r.Family.color } : null,
        Family: undefined,
        shared: currentUserId ? r.userId !== currentUserId : false,
        profile: profile ? { id: profile.id ?? null, code: profile.code ?? null, name: profile.name, targets: profile.targets } : null,
        lines: lines.map(l => ({
            id: l.ingredient.id,
            name: l.ingredient.name,
            ingredientType: l.ingredient.ingredientType,
            typeIcon: l.ingredient.typeIcon,
            quantity: l.quantity,
            pricePerKg: l.ingredient.pricePerKg,
        })),
        analysis,
    };
}

/** Crea o actualiza una receta (cabecera + líneas) en una transacción. */
export async function saveRecipe({ userId, userIds, data, recipeId = null }) {
    const lines = await hydrateLines(userIds, data.ingredients.filter(l => l.quantity > 0), userId);
    if (!lines.length) throw new HttpError(400, 'La receta necesita al menos un ingrediente con cantidad');
    if (data.familyId) {
        const fam = await Family.findOne({ where: { id: data.familyId, userId } });
        if (!fam) throw notFound('Familia');
    }
    const profile = await resolveProfile(userId, data);
    const analysis = analyzeRecipe({ lines, profile, servingTemperature: data.TS });

    const header = {
        name: data.name,
        description: data.description ?? '',
        familyId: data.familyId || null,
        TS: data.TS,
        instructions: data.instructions ?? null,
        profileId: data.profileId || null,
        profileCode: data.profileId ? null : (data.profileCode || profile.code || 'cream'),
        ...(data.favorite !== undefined ? { favorite: data.favorite } : {}),
        ...summaryFields(analysis),
    };

    const id = await sequelize.transaction(async transaction => {
        let recipe;
        if (recipeId) {
            recipe = await Recipe.findOne({ where: { id: recipeId, userId }, transaction });
            if (!recipe) throw notFound('Receta');
            await recipe.update(header, { transaction });
            await IngredientRecipe.destroy({ where: { recipeId }, transaction });
        } else {
            recipe = await Recipe.create({ ...header, userId }, { transaction });
        }
        // Agrupa duplicados del mismo ingrediente
        const merged = new Map();
        lines.forEach(l => merged.set(l.ingredient.id, (merged.get(l.ingredient.id) || 0) + l.quantity));
        await IngredientRecipe.bulkCreate(
            [...merged.entries()].map(([ingredientId, quantity], position) => ({ ingredientId, recipeId: recipe.id, quantity, position })),
            { transaction },
        );
        return recipe.id;
    });
    return loadFullRecipe(id, userIds, userId);
}

/** Recalcula el resumen guardado de todas las recetas que usan un ingrediente. */
export async function refreshRecipesUsing(ingredientId, userIds, userId) {
    const rows = await IngredientRecipe.findAll({ where: { ingredientId } });
    const recipeIds = [...new Set(rows.map(r => r.recipeId))];
    for (const id of recipeIds) {
        const recipe = await Recipe.findOne({ where: { id, userId } });
        if (!recipe) continue;
        const full = await loadFullRecipe(id, userIds, userId);
        await recipe.update(summaryFields(full.analysis));
    }
    return recipeIds.length;
}

export async function ingredientUsage(ingredientId) {
    return IngredientRecipe.count({ where: { ingredientId } });
}

export { Ingredient };
