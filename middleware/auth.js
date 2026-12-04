// Autenticación por JWT. Acepta "Authorization: Bearer <token>" y también el
// token a pelo (como hacía el front original).
import { jwtVerify, SignJWT } from 'jose';
import config from '../config/index.js';

const key = new TextEncoder().encode(config.jwtSecret);

export async function signToken(uuid) {
    return new SignJWT({ uuid })
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setIssuedAt()
        .setExpirationTime(config.jwtExpiration)
        .sign(key);
}

export default async function requireAuth(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : header;
    if (!token) return res.status(401).json({ error: 'No autenticado' });
    try {
        const { payload } = await jwtVerify(token, key);
        req.userId = payload.uuid;
        req.jwtData = { payload };          // compatibilidad con el código original
        next();
    } catch {
        return res.status(401).json({ error: 'Sesión caducada o token no válido' });
    }
}
