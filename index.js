import config from './config/index.js';
import { initDatabase } from './database/index.js';
import { createApp } from './app.js';

try {
    await initDatabase();
    console.log('✅ Base de datos sincronizada');
} catch (err) {
    console.error('❌ No se pudo conectar a la base de datos:', err.message);
    process.exit(1);
}

createApp().listen(config.port, () => {
    console.log(`🍦 Gelato Calculator escuchando en http://localhost:${config.port}`);
});
