import express from 'express';
import { Family, Recipe } from '../database/index.js';
import validate from '../middleware/validate.js';
import { notFound } from '../middleware/errors.js';
import { FamilySchema } from '../dto/schemas.js';

const router = express.Router();

async function findOwn(id, userId) {
    const fam = await Family.findOne({ where: { id, userId } });
    if (!fam) throw notFound('Familia');
    return fam;
}

router.get('/', async (req, res) => {
    const families = await Family.findAll({ where: { userId: req.userId }, order: [['name', 'ASC']] });
    const counts = await Recipe.count({ where: { userId: req.userId }, group: ['familyId'] });
    const byId = Object.fromEntries(counts.map(c => [c.familyId, Number(c.count)]));
    res.json(families.map(f => ({ ...f.toJSON(), recipeCount: byId[f.id] || 0 })));
});

router.post('/', validate(FamilySchema), async (req, res) => {
    res.status(201).json(await Family.create({ ...req.body, userId: req.userId }));
});

router.put('/:id', validate(FamilySchema), async (req, res) => {
    const fam = await findOwn(Number(req.params.id), req.userId);
    res.json(await fam.update(req.body));
});

// Al borrar una familia sus recetas quedan "sin familia"
router.delete('/:id', async (req, res) => {
    const fam = await findOwn(Number(req.params.id), req.userId);
    await Recipe.update({ familyId: null }, { where: { familyId: fam.id, userId: req.userId } });
    await fam.destroy();
    res.status(204).end();
});

export default router;
