// Perfiles de balanceo: los predefinidos (método Corvitto) + los del usuario
import express from 'express';
import { Profile, Recipe } from '../database/index.js';
import validate from '../middleware/validate.js';
import { notFound } from '../middleware/errors.js';
import { ProfileSchema } from '../dto/schemas.js';
import { DEFAULT_PROFILES } from '../domain/constants.js';

const router = express.Router();

router.get('/', async (req, res) => {
    const own = await Profile.findAll({ where: { userId: req.userId }, order: [['name', 'ASC']] });
    res.json([
        ...DEFAULT_PROFILES.map(p => ({ ...p, id: null, isDefault: true })),
        ...own.map(p => ({ ...p.toJSON(), isDefault: false })),
    ]);
});

router.post('/', validate(ProfileSchema), async (req, res) => {
    res.status(201).json(await Profile.create({ ...req.body, userId: req.userId }));
});

router.put('/:id', validate(ProfileSchema), async (req, res) => {
    const p = await Profile.findOne({ where: { id: Number(req.params.id), userId: req.userId } });
    if (!p) throw notFound('Perfil');
    res.json(await p.update(req.body));
});

router.delete('/:id', async (req, res) => {
    const p = await Profile.findOne({ where: { id: Number(req.params.id), userId: req.userId } });
    if (!p) throw notFound('Perfil');
    await Recipe.update({ profileId: null, profileCode: 'cream' }, { where: { profileId: p.id } });
    await p.destroy();
    res.status(204).end();
});

export default router;
