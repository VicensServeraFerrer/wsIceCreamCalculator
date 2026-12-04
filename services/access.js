// Visibilidad entre usuarios: un usuario ve sus datos y los de los obradores
// (gUser) a los que está asociado. Sólo puede modificar los suyos.
import { User, UserRelation } from '../database/index.js';

export async function visibleUserIds(uuid) {
    const user = await User.findByPk(uuid);
    if (!user) return [uuid];
    const rel = await UserRelation.findAll({ where: { tUserId: uuid } });
    return [uuid, ...rel.map(r => r.gUserId).filter(Boolean)];
}
