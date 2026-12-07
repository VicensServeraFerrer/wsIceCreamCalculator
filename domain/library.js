// =============================================================================
//  Biblioteca de ingredientes base
// -----------------------------------------------------------------------------
//  Valores ORIENTATIVOS (composición media de mercado). Cada usuario recibe una
//  copia editable al registrarse y puede volver a importarla desde la pantalla
//  de ingredientes. Ajusta siempre los valores a la ficha técnica de tus
//  proveedores.
//  Para azúcares, PAC y POD son por 100 g de producto (sacarosa = 100).
// =============================================================================
import { TYPE } from './constants.js';

export const LIBRARY = [
    // ---- Lácteos -------------------------------------------------------------
    { name: 'Leche entera', ingredientType: TYPE.MILK, ST: 12.4, MG: 3.6, LPD: 8.8, allergens: ['milk'] },
    { name: 'Leche desnatada', ingredientType: TYPE.MILK, ST: 9.0, MG: 0.2, LPD: 8.8, allergens: ['milk'] },
    { name: 'Nata 35 %', ingredientType: TYPE.MILK, ST: 40.5, MG: 35, LPD: 5.5, allergens: ['milk'] },
    { name: 'Leche en polvo desnatada', ingredientType: TYPE.MILK, ST: 97, MG: 1, LPD: 96, allergens: ['milk'] },
    { name: 'Mantequilla', ingredientType: TYPE.MILK, ST: 84, MG: 82, LPD: 2, allergens: ['milk'] },
    { name: 'Yogur natural entero', ingredientType: TYPE.MILK, ST: 13, MG: 3.5, LPD: 9.5, allergens: ['milk'] },
    { name: 'Leche condensada', ingredientType: TYPE.MILK, ST: 73, MG: 8, LPD: 20, percentsugar: 45, allergens: ['milk'] },

    // ---- Azúcares ------------------------------------------------------------
    { name: 'Sacarosa', ingredientType: TYPE.SUGAR, ST: 100, PAC: 100, POD: 100 },
    { name: 'Dextrosa', ingredientType: TYPE.SUGAR, ST: 100, PAC: 190, POD: 70 },
    { name: 'Azúcar invertido', ingredientType: TYPE.SUGAR, ST: 75, PAC: 142, POD: 98, description: 'Jarabe al 75 % (PAC 190 / POD 130 sobre sólido)' },
    { name: 'Glucosa atomizada DE 38-40', ingredientType: TYPE.SUGAR, ST: 95, PAC: 90, POD: 45 },
    { name: 'Maltodextrina DE 18', ingredientType: TYPE.SUGAR, ST: 95, PAC: 34, POD: 12 },
    { name: 'Fructosa', ingredientType: TYPE.SUGAR, ST: 100, PAC: 190, POD: 170 },
    { name: 'Miel', ingredientType: TYPE.SUGAR, ST: 80, PAC: 152, POD: 104 },
    { name: 'Trehalosa', ingredientType: TYPE.SUGAR, ST: 90, PAC: 100, POD: 45 },

    // ---- Fruta ---------------------------------------------------------------
    { name: 'Fresa', ingredientType: TYPE.FRUIT, ST: 10, percentsugar: 7, MG: 0.4, orientativeQuantity: 350 },
    { name: 'Frambuesa', ingredientType: TYPE.FRUIT, ST: 14, percentsugar: 4.5, MG: 0.6, orientativeQuantity: 350 },
    { name: 'Plátano', ingredientType: TYPE.FRUIT, ST: 25, percentsugar: 17, MG: 0.3, orientativeQuantity: 300 },
    { name: 'Mango', ingredientType: TYPE.FRUIT, ST: 17, percentsugar: 14, MG: 0.4, orientativeQuantity: 400 },
    { name: 'Zumo de limón', ingredientType: TYPE.FRUIT, ST: 9, percentsugar: 2.5, MG: 0, orientativeQuantity: 250 },

    // ---- Cacao -----------------------------------------------------------------
    { name: 'Cacao en polvo 22 %', ingredientType: TYPE.COCOA, ST: 100, percentsugar: 0, percentCocoa: 78, percentCocoaButter: 22, description: '22 % manteca de cacao + 78 % cacao puro (ejemplo del libro)' },
    { name: 'Chocolate negro 70 %', ingredientType: TYPE.COCOA, ST: 99, percentsugar: 29, percentCocoa: 30, percentCocoaButter: 40, allergens: ['soy'] },
    { name: 'Chocolate con leche 35 %', ingredientType: TYPE.COCOA, ST: 99, percentsugar: 44, percentCocoa: 6, percentCocoaButter: 22, MG: 28, LPD: 20, allergens: ['milk', 'soy'] },

    // ---- Frutos secos ------------------------------------------------------------
    { name: 'Pasta de pistacho pura', ingredientType: TYPE.NUT, ST: 98, percentsugar: 6, MG: 50, orientativeQuantity: 100, allergens: ['nuts'] },
    { name: 'Pasta de avellana tostada', ingredientType: TYPE.NUT, ST: 99, percentsugar: 4, MG: 62, orientativeQuantity: 100, allergens: ['nuts'] },
    { name: 'Pasta de cacahuete', ingredientType: TYPE.NUT, ST: 98, percentsugar: 5, MG: 50, orientativeQuantity: 100, allergens: ['peanuts'] },

    // ---- Especias ----------------------------------------------------------------
    { name: 'Vaina de vainilla', ingredientType: TYPE.SPICE, ST: 80, proportion: 1.5 },
    { name: 'Canela molida', ingredientType: TYPE.SPICE, ST: 90, proportion: 2 },

    // ---- Quesos y salados ------------------------------------------------------
    { name: 'Mascarpone', ingredientType: TYPE.CHEESE, ST: 52, MG: 45, LPD: 6, percentsalt: 0.1, allergens: ['milk'] },
    { name: 'Queso crema', ingredientType: TYPE.CHEESE, ST: 33, MG: 25, LPD: 7, percentsalt: 0.8, allergens: ['milk'] },
    { name: 'Sal fina', ingredientType: TYPE.SALTY, ST: 100, MG: 0, percentsalt: 100 },

    // ---- Alcohol -----------------------------------------------------------------
    { name: 'Ron 40 %', ingredientType: TYPE.ALCOHOL, ST: 0, grade: 40, percentsugar: 0 },
    { name: 'Licor de naranja 40 %', ingredientType: TYPE.ALCOHOL, ST: 25, grade: 40, percentsugar: 25 },
    { name: 'Vino de Oporto', ingredientType: TYPE.ALCOHOL, ST: 12, grade: 20, percentsugar: 10, allergens: ['sulphites'] },

    // ---- Huevo, estabilizantes y otros -----------------------------------------
    { name: 'Yema de huevo', ingredientType: TYPE.EGG, ST: 50, MG: 30, allergens: ['eggs'] },
    { name: 'Neutro para cremas', ingredientType: TYPE.STABILIZER, ST: 95, percentsugar: 0, orientativeQuantity: 4, description: 'Mezcla de espesantes y emulsionantes' },
    { name: 'Neutro para sorbetes', ingredientType: TYPE.STABILIZER, ST: 95, percentsugar: 0, orientativeQuantity: 5 },
    { name: 'Inulina', ingredientType: TYPE.STABILIZER, ST: 95, percentsugar: 0, PAC: 10, POD: 10, orientativeQuantity: 30, description: 'Fibra soluble' },
    { name: 'Aceite de oliva virgen extra', ingredientType: TYPE.GENERIC, ST: 100, MG: 100, MGV: 100 },
    { name: 'Agua', ingredientType: TYPE.GENERIC, ST: 0 },
];
