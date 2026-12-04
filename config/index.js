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

if (!env.JWT_PRIVATE_KEY) {
    console.warn('⚠️  JWT_PRIVATE_KEY no definida: se usa una clave de desarrollo. ¡No usar en producción!');
}

export default {
    root,
    port: Number(env.PORT) || 3000,
    jwtSecret: env.JWT_PRIVATE_KEY || 'dev-only-secret-change-me',
    jwtExpiration: env.JWT_EXPIRATION || '8h',
    db: {
        url: env.DATABASE_URL || null,
        name: env.DATABASE_NAME || 'gelato',
        user: env.DATABASE_USER || 'postgres',
        password: env.DATABASE_PASSWORD || '',
        host: env.DATABASE_HOST || 'localhost',
        port: Number(env.DATABASE_PORT) || 5432,
        logging: env.DATABASE_LOGGING === 'true',
    },
};
