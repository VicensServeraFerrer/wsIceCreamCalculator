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
    { name: 'Leche entera', ingredientType: TYPE.MILK, ST: 12, MG: 3.6, LPD: 8.4, allergens: ['milk'] },
    // Tabla general de ingredientes del libro (pp. 410-411)
    { name: 'Leche semidesnatada', ingredientType: TYPE.MILK, ST: 10.2, MG: 1.8, LPD: 8.4, allergens: ['milk'] },
    { name: 'Leche desnatada', ingredientType: TYPE.MILK, ST: 8.4, MG: 0, LPD: 8.4, allergens: ['milk'] },
    { name: 'Nata 35 %', ingredientType: TYPE.MILK, ST: 41, MG: 35, LPD: 6, allergens: ['milk'] },
    { name: 'Nata 36 %', ingredientType: TYPE.MILK, ST: 42, MG: 36, LPD: 6, allergens: ['milk'] },
    { name: 'Nata 38 %', ingredientType: TYPE.MILK, ST: 44, MG: 38, LPD: 6, allergens: ['milk'] },
    { name: 'Crema de leche 18 %', ingredientType: TYPE.MILK, ST: 24, MG: 18, LPD: 6, allergens: ['milk'] },
    { name: 'Leche en polvo desnatada', ingredientType: TYPE.MILK, ST: 100, MG: 0, LPD: 100, allergens: ['milk'] },
    { name: 'Leche en polvo semidesnatada', ingredientType: TYPE.MILK, ST: 100, MG: 11, LPD: 89, allergens: ['milk'] },
    { name: 'Leche en polvo 22 % grasa', ingredientType: TYPE.MILK, ST: 100, MG: 22, LPD: 78, allergens: ['milk'] },
    { name: 'Yogur natural entero', ingredientType: TYPE.MILK, ST: 15, MG: 3.6, LPD: 9.6, allergens: ['milk'] },
    { name: 'Yogur semidesnatado', ingredientType: TYPE.MILK, ST: 13.2, MG: 1.8, LPD: 9.6, allergens: ['milk'] },
    { name: 'Yogur desnatado', ingredientType: TYPE.MILK, ST: 12.4, MG: 0, LPD: 9.6, allergens: ['milk'] },
    // Otros lácteos (valores de mercado, no figuran en el libro)
    { name: 'Mantequilla', ingredientType: TYPE.MILK, ST: 84, MG: 82, LPD: 2, allergens: ['milk'] },
    { name: 'Leche condensada', ingredientType: TYPE.MILK, ST: 73, MG: 8, LPD: 20, percentsugar: 45, allergens: ['milk'] },

    // ---- Azúcares ------------------------------------------------------------
    { name: 'Sacarosa', ingredientType: TYPE.SUGAR, ST: 100, PAC: 100, POD: 100 },
    { name: 'Dextrosa', ingredientType: TYPE.SUGAR, ST: 100, PAC: 190, POD: 70 },
    { name: 'Azúcar invertido', ingredientType: TYPE.SUGAR, ST: 75, PAC: 190, POD: 130, description: 'Jarabe al 75 % de sólidos. PAC 190 y POD 130 por 100 g de producto (libro)' },
    { name: 'Jarabe de glucosa 62 DE', ingredientType: TYPE.SUGAR, ST: 80, PAC: 120, POD: 64 },
    { name: 'Jarabe de glucosa 44 DE', ingredientType: TYPE.SUGAR, ST: 80, PAC: 90, POD: 52 },
    { name: 'Glucosa atomizada DE 38-40', ingredientType: TYPE.SUGAR, ST: 100, PAC: 45, POD: 24 },
    { name: 'Glucosa atomizada 21 DE', ingredientType: TYPE.SUGAR, ST: 100, PAC: 0, POD: 10, description: 'Dulzor 10; el libro no le asigna PAC' },
    { name: 'Maltodextrina DE 18', ingredientType: TYPE.SUGAR, ST: 100, PAC: 0, POD: 5, description: 'Prácticamente almidón: el libro no le asigna PAC. Útil como espesante' },
    { name: 'Fructosa', ingredientType: TYPE.SUGAR, ST: 100, PAC: 190, POD: 170 },
    { name: 'Miel', ingredientType: TYPE.SUGAR, ST: 80, PAC: 190, POD: 130, description: 'Azúcar invertido natural: mismas propiedades que el azúcar invertido' },
    { name: 'Caramelo', ingredientType: TYPE.SUGAR, ST: 100, PAC: 100, POD: 100, description: 'Azúcar caramelizado (libro: como la sacarosa)' },
    { name: 'Lactosa', ingredientType: TYPE.SUGAR, ST: 100, PAC: 100, POD: 16, allergens: ['milk'] },
    { name: 'Trehalosa', ingredientType: TYPE.SUGAR, ST: 90, PAC: 100, POD: 45 },

    // ---- Fruta ---------------------------------------------------------------
    // Azúcar (%) y gramos por kg de mezcla según las tablas del libro (pp. 190-191
    // y 410-411). Como en el libro, los sólidos de la fruta son sus azúcares.
    { name: 'Zumo de limón', ingredientType: TYPE.FRUIT, ST: 5, percentsugar: 5, MG: 0, orientativeQuantity: 300 },
    { name: 'Zumo de lima', ingredientType: TYPE.FRUIT, ST: 5, percentsugar: 5, MG: 0, orientativeQuantity: 250 },
    { name: 'Zumo de pomelo', ingredientType: TYPE.FRUIT, ST: 11, percentsugar: 11, MG: 0, orientativeQuantity: 400 },
    { name: 'Zumo de naranja', ingredientType: TYPE.FRUIT, ST: 14, percentsugar: 14, MG: 0 },
    { name: 'Zumo de mandarina', ingredientType: TYPE.FRUIT, ST: 9, percentsugar: 9, MG: 0, orientativeQuantity: 450 },
    { name: 'Fresa', ingredientType: TYPE.FRUIT, ST: 8, percentsugar: 8, MG: 0, orientativeQuantity: 500 },
    { name: 'Frambuesa', ingredientType: TYPE.FRUIT, ST: 8, percentsugar: 8, MG: 0, orientativeQuantity: 400 },
    { name: 'Mora', ingredientType: TYPE.FRUIT, ST: 12, percentsugar: 12, MG: 0, orientativeQuantity: 400 },
    { name: 'Plátano', ingredientType: TYPE.FRUIT, ST: 20, percentsugar: 20, MG: 0, orientativeQuantity: 350 },
    { name: 'Mango', ingredientType: TYPE.FRUIT, ST: 10, percentsugar: 10, MG: 0, orientativeQuantity: 450 },
    { name: 'Piña', ingredientType: TYPE.FRUIT, ST: 13, percentsugar: 13, MG: 0, orientativeQuantity: 450 },
    { name: 'Melocotón', ingredientType: TYPE.FRUIT, ST: 11, percentsugar: 11, MG: 0, orientativeQuantity: 500 },
    { name: 'Pera', ingredientType: TYPE.FRUIT, ST: 13, percentsugar: 13, MG: 0, orientativeQuantity: 500 },
    { name: 'Manzana', ingredientType: TYPE.FRUIT, ST: 12, percentsugar: 12, MG: 0, orientativeQuantity: 500 },
    { name: 'Albaricoque', ingredientType: TYPE.FRUIT, ST: 12, percentsugar: 12, MG: 0 },
    { name: 'Pulpa de fruta de la pasión', ingredientType: TYPE.FRUIT, ST: 7, percentsugar: 7, MG: 0, orientativeQuantity: 400 },
    { name: 'Cereza', ingredientType: TYPE.FRUIT, ST: 14, percentsugar: 14, MG: 0, orientativeQuantity: 450 },
    { name: 'Kiwi', ingredientType: TYPE.FRUIT, ST: 8, percentsugar: 8, MG: 0, orientativeQuantity: 500 },
    { name: 'Higo', ingredientType: TYPE.FRUIT, ST: 14, percentsugar: 14, MG: 0, orientativeQuantity: 400 },
    { name: 'Uva', ingredientType: TYPE.FRUIT, ST: 16, percentsugar: 16, MG: 0, orientativeQuantity: 500 },
    { name: 'Sandía', ingredientType: TYPE.FRUIT, ST: 6, percentsugar: 6, MG: 0, orientativeQuantity: 700 },
    { name: 'Papaya', ingredientType: TYPE.FRUIT, ST: 8, percentsugar: 8, MG: 0, orientativeQuantity: 500 },
    { name: 'Arándano', ingredientType: TYPE.FRUIT, ST: 8, percentsugar: 8, MG: 0 },

    // ---- Cacao -----------------------------------------------------------------
    { name: 'Cacao en polvo 22 %', ingredientType: TYPE.COCOA, ST: 100, percentsugar: 0, percentCocoa: 78, percentCocoaButter: 22, description: '22 % manteca de cacao + 78 % cacao puro (ejemplo del libro)' },
    { name: 'Chocolate negro 70 %', ingredientType: TYPE.COCOA, ST: 100, percentsugar: 30, totalCocoa: 70, percentCocoa: 28, percentCocoaButter: 42, description: '70 % de pasta de cacao (42 % manteca + 28 % cacao puro) + 30 % azúcar (libro)', allergens: ['soy'] },
    { name: 'Cobertura negra 65 %', ingredientType: TYPE.COCOA, ST: 100, percentsugar: 35, totalCocoa: 65, percentCocoa: 25, percentCocoaButter: 40, description: 'Libro: 40 % manteca, 35 % azúcar → PAC −46', allergens: ['soy'] },
    { name: 'Cobertura negra 60 %', ingredientType: TYPE.COCOA, ST: 100, percentsugar: 40, totalCocoa: 60, percentCocoa: 22, percentCocoaButter: 38, description: 'Libro: 38 % manteca, 40 % azúcar → PAC −34', allergens: ['soy'] },
    { name: 'Cobertura negra 55 %', ingredientType: TYPE.COCOA, ST: 100, percentsugar: 45, totalCocoa: 55, percentCocoa: 20, percentCocoaButter: 35, description: 'Libro: 35 % manteca, 45 % azúcar → PAC −23', allergens: ['soy'] },
    { name: 'Cobertura de leche 40 %', ingredientType: TYPE.COCOA, ST: 100, percentsugar: 35, MG: 41, LPD: 19, totalCocoa: 40, percentCocoa: 5, percentCocoaButter: 35, description: 'Libro: MG 41, dulzor 35, LPD 19 → PAC +4. Reparto manteca/cacao puro deducido del PAC del libro', allergens: ['milk', 'soy'] },
    { name: 'Chocolate blanco', ingredientType: TYPE.COCOA, ST: 100, percentsugar: 45, MG: 40, LPD: 15, percentCocoa: 0, percentCocoaButter: 30, description: 'Libro: MG 40, dulzor 45, LPD 15 → PAC +25. Manteca deducida del PAC del libro', allergens: ['milk', 'soy'] },
    { name: 'Manteca de cacao', ingredientType: TYPE.COCOA, ST: 100, percentsugar: 0, MG: 100, percentCocoa: 0, percentCocoaButter: 100, description: 'Libro: PAC −90 por 100 g' },

    // ---- Frutos secos ------------------------------------------------------------
    // Tabla general de ingredientes del libro (p. 411): grasa y endurecimiento
    // por 100 g (grasa vegetal · 1,4). Pastas 100 % puras, sin azúcar.
    { name: 'Pasta de avellana tostada', ingredientType: TYPE.NUT, ST: 100, percentsugar: 0, MG: 65, orientativeQuantity: 100, allergens: ['nuts'], description: 'Libro: 65 % grasa → −91 de PAC por 100 g' },
    { name: 'Pasta de almendra', ingredientType: TYPE.NUT, ST: 100, percentsugar: 0, MG: 60, orientativeQuantity: 100, allergens: ['nuts'], description: 'Libro: 60 % grasa → −84 de PAC por 100 g' },
    { name: 'Pasta de nuez', ingredientType: TYPE.NUT, ST: 100, percentsugar: 0, MG: 64, orientativeQuantity: 100, allergens: ['nuts'], description: 'Libro: 64 % grasa → −90 de PAC por 100 g' },
    { name: 'Pasta de piñones', ingredientType: TYPE.NUT, ST: 100, percentsugar: 0, MG: 62, orientativeQuantity: 100, allergens: ['nuts'], description: 'Libro: 62 % grasa → −87 de PAC por 100 g' },
    { name: 'Pasta de pistacho pura', ingredientType: TYPE.NUT, ST: 100, percentsugar: 0, MG: 50, orientativeQuantity: 100, allergens: ['nuts'], description: 'Libro: 50 % grasa → −70 de PAC por 100 g' },
    { name: 'Pasta de turrón 50 % almendra', ingredientType: TYPE.NUT, ST: 100, percentsugar: 40, MG: 30, orientativeQuantity: 120, allergens: ['nuts'], description: 'Libro: 50 % almendra + 40 % azúcar; el azúcar compensa la grasa (−42 + 40 = −2)' },
    { name: 'Pasta de cacahuete', ingredientType: TYPE.NUT, ST: 100, percentsugar: 0, MG: 50, orientativeQuantity: 100, allergens: ['peanuts'], description: 'Libro: 50 % grasa → −70 de PAC por 100 g' },

    // ---- Especias ----------------------------------------------------------------
    { name: 'Vaina de vainilla', ingredientType: TYPE.SPICE, ST: 80, proportion: 1.5 },
    { name: 'Canela molida', ingredientType: TYPE.SPICE, ST: 90, proportion: 2 },
    { name: 'Café liofilizado', ingredientType: TYPE.GENERIC, ST: 100 },
    { name: 'Café expreso', ingredientType: TYPE.GENERIC, ST: 0, description: 'El libro lo cuenta como agua' },
    { name: 'Infusión (canela, hierbas aromáticas)', ingredientType: TYPE.GENERIC, ST: 0, description: 'El libro la cuenta como agua' },

    // ---- Quesos y salados ------------------------------------------------------
    { name: 'Mascarpone', ingredientType: TYPE.CHEESE, ST: 52, MG: 45, LPD: 6, percentsalt: 0.1, allergens: ['milk'] },
    { name: 'Queso crema', ingredientType: TYPE.CHEESE, ST: 33, MG: 25, LPD: 7, percentsalt: 0.8, allergens: ['milk'] },
    { name: 'Sal fina', ingredientType: TYPE.SALTY, ST: 100, MG: 0, percentsalt: 100 },
    // Cremas saladas: tabla general del libro (p. 411). En los quesos la LPD
    // cuenta como leche en polvo (máx. 10 % en la mezcla).
    { name: 'Roquefort', ingredientType: TYPE.CHEESE, ST: 55, MG: 32, LPD: 23, allergens: ['milk'] },
    { name: 'Manchego curado', ingredientType: TYPE.CHEESE, ST: 65, MG: 32, LPD: 33, allergens: ['milk'] },
    { name: 'Cabrales', ingredientType: TYPE.CHEESE, ST: 56, MG: 33, LPD: 23, allergens: ['milk'] },
    { name: 'Parmesano', ingredientType: TYPE.CHEESE, ST: 71, MG: 28, LPD: 43, allergens: ['milk'] },
    { name: 'Gorgonzola', ingredientType: TYPE.CHEESE, ST: 71, MG: 29, LPD: 28, allergens: ['milk'] },
    { name: 'Foie gras mi-cuit', ingredientType: TYPE.SALTY, ST: 61, MG: 42 },
    { name: 'Salmón ahumado', ingredientType: TYPE.SALTY, ST: 31, MG: 12, allergens: ['fish'] },
    { name: 'Caviar', ingredientType: TYPE.SALTY, ST: 43, MG: 16, allergens: ['fish'] },
    { name: 'Anchoas', ingredientType: TYPE.SALTY, ST: 34, MG: 13, allergens: ['fish'] },
    { name: 'Arenques salados', ingredientType: TYPE.SALTY, ST: 52, MG: 16, allergens: ['fish'] },
    { name: 'Setas', ingredientType: TYPE.SALTY, ST: 9, MG: 2 },
    { name: 'Jamón ibérico', ingredientType: TYPE.SALTY, ST: 51, MG: 19 },
    { name: 'Gambas', ingredientType: TYPE.SALTY, ST: 20, MG: 2, allergens: ['crustaceans'] },
    { name: 'Yemas de erizo de mar', ingredientType: TYPE.SALTY, ST: 19, MG: 6 },
    // Verduras: dulzor y PAC tal como los da el libro
    { name: 'Tomate', ingredientType: TYPE.GENERIC, ST: 14, percentsugar: 3, PAC: 2, POD: 3 },
    { name: 'Zanahoria', ingredientType: TYPE.GENERIC, ST: 10, percentsugar: 6, PAC: 3, POD: 6 },
    { name: 'Apio', ingredientType: TYPE.GENERIC, ST: 10, percentsugar: 1, PAC: 1, POD: 1, allergens: ['celery'] },
    { name: 'Hinojo', ingredientType: TYPE.GENERIC, ST: 6, percentsugar: 2, PAC: 1, POD: 2 },
    { name: 'Pepino', ingredientType: TYPE.GENERIC, ST: 4, percentsugar: 2, PAC: 1, POD: 2 },
    { name: 'Pimiento rojo', ingredientType: TYPE.GENERIC, ST: 6, percentsugar: 1, PAC: 1, POD: 1 },

    // ---- Alcohol -----------------------------------------------------------------
    { name: 'Ron 40 %', ingredientType: TYPE.ALCOHOL, ST: 0, grade: 40, percentsugar: 0 },
    { name: 'Licor de naranja 40 %', ingredientType: TYPE.ALCOHOL, ST: 25, grade: 40, percentsugar: 25 },
    { name: 'Vino de Oporto', ingredientType: TYPE.ALCOHOL, ST: 12, grade: 20, percentsugar: 10, allergens: ['sulphites'] },

    // ---- Huevo, estabilizantes y otros -----------------------------------------
    { name: 'Yema de huevo', ingredientType: TYPE.EGG, ST: 56, MG: 30, allergens: ['eggs'] },
    { name: 'Neutro para cremas', ingredientType: TYPE.STABILIZER, ST: 95, percentsugar: 0, orientativeQuantity: 4, description: 'Mezcla de espesantes y emulsionantes' },
    { name: 'Neutro para sorbetes', ingredientType: TYPE.STABILIZER, ST: 95, percentsugar: 0, orientativeQuantity: 5 },
    { name: 'Inulina', ingredientType: TYPE.STABILIZER, ST: 95, percentsugar: 0, PAC: 10, POD: 10, orientativeQuantity: 30, description: 'Fibra soluble' },
    { name: 'Aceite de oliva virgen extra', ingredientType: TYPE.GENERIC, ST: 100, MG: 100, MGV: 100 },
    { name: 'Agua', ingredientType: TYPE.GENERIC, ST: 0 },
];
