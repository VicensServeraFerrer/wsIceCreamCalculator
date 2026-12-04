import express from 'express';
import bcrypt from 'bcrypt';
import { User, Recipe, Ingredient, Provider, Family, Production } from '../database/index.js';
import validate from '../middleware/validate.js';
import requireAuth, { signToken } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { RegisterSchema, LoginSchema, PreferencesSchema } from '../dto/schemas.js';
import { importLibrary } from '../services/ingredients.js';

const router = express.Router();

// Registro: crea la cuenta y le copia la biblioteca de ingredientes base
router.post('/register', validate(RegisterSchema), async (req, res) => {
    const { name, email, password, tlf, businessName, importLibrary: withLibrary = true } = req.body;
    const exists = await User.findOne({ where: { email: email.toLowerCase() } });
    if (exists) throw new HttpError(409, 'Ya existe una cuenta con ese email');
    const user = await User.create({
        userName: name, email: email.toLowerCase(), password: await bcrypt.hash(password, 10),
        phoneNum: tlf ?? null, businessName: businessName ?? null, userType: 2,
    });
    const imported = withLibrary ? await importLibrary(user.uuid) : 0;
    res.status(201).json({ uuid: user.uuid, jwt: await signToken(user.uuid), importedIngredients: imported });
});

router.post('/login', validate(LoginSchema), async (req, res) => {
    const user = await User.scope('withPassword').findOne({ where: { email: req.body.email.toLowerCase() } });
    if (!user || !(await bcrypt.compare(req.body.password, user.password))) {
        throw new HttpError(401, 'Email o contraseña incorrectos');
    }
    res.json({ jwt: await signToken(user.uuid) });
});

router.get('/me', requireAuth, async (req, res) => {
    const user = await User.findByPk(req.userId);
    if (!user) throw new HttpError(401, 'Usuario no encontrado');
    const [recipes, ingredients, providers, families, productions] = await Promise.all([
        Recipe.count({ where: { userId: req.userId } }),
        Ingredient.count({ where: { userId: req.userId } }),
        Provider.count({ where: { userId: req.userId } }),
        Family.count({ where: { userId: req.userId } }),
        Production.count({ where: { userId: req.userId } }),
    ]);
    res.json({ ...user.toJSON(), stats: { recipes, ingredients, providers, families, productions } });
});

router.put('/me', requireAuth, validate(PreferencesSchema), async (req, res) => {
    const user = await User.findByPk(req.userId);
    await user.update(req.body);
    res.json(user);
});

export default router;
