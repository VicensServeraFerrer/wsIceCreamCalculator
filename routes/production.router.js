// Producción: hoja de producción escalada y registro de lotes
import express from 'express';
import { Op } from 'sequelize';
import { Production, User } from '../database/index.js';
import validate from '../middleware/validate.js';
import { notFound } from '../middleware/errors.js';
import { ProductionSchema } from '../dto/schemas.js';
import { scaleRecipe } from '../domain/production.js';
import { visibleUserIds } from '../services/access.js';
import { loadFullRecipe } from '../services/recipes.js';

const router = express.Router();

function lotCode(date = new Date(), seq = 1) {
    const d = date.toISOString().slice(0, 10).replaceAll('-', '');
    return `L${d}-${String(seq).padStart(2, '0')}`;
}

router.get('/', async (req, res) => {
    const where = { userId: req.userId };
    if (req.query.recipeId) where.recipeId = Number(req.query.recipeId);
    res.json(await Production.findAll({ where, order: [['producedAt', 'DESC']], limit: Number(req.query.limit) || 200 }));
});

// Calcula la hoja de producción; si save=true además registra el lote
router.post('/', validate(ProductionSchema), async (req, res) => {
    const userIds = await visibleUserIds(req.userId);
    const recipe = await loadFullRecipe(req.body.recipeId, userIds, req.userId);
    const user = await User.findByPk(req.userId);
    const params = {
        mode: req.body.mode ?? 'mass',
        amount: req.body.amount,
        overrun: req.body.overrun ?? user.defaultOverrun ?? 30,
        machineCapacity: req.body.machineCapacity ?? user.machineCapacity ?? null,
    };
    const sheet = scaleRecipe(recipe.lines, params);
    const result = {
        recipe: { id: recipe.id, name: recipe.name, TS: recipe.TS, allergens: recipe.analysis.allergens, score: recipe.analysis.score },
        params, ...sheet,
    };
    if (req.body.save) {
        const start = new Date(); start.setHours(0, 0, 0, 0);
        const today = await Production.count({ where: { userId: req.userId, producedAt: { [Op.gte]: start } } });
        const saved = await Production.create({
            userId: req.userId, recipeId: recipe.shared ? null : recipe.id, recipeName: recipe.name,
            lot: lotCode(new Date(), today + 1), mixKg: sheet.mixKg, finishedLitres: sheet.finishedLitres,
            overrun: sheet.overrun, batches: sheet.batches.length, cost: sheet.costComplete ? sheet.cost : null,
            lines: sheet.lines, notes: req.body.notes ?? null,
        });
        result.production = saved;
    }
    res.status(req.body.save ? 201 : 200).json(result);
});

router.delete('/:id', async (req, res) => {
    const p = await Production.findOne({ where: { id: Number(req.params.id), userId: req.userId } });
    if (!p) throw notFound('Lote');
    await p.destroy();
    res.status(204).end();
});

export default router;
