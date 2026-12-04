// Cliente de la API: añade el token, convierte errores en excepciones legibles
const TOKEN_KEY = 'gelato.token';

export const session = {
    get token() { return localStorage.getItem(TOKEN_KEY); },
    set(token) { localStorage.setItem(TOKEN_KEY, token); },
    clear() { localStorage.removeItem(TOKEN_KEY); },
};

export class ApiError extends Error {
    constructor(status, body) {
        const details = Array.isArray(body?.details) ? `: ${body.details.join(' · ')}` : '';
        super((body?.error || `Error ${status}`) + details);
        this.status = status;
        this.body = body;
    }
}

export async function api(path, { method = 'GET', body, auth = true } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (auth && session.token) headers.Authorization = `Bearer ${session.token}`;
    let res;
    try {
        res = await fetch(`/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch {
        throw new ApiError(0, { error: 'No se puede conectar con el servidor' });
    }
    if (res.status === 401 && auth) {
        session.clear();
        location.href = 'index.html?expired=1';
        throw new ApiError(401, { error: 'Sesión caducada' });
    }
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) throw new ApiError(res.status, data);
    return data;
}

export const get = path => api(path);
export const post = (path, body) => api(path, { method: 'POST', body });
export const put = (path, body) => api(path, { method: 'PUT', body });
export const patch = (path, body) => api(path, { method: 'PATCH', body });
export const del = path => api(path, { method: 'DELETE' });

// Datos de referencia (tipos, campos, perfiles…) cacheados en memoria
let metaPromise = null;
export function getMeta() {
    if (!metaPromise) metaPromise = api('/meta', { auth: false });
    return metaPromise;
}

// Ingredientes cacheados (se invalidan al crear/editar)
let ingredientsPromise = null;
export function getIngredients(force = false) {
    if (force || !ingredientsPromise) ingredientsPromise = get('/ingredients').catch(e => { ingredientsPromise = null; throw e; });
    return ingredientsPromise;
}
export function invalidateIngredients() { ingredientsPromise = null; }
