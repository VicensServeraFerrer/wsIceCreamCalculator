// Validación de DTOs con TypeBox + Ajv (igual que en la versión original, pero
// con un único validador reutilizable en lugar de un fichero por endpoint).
import Ajv from 'ajv';
import addErrors from 'ajv-errors';
import addFormats from 'ajv-formats';

const ajv = new Ajv({ allErrors: true, coerceTypes: false, useDefaults: true, removeAdditional: false });
addFormats(ajv, ['email']);
addErrors(ajv);
ajv.addKeyword('kind').addKeyword('modifier');

const cache = new WeakMap();

export function compile(schema) {
    if (!cache.has(schema)) cache.set(schema, ajv.compile(schema));
    return cache.get(schema);
}

/** Middleware: valida req[source] contra el esquema. */
export default function validate(schema, source = 'body') {
    const fn = compile(schema);
    return (req, res, next) => {
        if (fn(req[source] ?? {})) return next();
        return res.status(400).json({
            error: 'Datos no válidos',
            details: fn.errors.map(e => `${e.instancePath ? e.instancePath.slice(1).replaceAll('/', '.') + ': ' : ''}${e.message}`),
        });
    };
}
