// =============================================================================
//  Modelos de base de datos (Sequelize + PostgreSQL)
// -----------------------------------------------------------------------------
//  Se mantienen los nombres de tablas y columnas de la versión original para
//  que una base de datos existente siga funcionando: `sequelize.sync({alter})`
//  sólo añade las columnas y tablas nuevas.
// =============================================================================
import { Sequelize, DataTypes } from 'sequelize';
import config from '../config/index.js';
import { INGREDIENT_TYPES, ALLERGENS } from '../domain/constants.js';

const { db } = config;

const options = {
    dialect: 'postgres',
    logging: db.logging ? console.log : false,
    pool: { max: 10, min: 0, idle: 10000, acquire: 30000 },
    ...(db.ssl ? { dialectOptions: { ssl: { require: true, rejectUnauthorized: false } } } : {}),
};

export const sequelize = db.url
    ? new Sequelize(db.url, options)
    : new Sequelize(db.name, db.user, db.password, { ...options, host: db.host, port: db.port });

const FLOAT = () => ({ type: DataTypes.FLOAT, allowNull: true });

// ---- Usuarios ----------------------------------------------------------------
export const UserType = sequelize.define('UserType', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    typeName: { type: DataTypes.STRING, allowNull: false },
});

export const User = sequelize.define('User', {
    uuid: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userName: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false },
    password: { type: DataTypes.STRING, allowNull: false },
    phoneNum: { type: DataTypes.STRING },
    userType: { type: DataTypes.INTEGER, allowNull: false, references: { model: UserType, key: 'id' } },
    // Preferencias de trabajo
    defaultServingTemperature: { type: DataTypes.FLOAT, defaultValue: -11 },
    machineCapacity: { type: DataTypes.FLOAT, allowNull: true },      // kg por tanda
    defaultOverrun: { type: DataTypes.FLOAT, defaultValue: 30 },      // %
    businessName: { type: DataTypes.STRING, allowNull: true },
}, {
    // índice único en lugar de `unique: true` (evita que sync({alter}) cree
    // una restricción nueva en cada arranque)
    indexes: [{ unique: true, fields: ['email'] }],
    defaultScope: { attributes: { exclude: ['password'] } },
    scopes: { withPassword: { attributes: { include: ['password'] } } },
});

// Relación "obrador (gUser) → usuarios (tUser)" que permite compartir recetas
export const UserRelation = sequelize.define('UserRelation', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
});

// ---- Familias y perfiles --------------------------------------------------------
export const Family = sequelize.define('Family', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.UUID, allowNull: false, references: { model: User, key: 'uuid' } },
    name: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.STRING },
    color: { type: DataTypes.STRING, allowNull: true },
    profileCode: { type: DataTypes.STRING, allowNull: true },  // perfil de balanceo sugerido
});

export const Profile = sequelize.define('Profile', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.UUID, allowNull: false, references: { model: User, key: 'uuid' } },
    name: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.STRING },
    servingTemperature: { type: DataTypes.FLOAT, defaultValue: -11 },
    targets: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
});

// ---- Recetas ----------------------------------------------------------------------
export const Recipe = sequelize.define('Recipe', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING, allowNull: false },
    familyId: { type: DataTypes.INTEGER, allowNull: true, references: { model: Family, key: 'id' } },
    userId: { type: DataTypes.UUID, allowNull: false, references: { model: User, key: 'uuid' } },
    description: { type: DataTypes.STRING },
    // Resumen del balanceo (se recalcula al guardar). Nombres originales:
    PACTotal: FLOAT(),
    PODTotal: FLOAT(),
    MGTotal: FLOAT(),
    STTotal: FLOAT(),
    LPDTotal: FLOAT(),
    percentCocoa: FLOAT(),
    TS: { type: DataTypes.FLOAT },            // temperatura de servicio (ºC)
    price: FLOAT(),                             // coste por kg de mezcla
    // Nuevos
    sugarsTotal: FLOAT(),
    otherSolidsTotal: FLOAT(),
    score: FLOAT(),
    energy: FLOAT(),                            // kcal / 100 g
    totalMass: FLOAT(),                         // g de la receta base
    profileCode: { type: DataTypes.STRING, allowNull: true },
    profileId: { type: DataTypes.INTEGER, allowNull: true, references: { model: Profile, key: 'id' } },
    instructions: { type: DataTypes.TEXT, allowNull: true },
    favorite: { type: DataTypes.BOOLEAN, defaultValue: false },
});

