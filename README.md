# 🍨 Gelato Calculator v2

Calculadora y gestor de recetas de heladería basado en el **método de balanceo de Angelo Corvitto** («Los secretos del helado»).

Proyecto de fin de grado: base de datos (PostgreSQL), API (Node.js + Express) y front-end (HTML, CSS y JavaScript sin frameworks).

## Qué hace

| Módulo | Funcionalidades |
|---|---|
| ⚖️ **Calculadora** | Balanceo **en tiempo real** mientras se teclean cantidades (azúcares, MG, LPD, otros sólidos, ST, POD, PAC, cacao), nota de balanceo de 0 a 100, diagnóstico con consejos de corrección, coste, energía, alérgenos, lactosa en agua (riesgo de arenosidad). **Optimizador**: calcula las cantidades exactas para un perfil y una temperatura de servicio, respetando cantidades fijas 🔒 y mínimos/máximos por ingrediente; modo **mínimo coste**. Guarda borradores. |
| 📒 **Recetario** | Tarjetas con nota, PAC/POD, coste/kg y familia; filtros, favoritas, duplicar, borrar, exportar CSV. Ficha imprimible con simulación «¿y si la sirvo a −18 ºC?». |
| 🏭 **Producción** | Escala a kg de mezcla o a **litros de helado** (overrun), reparte en **tandas** según la capacidad de la mantecadora, hoja imprimible con casillas de pesado y **registro de lotes** (código, cantidades, coste) para trazabilidad. |
| 🥛 **Ingredientes** | 12 tipos con formulario dinámico y **cálculo en vivo** de PAC/POD/lactosa/otros sólidos, 14 alérgenos UE, precio de referencia o de proveedor, archivar en vez de borrar si están en uso. **Biblioteca base** de 40 ingredientes al registrarse. |
| 🚚 **Proveedores** | Contactos y tarifas €/kg por ingrediente (el coste usa el más barato). |
| 🎯 **Perfiles** | 6 perfiles predefinidos (crema, chocolate, frutos secos, fruta con leche, sorbete, salado) y perfiles propios editables. |
| 📖 **Guía** | Explicación del método, fórmulas y coeficientes, con calculadora PAC ⇄ temperatura. |

## Cómo calcula

- Se balancea sobre 1 kg: los sólidos en %, PAC y POD en puntos/kg (sacarosa = 100).
- **PAC objetivo según la temperatura de servicio**: `PAC = 20·|T| + 50 (±10)`, la tabla del libro (−11 ºC → 261-280, −18 ºC → 401-420), generalizada a cualquier temperatura.
- PAC de cada ingrediente según su tipo (lactosa = 50 % de la LPD con PAC 100, cacao puro −1,8, manteca de cacao −0,9, grasa vegetal −1,4, sal 100, alcohol 9/grado…). Los coeficientes, perfiles y la biblioteca están contrastados con el libro y centralizados en [`domain/constants.js`](domain/constants.js). Los tests reproducen las recetas del libro (crema blanca PAC 266, chocolate PAC 276 y dulzor 249, sorbete de limón PAC 278).
- El optimizador es un **programa lineal por metas** con GLPK (`glpk.js`): la masa es exacta, los rangos son prioritarios, se acerca al objetivo y siempre devuelve la mejor aproximación indicando qué parámetro no se alcanza y qué ingrediente añadir.

## Puesta en marcha

Requisitos: Node.js ≥ 20 y PostgreSQL.

```bash
npm install
```

```bash
cp config/.env.example config/.env   # y ajusta la conexión y JWT_PRIVATE_KEY
```

```bash
npm start      # http://localhost:3000
```

Las tablas se crean/actualizan solas al arrancar (`DB_SYNC=safe` para no alterar tablas existentes).

```bash
npm test       # tests del motor de cálculo + test de integración de la API (si hay BD)
```

## Despliegue en Railway

El repositorio incluye `railway.json` (build con Railpack, `npm start`, healthcheck en `/api/health`).

1. En Railway: **New Project → Deploy from GitHub repo** y elige este repositorio y la rama.
2. Añade una base de datos: **+ New → Database → PostgreSQL**.
3. En las *Variables* del servicio web:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (referencia a la base de datos)
   - `JWT_PRIVATE_KEY` = una cadena larga y aleatoria (obligatoria en producción)
   - `NODE_ENV` = `production`
4. En **Settings → Networking → Generate Domain** para obtener la URL pública.

`PORT` lo pone Railway. Las tablas y los datos maestros se crean solos en el primer arranque, y la app reintenta la conexión si la base de datos aún no está lista. El SSL se activa automáticamente si la base de datos no está en la red privada (`*.railway.internal`); puedes forzarlo con `DATABASE_SSL=true|false`.

## Estructura

```
domain/        Motor de cálculo puro (sin BD), compartido por servidor y navegador
  constants.js   coeficientes, tipos, parámetros, perfiles, alérgenos
  ingredient.js  propiedades derivadas de cada ingrediente
  analyzer.js    balanceo, nota, diagnóstico, coste, alérgenos
  optimizer.js   optimizador LP (GLPK)
  serving.js     temperatura de servicio ⇄ PAC
  production.js  escalado, overrun y tandas
  library.js     biblioteca de ingredientes base
database/      Modelos Sequelize (compatibles con la BD de la v1)
dto/           Esquemas de validación (TypeBox + Ajv)
middleware/    Autenticación JWT, validación y errores
services/      Acceso a datos compartido entre rutas
routes/        API REST bajo /api
UI/            SPA: index.html (acceso) y app.html (aplicación)
test/          node:test
```

## API (resumen)

Todas bajo `/api`, con `Authorization: Bearer <jwt>` salvo auth y meta.

| Método | Ruta | |
|---|---|---|
| POST | `/auth/register`, `/auth/login` | alta (importa biblioteca) e inicio de sesión |
| GET/PUT | `/auth/me` | perfil, estadísticas y preferencias |
| GET | `/meta`, `/meta/serving?t=-12` | datos de referencia; PAC para una temperatura |
| CRUD | `/ingredients` | + `POST /preview`, `/library`, `/:id/duplicate`, `/:id/restore` |
| CRUD | `/recipes` | + `POST /analyze`, `/optimize`, `/:id/duplicate`, `PATCH /:id` |
| CRUD | `/families`, `/profiles`, `/providers` | + `PUT /providers/:id/ingredients` (tarifa) |
| GET/POST/DELETE | `/productions` | hoja de producción y registro de lotes |

## Cambios respecto a la v1

- Correcciones de cálculo: PAC de frutos secos (`azúcar + (MG − 1,4)` → `azúcar − 1,4·MG`), sal (PAC 100 por 100 g, según el libro), POD genérico (sumaba el PAC), máximo de alcohol en g/kg.
- Errores corregidos: `UserRelation` sin importar en ingredientes, `forEach(async)` que respondía antes de guardar, ruta fija al script de Python, falta de comprobación de propiedad al modificar/asociar, `express` no declarado en `package.json`, inserciones sin transacción.
- Sin dependencia de Python/scipy: el optimizador corre en Node.
- Front-end rehecho como SPA con diseño nuevo y responsive.

> Los valores de la biblioteca y de los perfiles son orientativos: ajústalos a las fichas técnicas de tus materias primas.
