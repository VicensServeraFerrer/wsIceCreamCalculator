// Configuración centralizada. Lee config/.env (como la versión original) y,
// si no existe, un .env en la raíz del proyecto.
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const file of [path.join(root, 'config', '.env'), path.join(root, '.env')]) {
    if (fs.existsSync(file)) dotenv.config({ path: file });
}

const env = process.env;

const isProduction = env.NODE_ENV === 'production';

if (!env.JWT_PRIVATE_KEY) {
    if (isProduction) {
        console.error('❌ JWT_PRIVATE_KEY es obligatoria en producción. Defínela en las variables del servicio.');
        process.exit(1);
    }
    console.warn('⚠️  JWT_PRIVATE_KEY no definida: se usa una clave de desarrollo. ¡No usar en producción!');
}

// SSL: explícito con DATABASE_SSL=true/false. Por defecto se activa en
// producción salvo para la red privada de Railway (*.railway.internal) y localhost.
const dbUrl = env.DATABASE_URL || null;
const dbHost = dbUrl ? (() => { try { return new URL(dbUrl).hostname; } catch { return ''; } })() : (env.DATABASE_HOST || env.PGHOST || 'localhost');
const privateHost = /\.railway\.internal$|^localhost$|^127\.0\.0\.1$/.test(dbHost);
const dbSsl = env.DATABASE_SSL !== undefined ? env.DATABASE_SSL === 'true' : isProduction && !privateHost;

export default {
    root,
    isProduction,
    port: Number(env.PORT) || 3000,
    host: env.HOST || '0.0.0.0',
    jwtSecret: env.JWT_PRIVATE_KEY || 'dev-only-secret-change-me',
    jwtExpiration: env.JWT_EXPIRATION || '8h',
    db: {
        url: dbUrl,
        // Admite las variables propias (DATABASE_*) y las estándar de PostgreSQL (PG*) que da Railway
        name: env.DATABASE_NAME || env.PGDATABASE || 'gelato',
        user: env.DATABASE_USER || env.PGUSER || 'postgres',
        password: env.DATABASE_PASSWORD || env.PGPASSWORD || '',
        host: dbHost,
        port: Number(env.DATABASE_PORT || env.PGPORT) || 5432,
        ssl: dbSsl,
        logging: env.DATABASE_LOGGING === 'true',
    },
};