// ---- Ingredientes -------------------------------------------------------------------
export const Type = sequelize.define('Type', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING, allowNull: false },
});

export const Ingredient = sequelize.define('Ingredient', {
    ingredientId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.UUID, allowNull: false, references: { model: User, key: 'uuid' } },
    name: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.STRING },
    ingredientType: { type: DataTypes.INTEGER, allowNull: true, references: { model: Type, key: 'id' } },
    ST: FLOAT(),
    LPD: FLOAT(),
    MG: FLOAT(),
    PAC: FLOAT(),
    POD: FLOAT(),
    percentsugar: FLOAT(),
    percentCocoa: FLOAT(),
    percentCocoaButter: FLOAT(),
    CantMax18: FLOAT(),
    CantMax11: FLOAT(),
    proportion: FLOAT(),
    percentsalt: FLOAT(),
    grade: FLOAT(),
    orientativeQuantity: FLOAT(),
    // Nuevos
    MGV: FLOAT(),
    lactose: FLOAT(),
    otherSolids: FLOAT(),
    water: FLOAT(),
    alcohol: FLOAT(),
    pacSource: { type: DataTypes.STRING, defaultValue: 'calculated' },
    podSource: { type: DataTypes.STRING, defaultValue: 'calculated' },
    pricePerKg: FLOAT(),                         // precio de referencia (€/kg)
    archived: { type: DataTypes.BOOLEAN, defaultValue: false },
});

export const IngredientRecipe = sequelize.define('IngredientRecipe', {
    ingredientId: { type: DataTypes.INTEGER, references: { model: Ingredient, key: 'ingredientId' } },
    recipeId: { type: DataTypes.INTEGER, references: { model: Recipe, key: 'id' } },
    quantity: { type: DataTypes.FLOAT },
    position: { type: DataTypes.INTEGER, defaultValue: 0 },
});

// ---- Proveedores ---------------------------------------------------------------------
export const Provider = sequelize.define('Provider', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.UUID, allowNull: false, references: { model: User, key: 'uuid' } },
    name: { type: DataTypes.STRING, allowNull: false },
    tlf: { type: DataTypes.STRING },
    address: { type: DataTypes.STRING },
    email: { type: DataTypes.STRING, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
});

export const IngredientProvider = sequelize.define('IngredientProvider', {
    ingredientId: { type: DataTypes.INTEGER, references: { model: Ingredient, key: 'ingredientId' } },
    providerId: { type: DataTypes.INTEGER, references: { model: Provider, key: 'id' } },
    price: { type: DataTypes.FLOAT },          // €/kg
    reference: { type: DataTypes.STRING, allowNull: true },  // código de artículo
});

// ---- Alérgenos ---------------------------------------------------------------------------
export const Allergen = sequelize.define('Allergen', {
    allergenId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    description: { type: DataTypes.STRING },
    code: { type: DataTypes.STRING },
    icon: { type: DataTypes.STRING },
    img: { type: DataTypes.BLOB },
});

export const IngredientAllergen = sequelize.define('IngredientAllergen', {
    ingredientId: { type: DataTypes.INTEGER, references: { model: Ingredient, key: 'ingredientId' } },
    allergenId: { type: DataTypes.INTEGER, references: { model: Allergen, key: 'allergenId' } },
});

