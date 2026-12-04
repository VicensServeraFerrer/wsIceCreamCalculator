import express from 'express';
import { Ingredient, IngredientAllergen, IngredientProvider, sequelize } from '../database/index.js';
import validate from '../middleware/validate.js';
import { HttpError, notFound } from '../middleware/errors.js';
import { IngredientSchema, IngredientPreviewSchema, AllergenSetSchema } from '../dto/schemas.js';
import { deriveIngredient } from '../domain/ingredient.js';
import { visibleUserIds } from '../services/access.js';
import { INGREDIENT_INCLUDE, serializeIngredient, importLibrary, nameFilter } from '../services/ingredients.js';
import { refreshRecipesUsing, ingredientUsage } from '../services/recipes.js';

const router = express.Router();

async function findOwn(id, userId) {
    const ing = await Ingredient.findOne({ where: { ingredientId: id, userId }, include: INGREDIENT_INCLUDE });
    if (!ing) throw notFound('Ingrediente');
    return ing;
}

function toModel(body) {
    const { warnings, allergens, pricePerKg, ...derived } = { ...deriveIngredient(body), allergens: body.allergens, pricePerKg: body.pricePerKg };
    return { data: { ...derived, pricePerKg: pricePerKg ?? null }, warnings, allergens };
}

// Listado (?type=1&q=leche&archived=true)
router.get('/', async (req, res) => {
    const userIds = await visibleUserIds(req.userId);
    const where = { userId: userIds, ...nameFilter(req.query.q) };
    if (req.query.type) where.ingredientType = Number(req.query.type);
    if (req.query.archived !== 'true') where.archived = false;
    const list = await Ingredient.findAll({ where, include: INGREDIENT_INCLUDE, order: [['ingredientType', 'ASC'], ['name', 'ASC']] });
    res.json(list.map(i => serializeIngredient(i, req.userId)));
});

// Vista previa del cálculo (no guarda nada)
router.post('/preview', validate(IngredientPreviewSchema), (req, res) => {
    res.json(deriveIngredient(req.body));
});

// Importar la biblioteca base (sólo añade los que falten)
router.post('/library', async (req, res) => {
    const imported = await importLibrary(req.userId);
    res.json({ imported });
});

router.get('/:id', async (req, res) => {
    const userIds = await visibleUserIds(req.userId);
    const ing = await Ingredient.findOne({ where: { ingredientId: Number(req.params.id), userId: userIds }, include: INGREDIENT_INCLUDE });
    if (!ing) throw notFound('Ingrediente');
    res.json({ ...serializeIngredient(ing, req.userId), usedInRecipes: await ingredientUsage(ing.ingredientId) });
});

router.post('/', validate(IngredientSchema), async (req, res) => {
    const { data, warnings, allergens } = toModel(req.body);
    const id = await sequelize.transaction(async transaction => {
        const created = await Ingredient.create({ ...data, userId: req.userId }, { transaction });
        if (allergens?.length) {
            await IngredientAllergen.bulkCreate(allergens.map(allergenId => ({ ingredientId: created.ingredientId, allergenId })), { transaction });
        }
        return created.ingredientId;
    });
    res.status(201).json({ ...serializeIngredient(await findOwn(id, req.userId), req.userId), warnings });
});

router.put('/:id', validate(IngredientSchema), async (req, res) => {
    const ing = await findOwn(Number(req.params.id), req.userId);
    const { data, warnings, allergens } = toModel(req.body);
    await sequelize.transaction(async transaction => {
        await ing.update(data, { transaction });
        if (allergens) {
            await IngredientAllergen.destroy({ where: { ingredientId: ing.ingredientId }, transaction });
            if (allergens.length) await IngredientAllergen.bulkCreate(allergens.map(allergenId => ({ ingredientId: ing.ingredientId, allergenId })), { transaction });
        }
    });
    // Las recetas que usan el ingrediente cambian: se recalcula su resumen
    const refreshed = await refreshRecipesUsing(ing.ingredientId, await visibleUserIds(req.userId), req.userId);
    res.json({ ...serializeIngredient(await findOwn(ing.ingredientId, req.userId), req.userId), warnings, refreshedRecipes: refreshed });
});

router.put('/:id/allergens', validate(AllergenSetSchema), async (req, res) => {
    const ing = await findOwn(Number(req.params.id), req.userId);
    await sequelize.transaction(async transaction => {
        await IngredientAllergen.destroy({ where: { ingredientId: ing.ingredientId }, transaction });
        await IngredientAllergen.bulkCreate([...new Set(req.body.allergens)].map(allergenId => ({ ingredientId: ing.ingredientId, allergenId })), { transaction });
    });
    res.json(serializeIngredient(await findOwn(ing.ingredientId, req.userId), req.userId));
});

// Duplicar (también sirve para copiar un ingrediente compartido por el obrador)
router.post('/:id/duplicate', async (req, res) => {
    const userIds = await visibleUserIds(req.userId);
    const src = await Ingredient.findOne({ where: { ingredientId: Number(req.params.id), userId: userIds }, include: INGREDIENT_INCLUDE });
    if (!src) throw notFound('Ingrediente');
    const { ingredientId, createdAt, updatedAt, Allergens, Providers, ...data } = src.toJSON();
    const copy = await Ingredient.create({ ...data, name: `${data.name} (copia)`, userId: req.userId });
    if (Allergens?.length) await IngredientAllergen.bulkCreate(Allergens.map(a => ({ ingredientId: copy.ingredientId, allergenId: a.allergenId })));
    res.status(201).json(serializeIngredient(await findOwn(copy.ingredientId, req.userId), req.userId));
});

// Borrar: si está en uso se archiva (se oculta pero las recetas siguen funcionando)
router.delete('/:id', async (req, res) => {
    const ing = await findOwn(Number(req.params.id), req.userId);
    const used = await ingredientUsage(ing.ingredientId);
    if (used > 0) {
        if (req.query.force !== 'archive') throw new HttpError(409, `El ingrediente se usa en ${used} receta(s). Puedes archivarlo para ocultarlo.`, { usedInRecipes: used });
        await ing.update({ archived: true });
        return res.json({ archived: true });
    }
    await sequelize.transaction(async transaction => {
        await IngredientAllergen.destroy({ where: { ingredientId: ing.ingredientId }, transaction });
        await IngredientProvider.destroy({ where: { ingredientId: ing.ingredientId }, transaction });
        await ing.destroy({ transaction });
    });
    res.status(204).end();
});

router.post('/:id/restore', async (req, res) => {
    const ing = await findOwn(Number(req.params.id), req.userId);
    await ing.update({ archived: false });
    res.json(serializeIngredient(ing, req.userId));
});

export default router;

export { HttpError };
