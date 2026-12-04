// Datos de referencia para el front: tipos, campos, parámetros, perfiles,
// coeficientes del método y alérgenos.
import express from 'express';
import { INGREDIENT_TYPES, PARAMETERS, DEFAULT_PROFILES, ALLERGENS, COEF, SERVING, THRESHOLDS } from '../domain/constants.js';
import { FIELDS_BY_TYPE, FIELD_META } from '../domain/ingredient.js';
import { pacTargetForTemperature, temperatureForPAC } from '../domain/serving.js';

const router = express.Router();

router.get('/', (req, res) => {
    res.json({
        ingredientTypes: INGREDIENT_TYPES,
        fieldsByType: FIELDS_BY_TYPE,
        fieldMeta: FIELD_META,
        parameters: PARAMETERS,
        profiles: DEFAULT_PROFILES,
        allergens: ALLERGENS,
        coefficients: COEF,
        serving: SERVING,
        thresholds: THRESHOLDS,
    });
});

// PAC objetivo para una temperatura (?t=-12) o temperatura ideal para un PAC (?pac=300)
router.get('/serving', (req, res) => {
    if (req.query.pac !== undefined) return res.json({ pac: Number(req.query.pac), temperature: temperatureForPAC(Number(req.query.pac)) });
    res.json(pacTargetForTemperature(Number(req.query.t ?? -11)));
});

export default router;