// ---- Registro de producción (trazabilidad de lotes) -----------------------------
export const Production = sequelize.define('Production', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.UUID, allowNull: false, references: { model: User, key: 'uuid' } },
    recipeId: { type: DataTypes.INTEGER, allowNull: true, references: { model: Recipe, key: 'id' } },
    recipeName: { type: DataTypes.STRING, allowNull: false },
    lot: { type: DataTypes.STRING, allowNull: false },
    mixKg: FLOAT(),
    finishedLitres: FLOAT(),
    overrun: FLOAT(),
    batches: { type: DataTypes.INTEGER, defaultValue: 1 },
    cost: FLOAT(),
    lines: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    notes: { type: DataTypes.TEXT, allowNull: true },
    producedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
});

// ---- Relaciones -----------------------------------------------------------------------------
UserType.hasMany(User, { foreignKey: 'userType' });
User.hasMany(Family, { foreignKey: 'userId' });
User.hasMany(Ingredient, { foreignKey: 'userId' });
User.hasMany(Recipe, { foreignKey: 'userId' });
User.hasMany(Provider, { foreignKey: 'userId' });
User.hasMany(Profile, { foreignKey: 'userId' });
User.hasMany(Production, { foreignKey: 'userId' });
User.belongsToMany(User, { as: 'TUsers', through: UserRelation, foreignKey: 'tUserId', otherKey: 'gUserId' });
User.belongsToMany(User, { as: 'GUsers', through: UserRelation, foreignKey: 'gUserId', otherKey: 'tUserId' });
Family.hasMany(Recipe, { foreignKey: 'familyId' });
Recipe.belongsTo(Family, { foreignKey: 'familyId' });
Type.hasMany(Ingredient, { foreignKey: 'ingredientType' });
Recipe.belongsToMany(Ingredient, { through: IngredientRecipe, foreignKey: 'recipeId', otherKey: 'ingredientId' });
Ingredient.belongsToMany(Recipe, { through: IngredientRecipe, foreignKey: 'ingredientId', otherKey: 'recipeId' });
Ingredient.belongsToMany(Allergen, { through: IngredientAllergen, foreignKey: 'ingredientId', otherKey: 'allergenId' });
Allergen.belongsToMany(Ingredient, { through: IngredientAllergen, foreignKey: 'allergenId', otherKey: 'ingredientId' });
Ingredient.belongsToMany(Provider, { through: IngredientProvider, foreignKey: 'ingredientId', otherKey: 'providerId' });
Provider.belongsToMany(Ingredient, { through: IngredientProvider, foreignKey: 'providerId', otherKey: 'ingredientId' });
Recipe.hasMany(Production, { foreignKey: 'recipeId' });

// ---- Inicialización -----------------------------------------------------------------------
export async function initDatabase({ alter = process.env.DB_SYNC !== 'safe' } = {}) {
    await sequelize.authenticate();
    await sequelize.sync({ alter });

    // Datos maestros (idempotente)
    await UserType.bulkCreate(
        [{ id: 1, typeName: 'Obrador / grupo' }, { id: 2, typeName: 'Heladero' }],
        { updateOnDuplicate: ['typeName'] },
    );
    await Type.bulkCreate(
        INGREDIENT_TYPES.map(t => ({ id: t.id, name: t.name })),
        { updateOnDuplicate: ['name'] },
    );
    await Allergen.bulkCreate(
        ALLERGENS.map(a => ({ allergenId: a.id, description: a.name, code: a.code, icon: a.icon })),
        { updateOnDuplicate: ['description', 'code', 'icon'] },
    );
    // Ajusta las secuencias tras insertar ids explícitos
    for (const [table, col] of [['UserTypes', 'id'], ['Types', 'id'], ['Allergens', 'allergenId']]) {
        await sequelize.query(`SELECT setval(pg_get_serial_sequence('"${table}"', '${col}'), (SELECT COALESCE(MAX("${col}"), 1) FROM "${table}"))`);
    }
}

export default {
    sequelize, UserType, User, UserRelation, Family, Profile, Recipe, Type, Ingredient,
    IngredientRecipe, Provider, IngredientProvider, Allergen, IngredientAllergen, Production,
};
