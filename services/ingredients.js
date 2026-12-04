import { Op } from 'sequelize';
import { Ingredient, Allergen, Provider, IngredientAllergen, sequelize } from '../database/index.js';
import { typeInfo, deriveIngredient } from '../domain/ingredient.js';
import { LIBRARY } from '../domain/library.js';
import { ALLERGENS } from '../domain/constants.js';

export const INGREDIENT_INCLUDE = [
    { model: Allergen, through: { attributes: [] } },
    { model: Provider, through: { attributes: ['price', 'reference'] } },
];

/** Convierte un modelo Ingredient (con includes) en un objeto plano para la API. */
export function serializeIngredient(model, userId = null) {
    const i = model.toJSON ? model.toJSON() : model;
    const providers = (i.Providers || []).map(p => ({
        id: p.id, name: p.name, price: p.IngredientProvider?.price ?? null, reference: p.IngredientProvider?.reference ?? null,
    }));
    const priced = providers.filter(p => p.price !== null && p.price !== undefined);
    const cheapest = priced.sort((a, b) => a.price - b.price)[0];
    const type = typeInfo(i.ingredientType);
    return {
        ...i,
        id: i.ingredientId,
        typeName: type.name,
        typeIcon: type.icon,
        allergens: (i.Allergens || []).map(a => ({ id: a.allergenId, name: a.description, code: a.code, icon: a.icon })),
        providers,
        referencePrice: i.pricePerKg,
        pricePerKg: cheapest ? cheapest.price : i.pricePerKg ?? null,
        priceSource: cheapest ? cheapest.name : (i.pricePerKg !== null && i.pricePerKg !== undefined ? 'referencia' : null),
        shared: userId ? i.userId !== userId : false,
        Allergens: undefined,
        Providers: undefined,
    };
}

export async function loadIngredients(userIds, ids = null) {
    const where = { userId: userIds };
    if (ids) where.ingredientId = ids;
    return Ingredient.findAll({ where, include: INGREDIENT_INCLUDE, order: [['name', 'ASC']] });
}

/** Importa la biblioteca base para un usuario (sólo los que no tenga ya). */
export async function importLibrary(userId) {
    const existing = await Ingredient.findAll({ where: { userId }, attributes: ['name'] });
    const names = new Set(existing.map(e => e.name.toLowerCase()));
    const toCreate = LIBRARY.filter(l => !names.has(l.name.toLowerCase()));
    if (!toCreate.length) return 0;
    await sequelize.transaction(async transaction => {
        for (const item of toCreate) {
            const { warnings, ...data } = deriveIngredient(item);
            const created = await Ingredient.create({ ...data, userId }, { transaction });
            const allergenIds = (item.allergens || []).map(code => ALLERGENS.find(a => a.code === code)?.id).filter(Boolean);
            if (allergenIds.length) {
                await IngredientAllergen.bulkCreate(allergenIds.map(allergenId => ({ ingredientId: created.ingredientId, allergenId })), { transaction });
            }
        }
    });
    return toCreate.length;
}

export function nameFilter(q) {
    return q ? { name: { [Op.iLike]: `%${q}%` } } : {};
}
