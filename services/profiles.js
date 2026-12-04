import { Profile } from '../database/index.js';
import { DEFAULT_PROFILES } from '../domain/constants.js';

export function defaultProfile(code = 'cream') {
    const p = DEFAULT_PROFILES.find(d => d.code === code) || DEFAULT_PROFILES[0];
    return { ...p, id: null, isDefault: true };
}

/**
 * Determina el perfil de balanceo a aplicar:
 *   perfil explícito (body) > perfil de usuario (profileId) > perfil por defecto (profileCode)
 */
export async function resolveProfile(userId, { profile, profileId, profileCode } = {}) {
    if (profile && profile.targets) return { name: 'Personalizado', ...profile };
    if (profileId) {
        const p = await Profile.findOne({ where: { id: profileId, userId } });
        if (p) return { ...p.toJSON(), isDefault: false };
    }
    return defaultProfile(profileCode || 'cream');
}
