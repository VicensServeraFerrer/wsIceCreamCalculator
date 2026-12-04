// =============================================================================
//  Relación temperatura de servicio  ⇄  PAC de la mezcla
// -----------------------------------------------------------------------------
//  La versión original sólo admitía dos temperaturas (-11 ºC → PAC 280-299 y
//  -18 ºC → PAC 400-419). Ambos puntos están sobre la recta
//        PAC = 20 · |T| + 60
//  así que se generaliza a cualquier temperatura (vitrina a -10, -12, -14…,
//  tarrinas para congelador doméstico a -18/-20…).
// =============================================================================
import { SERVING } from './constants.js';

export function clampTemperature(t) {
    const v = Number(t);
    if (!Number.isFinite(v)) return -11;
    return Math.min(SERVING.MAX_T, Math.max(SERVING.MIN_T, v > 0 ? -v : v));
}

/** PAC objetivo (puntos/kg) para una temperatura de servicio en ºC. */
export function pacTargetForTemperature(t, tolerance = SERVING.TOLERANCE) {
    const T = clampTemperature(t);
    const target = SERVING.SLOPE * Math.abs(T) + SERVING.INTERCEPT;
    return { min: target - tolerance, target, max: target + tolerance, temperature: T };
}

/** Temperatura de servicio ideal (ºC) para un PAC dado. */
export function temperatureForPAC(pac) {
    if (!Number.isFinite(pac)) return null;
    const t = -(pac - SERVING.INTERCEPT) / SERVING.SLOPE;
    return Math.round(t * 10) / 10;
}
