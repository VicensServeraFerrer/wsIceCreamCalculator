// Aplicación Express (separada de index.js para poder testearla)
import express from 'express';
import path from 'node:path';
import config from './config/index.js';
import requireAuth from './middleware/auth.js';
import { errorHandler } from './middleware/errors.js';
import authRouter from './routes/auth.router.js';
import metaRouter from './routes/meta.router.js';
import ingredientRouter from './routes/ingredient.router.js';
import recipeRouter from './routes/recipe.router.js';
import familyRouter from './routes/family.router.js';
import profileRouter from './routes/profile.router.js';
import providerRouter from './routes/provider.router.js';
import allergenRouter from './routes/allergen.router.js';
import productionRouter from './routes/production.router.js';

export function createApp() {
    const app = express();
    app.disable('x-powered-by');
    app.set('trust proxy', 1); // detrás del proxy de Railway
    app.use(express.json({ limit: '1mb' }));

    const api = express.Router();
    api.get('/health', (req, res) => res.json({ ok: true }));
    api.use('/auth', authRouter);
    api.use('/meta', metaRouter);
    api.use('/ingredients', requireAuth, ingredientRouter);
    api.use('/recipes', requireAuth, recipeRouter);
    api.use('/families', requireAuth, familyRouter);
    api.use('/profiles', requireAuth, profileRouter);
    api.use('/providers', requireAuth, providerRouter);
    api.use('/allergens', requireAuth, allergenRouter);
    api.use('/productions', requireAuth, productionRouter);
    api.use((req, res) => res.status(404).json({ error: 'Endpoint no encontrado' }));
    app.use('/api', api);

    // El front reutiliza los módulos puros del dominio (analizador, cálculo de
    // ingredientes) para dar resultados instantáneos sin ir al servidor.
    app.use('/domain', express.static(path.join(config.root, 'domain')));
    app.use(express.static(path.join(config.root, 'UI'), { extensions: ['html'] }));
    app.use(errorHandler);
    return app;
}
