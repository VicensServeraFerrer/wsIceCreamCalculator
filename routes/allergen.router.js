import express from 'express';
import { Allergen } from '../database/index.js';

const router = express.Router();

router.get('/', async (req, res) => {
    const list = await Allergen.findAll({ attributes: ['allergenId', 'description', 'code', 'icon'], order: [['allergenId', 'ASC']] });
    res.json(list.map(a => ({ id: a.allergenId, name: a.description, code: a.code, icon: a.icon })));
});

export default router;
