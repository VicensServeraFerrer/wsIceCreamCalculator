// Manejo centralizado de errores (Express 5 propaga los errores de las
// funciones async automáticamente).
export class HttpError extends Error {
    constructor(status, message, details) {
        super(message);
        this.status = status;
        this.details = details;
        this.expose = true;
    }
}

export const notFound = (what = 'Recurso') => new HttpError(404, `${what} no encontrado`);

export function errorHandler(err, req, res, _next) {
    if (err?.name === 'SequelizeUniqueConstraintError') {
        return res.status(409).json({ error: 'Ya existe un registro con esos datos' });
    }
    if (err?.name === 'SequelizeForeignKeyConstraintError') {
        return res.status(409).json({ error: 'El registro está en uso o referencia datos inexistentes' });
    }
    if (err?.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'JSON mal formado' });
    }
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({
        error: err.expose || status < 500 ? err.message : 'Error interno del servidor',
        ...(err.details ? { details: err.details } : {}),
    });
}
