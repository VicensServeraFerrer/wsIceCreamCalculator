import express from 'express';
import { Op } from 'sequelize';
import { Recipe, IngredientRecipe, Ingredient, Family, Production, sequelize } from '../database/index.js';
import validate from '../middleware/validate.js';
import { HttpError, notFound } from '../middleware/errors.js';
import { RecipeSchema, RecipePatchSchema, AnalyzeSchema, OptimizeSchema, LegacyCalculateSchema } from '../dto/schemas.js';
import { analyzeRecipe } from '../domain/analyzer.js';
import { optimizeRecipe } from '../domain/optimizer.js';
import { visibleUserIds } from '../services/access.js';
import { resolveProfile } from '../services/profiles.js';
import { hydrateLines, loadFullRecipe, saveRecipe, findOwnRecipe } from '../services/recipes.js';

const router = express.Router();

// ---- Cálculo sin guardar -------------------------------------------------------

// Analiza una receta (balanceo manual en tiempo real)
router.post('/analyze', validate(AnalyzeSchema), async (req, res) => {
    const userIds = await visibleUserIds(req.userId);
    const lines = await hydrateLines(userIds, req.body.ingredients, req.userId);
    const profile = await resolveProfile(req.userId, req.body);
    res.json(analyzeRecipe({ lines, profile, servingTemperature: req.body.TS }));
});

// Calcula las cantidades óptimas (balanceo automático)
router.post('/optimize', validate(OptimizeSchema), async (req, res) => {
    const userIds = await visibleUserIds(req.userId);
    const lines = await hydrateLines(userIds, req.body.ingredients.map(i => ({ ...i, quantity: 0 })), req.userId);
    const profile = await resolveProfile(req.userId, req.body);
    const result = await optimizeRecipe({
        items: lines.map(l => ({ ingredient: l.ingredient, fixed: l.fixed, min: l.min, max: l.max })),
        profile,
        servingTemperature: req.body.TS,
        batch: req.body.batch ?? 1000,
        mode: req.body.mode ?? 'balance',
        ignore: req.body.ignore ?? [],
    });
    res.json(result);
});

// Compatibilidad con el endpoint original: ingredientes con quantity 0/null se
// calculan, el resto quedan fijos. Los parámetros POD/MG/ST/LPD/%cacao se
// toman como objetivo (en % excepto POD, en puntos/kg).
router.post('/calculate', validate(LegacyCalculateSchema), async (req, res) => {
    const userIds = await visibleUserIds(req.userId);
    const lines = await hydrateLines(userIds, req.body.ingredients.map(i => ({ id: i.id, quantity: 0, fixed: i.quantity || null })), req.userId);
    const base = await resolveProfile(req.userId, {});
    const targets = { ...base.targets };
    const map = { POD: 'pod', MG: 'fat', ST: 'totalSolids', LPD: 'lpd', percentCocoa: 'cocoa' };
    for (const [k, key] of Object.entries(map)) {
        if (req.body[k] !== null && req.body[k] !== undefined) {
            const v = Number(req.body[k]);
            targets[key] = { min: v * 0.95, target: v, max: v * 1.05 };
        }
    }
    const result = await optimizeRecipe({
        items: lines.map(l => ({ ingredient: l.ingredient, fixed: l.fixed })),
        profile: { targets }, servingTemperature: req.body.TS,
    });
    res.json({
        name: req.body.name, description: req.body.description, familyId: req.body.familyId ?? null, TS: req.body.TS,
        ingredients: result.lines.map(l => ({ id: l.id, quantity: l.quantity })),
        analysis: result.analysis,
    });
});

// ---- CRUD ---------------------------------------------------------------------------

// Listado con filtros (?q=&familyId=&favorite=true)
router.get('/', async (req, res) => {
    const userIds = await visibleUserIds(req.userId);
    const where = { userId: userIds };
    if (req.query.q) where.name = { [Op.iLike]: `%${req.query.q}%` };
    if (req.query.familyId) where.familyId = req.query.familyId === 'none' ? null : Number(req.query.familyId);
    if (req.query.favorite === 'true') where.favorite = true;
    const recipes = await Recipe.findAll({
        where,
        include: [
            { model: Family, attributes: ['id', 'name', 'color'] },
            { model: Ingredient, attributes: ['ingredientId', 'name', 'ingredientType'], through: { attributes: ['quantity', 'position'] } },
        ],
        order: [['favorite', 'DESC'], ['updatedAt', 'DESC']],
    });
    res.json(recipes.map(r => {
        const j = r.toJSON();
        const lines = (j.Ingredients || [])
            .map(i => ({ id: i.ingredientId, name: i.name, ingredientType: i.ingredientType, quantity: i.IngredientRecipe.quantity, position: i.IngredientRecipe.position }))
            .sort((a, b) => a.position - b.position);
        return { ...j, Ingredients: undefined, Family: undefined, family: j.Family, lines, shared: j.userId !== req.userId };
    }));
});

router.get('/:id', async (req, res) => {
    const userIds = await visibleUserIds(req.userId);
    res.json(await loadFullRecipe(Number(req.params.id), userIds, req.userId));
});

router.post('/', validate(RecipeSchema), async (req, res) => {
    const userIds = await visibleUserIds(req.userId);
    res.status(201).json(await saveRecipe({ userId: req.userId, userIds, data: req.body }));
});

router.put('/:id', validate(RecipeSchema), async (req, res) => {
    const userIds = await visibleUserIds(req.userId);
    res.json(await saveRecipe({ userId: req.userId, userIds, data: req.body, recipeId: Number(req.params.id) }));
});

// Cambios de cabecera sin recalcular (favorito, familia, nombre…)
router.patch('/:id', validate(RecipePatchSchema), async (req, res) => {
    const recipe = await findOwnRecipe(Number(req.params.id), req.userId);
    if (req.body.familyId) {
        const fam = await Family.findOne({ where: { id: req.body.familyId, userId: req.userId } });
        if (!fam) throw notFound('Familia');
    }
    await recipe.update(req.body);
    res.json(recipe);
});

router.post('/:id/duplicate', async (req, res) => {
    const userIds = await visibleUserIds(req.userId);
    const src = await loadFullRecipe(Number(req.params.id), userIds, req.userId);
    const copy = await saveRecipe({
        userId: req.userId, userIds,
        data: {
            name: req.body?.name || `${src.name} (copia)`,
            description: src.description,
            familyId: src.shared ? null : src.familyId,
            TS: src.TS ?? -11,
            instructions: src.instructions,
            profileId: src.shared ? null : src.profileId,
            profileCode: src.profileCode,
            ingredients: src.lines.map(l => ({ id: l.id, quantity: l.quantity })),
        },
    });
    res.status(201).json(copy);
});

router.delete('/:id', async (req, res) => {
    const recipe = await findOwnRecipe(Number(req.params.id), req.userId);
    await sequelize.transaction(async transaction => {
        await Production.update({ recipeId: null }, { where: { recipeId: recipe.id }, transaction });
        await IngredientRecipe.destroy({ where: { recipeId: recipe.id }, transaction });
        await recipe.destroy({ transaction });
    });
    res.status(204).end();
});

export default router;
export { HttpError };
