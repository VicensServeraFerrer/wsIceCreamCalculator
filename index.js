import config from './config/index.js';
import { initDatabase, sequelize } from './database/index.js';
import { createApp } from './app.js';
import { recalculateDerivedIngredients } from './services/maintenance.js';

// En plataformas como Railway la base de datos puede tardar unos segundos en
// estar disponible tras un despliegue: se reintenta la conexión.
async function connectWithRetry(retries = 10, delayMs = 3000) {
    for (let attempt = 1; ; attempt++) {
        try {
            await initDatabase();
            return;
        } catch (err) {
            if (attempt >= retries) throw err;
            console.warn(`⏳ Base de datos no disponible (${err.message}). Reintento ${attempt}/${retries - 1}…`);
            await new Promise(r => setTimeout(r, delayMs));
        }
    }
}

try {
    await connectWithRetry();
    console.log('✅ Base de datos sincronizada');
    const r = await recalculateDerivedIngredients();
    if (r.ingredients) console.log(`🔄 Recalculados ${r.ingredients} ingrediente(s) (${r.library} de la biblioteca actualizados al libro) y ${r.recipes} receta(s)`);
} catch (err) {
    console.error('❌ No se pudo conectar a la base de datos:', err.message);
    process.exit(1);
}

const server = createApp().listen(config.port, config.host, () => {
    console.log(`🍦 Gelato Calculator escuchando en http://${config.host}:${config.port}`);
});

// Parada ordenada (Railway envía SIGTERM al redesplegar)
let closing = false;
for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => {
        if (closing) return;
        closing = true;
        console.log(`${signal} recibido, cerrando…`);
        server.close(async () => {
            await sequelize.close().catch(() => {});
            process.exit(0);
        });
        setTimeout(() => process.exit(0), 10000).unref();
    });
}
