// =============================================================================
//  Relación temperatura de servicio  ⇄  PAC de la mezcla
// -----------------------------------------------------------------------------
//  Tabla del libro: -10 ºC → 241-260, -11 ºC → 261-280 … -18 ºC → 401-420.
//  Es la recta  PAC = 20 · |T| + 50  (± 10), que se generaliza a cualquier
//  temperatura (vitrina a -10, -12, -14…, arcón o congelador a -18/-20…).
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
