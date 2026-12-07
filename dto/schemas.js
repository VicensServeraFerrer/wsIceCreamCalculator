// =============================================================================
//  Esquemas de validación (TypeBox) de todos los endpoints
// =============================================================================
import { Type as T } from '@sinclair/typebox';

const Num = (opts = {}) => T.Number(opts);
const OptNum = (opts = {}) => T.Optional(T.Union([T.Number(opts), T.Null()]));
const OptStr = (opts = {}) => T.Optional(T.Union([T.String(opts), T.Null()]));
const Pct = () => OptNum({ minimum: 0, maximum: 100 });
const strict = { additionalProperties: false };

// ---- Usuarios ------------------------------------------------------------------
export const RegisterSchema = T.Object({
    name: T.String({ minLength: 1, maxLength: 100, errorMessage: 'El nombre es obligatorio' }),
    email: T.String({ format: 'email', errorMessage: 'El email no es válido' }),
    password: T.String({ minLength: 6, errorMessage: 'La contraseña debe tener al menos 6 caracteres' }),
    tlf: OptStr(),
    businessName: OptStr(),
    importLibrary: T.Optional(T.Boolean()),
}, strict);

export const LoginSchema = T.Object({
    email: T.String({ format: 'email', errorMessage: 'El email no es válido' }),
    password: T.String({ minLength: 1 }),
}, strict);

export const PreferencesSchema = T.Object({
    userName: T.Optional(T.String({ minLength: 1 })),
    phoneNum: OptStr(),
    businessName: OptStr(),
    defaultServingTemperature: OptNum({ minimum: -30, maximum: 0 }),
    machineCapacity: OptNum({ minimum: 0 }),
    defaultOverrun: OptNum({ minimum: 0, maximum: 150 }),
}, strict);

// ---- Ingredientes -------------------------------------------------------------
export const IngredientSchema = T.Object({
    name: T.String({ minLength: 1, maxLength: 120, errorMessage: 'El nombre es obligatorio' }),
    description: OptStr(),
    ingredientType: T.Integer({ minimum: 1, maximum: 12, errorMessage: 'Tipo de ingrediente no válido' }),
    ST: Num({ minimum: 0, maximum: 100, errorMessage: 'Los sólidos totales deben estar entre 0 y 100' }),
    MG: Pct(), MGV: Pct(), LPD: Pct(),
    percentsugar: Pct(), percentCocoa: Pct(), percentCocoaButter: Pct(), totalCocoa: Pct(), percentsalt: Pct(),
    grade: Pct(),
    PAC: OptNum(), POD: OptNum(),
    proportion: OptNum({ minimum: 0 }),
    orientativeQuantity: OptNum({ minimum: 0 }),
    pricePerKg: OptNum({ minimum: 0 }),
    allergens: T.Optional(T.Array(T.Integer())),
}, strict);

// Vista previa: igual pero sin nombre obligatorio
export const IngredientPreviewSchema = T.Object({
    ...IngredientSchema.properties,
    name: OptStr(),
    ST: OptNum({ minimum: 0, maximum: 100 }),
}, { additionalProperties: true });

export const AllergenSetSchema = T.Object({ allergens: T.Array(T.Integer({ minimum: 1 })) }, strict);

// ---- Proveedores ----------------------------------------------------------------
export const ProviderSchema = T.Object({
    name: T.String({ minLength: 1, errorMessage: 'El nombre es obligatorio' }),
    tlf: OptStr(),
    address: OptStr(),
    email: OptStr(),
    notes: OptStr(),
}, strict);

export const ProviderPriceSchema = T.Object({
    ingredientId: T.Integer(),
    price: Num({ minimum: 0, errorMessage: 'El precio debe ser un número positivo (€/kg)' }),
    reference: OptStr(),
}, strict);

// ---- Familias y perfiles -----------------------------------------------------------
export const FamilySchema = T.Object({
    name: T.String({ minLength: 1, errorMessage: 'El nombre es obligatorio' }),
    description: OptStr(),
    color: OptStr(),
    profileCode: OptStr(),
}, strict);

const Range = T.Object({ min: OptNum(), target: OptNum(), max: OptNum() }, strict);
export const ProfileSchema = T.Object({
    name: T.String({ minLength: 1 }),
    description: OptStr(),
    servingTemperature: OptNum({ minimum: -30, maximum: 0 }),
    targets: T.Record(T.String(), Range),
}, strict);

// ---- Recetas -----------------------------------------------------------------------
const Line = T.Object({
    id: T.Integer({ errorMessage: 'El id del ingrediente debe ser un entero' }),
    quantity: Num({ minimum: 0, errorMessage: 'La cantidad debe ser un número positivo' }),
}, strict);

const ProfileRef = {
    profileId: OptNum(),
    profileCode: OptStr(),
    profile: T.Optional(T.Union([T.Object({ targets: T.Record(T.String(), Range) }, { additionalProperties: true }), T.Null()])),
};

export const RecipeSchema = T.Object({
    name: T.String({ minLength: 1, errorMessage: 'El nombre es obligatorio' }),
    description: OptStr(),
    familyId: OptNum(),
    TS: Num({ minimum: -30, maximum: 0, errorMessage: 'La temperatura de servicio debe estar entre -30 y 0 ºC' }),
    instructions: OptStr(),
    favorite: T.Optional(T.Boolean()),
    ingredients: T.Array(Line, { minItems: 1, errorMessage: 'La receta necesita al menos un ingrediente' }),
    ...ProfileRef,
}, strict);

export const RecipePatchSchema = T.Object({
    name: T.Optional(T.String({ minLength: 1 })),
    description: OptStr(),
    familyId: OptNum(),
    favorite: T.Optional(T.Boolean()),
    instructions: OptStr(),
}, strict);

export const AnalyzeSchema = T.Object({
    TS: Num({ minimum: -30, maximum: 0 }),
    ingredients: T.Array(Line),
    ...ProfileRef,
}, strict);

export const OptimizeSchema = T.Object({
    TS: Num({ minimum: -30, maximum: 0 }),
    batch: T.Optional(Num({ minimum: 1, maximum: 1000000 })),
    mode: T.Optional(T.Union([T.Literal('balance'), T.Literal('cost')])),
    ignore: T.Optional(T.Array(T.String())),
    ingredients: T.Array(T.Object({
        id: T.Integer(),
        fixed: OptNum({ minimum: 0 }),
        min: OptNum({ minimum: 0 }),
        max: OptNum({ minimum: 0 }),
    }, strict), { minItems: 1, errorMessage: 'Añade al menos un ingrediente' }),
    ...ProfileRef,
}, strict);

// Compatibilidad con el endpoint original /recipe/calculate
export const LegacyCalculateSchema = T.Object({
    name: T.Optional(T.String()),
    description: OptStr(),
    familyId: OptNum(),
    POD: OptNum(), MG: OptNum(), ST: OptNum(), LPD: OptNum(), percentCocoa: OptNum(),
    TS: Num(),
    ingredients: T.Array(T.Object({ id: T.Integer(), quantity: OptNum() })),
}, { additionalProperties: true });

export const ProductionSchema = T.Object({
    recipeId: T.Integer(),
    mode: T.Optional(T.Union([T.Literal('mass'), T.Literal('volume')])),
    amount: Num({ exclusiveMinimum: 0, errorMessage: 'Indica una cantidad mayor que 0' }),
    overrun: OptNum({ minimum: 0, maximum: 150 }),
    machineCapacity: OptNum({ minimum: 0 }),
    notes: OptStr(),
    save: T.Optional(T.Boolean()),
}, strict);
