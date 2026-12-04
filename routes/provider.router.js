import express from 'express';
import { Provider, Ingredient, IngredientProvider, sequelize } from '../database/index.js';
import validate from '../middleware/validate.js';
import { notFound } from '../middleware/errors.js';
import { ProviderSchema, ProviderPriceSchema } from '../dto/schemas.js';

const router = express.Router();

async function findOwn(id, userId) {
    const p = await Provider.findOne({
        where: { id, userId },
        include: [{ model: Ingredient, attributes: ['ingredientId', 'name', 'ingredientType'], through: { attributes: ['price', 'reference'] } }],
    });
    if (!p) throw notFound('Proveedor');
    return p;
}

const serialize = p => {
    const j = p.toJSON();
    return {
        ...j,
        ingredients: (j.Ingredients || []).map(i => ({ id: i.ingredientId, name: i.name, ingredientType: i.ingredientType, price: i.IngredientProvider.price, reference: i.IngredientProvider.reference })),
        Ingredients: undefined,
    };
};

router.get('/', async (req, res) => {
    const list = await Provider.findAll({
        where: { userId: req.userId },
        include: [{ model: Ingredient, attributes: ['ingredientId', 'name', 'ingredientType'], through: { attributes: ['price', 'reference'] } }],
        order: [['name', 'ASC']],
    });
    res.json(list.map(serialize));
});

router.get('/:id', async (req, res) => res.json(serialize(await findOwn(Number(req.params.id), req.userId))));

router.post('/', validate(ProviderSchema), async (req, res) => {
    const p = await Provider.create({ ...req.body, userId: req.userId });
    res.status(201).json(serialize(await findOwn(p.id, req.userId)));
});

router.put('/:id', validate(ProviderSchema), async (req, res) => {
    const p = await findOwn(Number(req.params.id), req.userId);
    await p.update(req.body);
    res.json(serialize(await findOwn(p.id, req.userId)));
});

router.delete('/:id', async (req, res) => {
    const p = await findOwn(Number(req.params.id), req.userId);
    await sequelize.transaction(async transaction => {
        await IngredientProvider.destroy({ where: { providerId: p.id }, transaction });
        await p.destroy({ transaction });
    });
    res.status(204).end();
});

// Asocia (o actualiza el precio de) un ingrediente con el proveedor
router.put('/:id/ingredients', validate(ProviderPriceSchema), async (req, res) => {
    const p = await findOwn(Number(req.params.id), req.userId);
    const ing = await Ingredient.findOne({ where: { ingredientId: req.body.ingredientId, userId: req.userId } });
    if (!ing) throw notFound('Ingrediente');
    const existing = await IngredientProvider.findOne({ where: { providerId: p.id, ingredientId: ing.ingredientId } });
    if (existing) await existing.update({ price: req.body.price, reference: req.body.reference ?? null });
    else await IngredientProvider.create({ providerId: p.id, ingredientId: ing.ingredientId, price: req.body.price, reference: req.body.reference ?? null });
    res.json(serialize(await findOwn(p.id, req.userId)));
});

router.delete('/:id/ingredients/:ingredientId', async (req, res) => {
    const p = await findOwn(Number(req.params.id), req.userId);
    await IngredientProvider.destroy({ where: { providerId: p.id, ingredientId: Number(req.params.ingredientId) } });
    res.json(serialize(await findOwn(p.id, req.userId)));
});

export default router;
