// Panel de balanceo: nota, KPIs, composición, barras de parámetros y diagnóstico
import { esc, fmt, money, scoreClass } from '../ui.js';

const COMPOSITION = [
    { key: 'sugars', label: 'Azúcares', color: '#e0566b' },
    { key: 'fat', label: 'Grasa', color: '#f2b01e' },
    { key: 'lpd', label: 'LPD', color: '#7fb7e6' },
    { key: 'otherSolids', label: 'Otros sólidos', color: '#8a6d5a' },
    { key: 'alcohol', label: 'Alcohol', color: '#9c6ade' },
    { key: 'water', label: 'Agua', color: '#dfeef5' },
];
const ICONS = { success: '✅', error: '⛔', warning: '⚠️', info: 'ℹ️' };

function track(c) {
    const lo0 = c.min ?? c.target ?? c.value;
    const hi0 = c.max ?? c.target ?? c.value;
    const span = Math.max(hi0 - lo0, Math.abs(c.target ?? c.value) * 0.2, 1);
    const lo = Math.min(lo0 - span * 0.6, c.value);
    const hi = Math.max(hi0 + span * 0.6, c.value);
    const pos = v => `${Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100)).toFixed(2)}%`;
    const band = c.min !== null || c.max !== null
        ? `<div class="band" style="left:${pos(c.min ?? lo)};right:calc(100% - ${pos(c.max ?? hi)})"></div>` : '';
    const target = c.target !== null && c.target !== undefined ? `<div class="target" style="left:${pos(c.target)}"></div>` : '';
    return `<div class="track">${band}${target}<div class="marker ${c.status}" style="left:${pos(c.value)}"></div></div>`;
}

export function renderParams(checks) {
    return checks.map(c => {
        const d = c.unit === 'pts' ? 0 : 1;
        const unit = c.unit === 'pts' ? '' : ' %';
        const range = [c.min, c.max].every(v => v !== null && v !== undefined)
            ? `${fmt(c.min, d)} – ${fmt(c.max, d)}${unit}` : c.min !== null ? `≥ ${fmt(c.min, d)}` : `≤ ${fmt(c.max, d)}`;
        const arrow = c.status === 'low' ? '↓ ' : c.status === 'high' ? '↑ ' : '';
        return `
        <div class="param" title="${esc(c.label)}">
          <div class="param-top">
            <span class="param-name">${esc(c.label)}</span>
            <span><span class="param-val ${c.status}">${arrow}${fmt(c.value, d)}${unit}</span></span>
          </div>
          ${track(c)}
          <div class="param-range">Objetivo ${fmt(c.target, d)}${unit} · rango ${range}</div>
        </div>`;
    }).join('');
}

export function renderComposition(values) {
    const parts = COMPOSITION.map(p => ({ ...p, v: Math.max(0, values[p.key] || 0) })).filter(p => p.v > 0);
    const total = parts.reduce((s, p) => s + p.v, 0) || 1;
    return `
      <div class="composition">${parts.map(p => `<i style="width:${(p.v / total) * 100}%;background:${p.color}" title="${esc(p.label)} ${fmt(p.v)} %"></i>`).join('')}</div>
      <div class="legend">${parts.map(p => `<span><i style="background:${p.color};${p.key === 'water' ? 'border:1px solid #c9dce6' : ''}"></i>${esc(p.label)} ${fmt(p.v)} %</span>`).join('')}</div>`;
}

export function renderDiagnostics(list) {
    return list.map(d => `<div class="diag diag-${d.level}"><span class="i">${ICONS[d.level] || '•'}</span><span>${esc(d.message)}</span></div>`).join('');
}

export function renderAllergens(list) {
    if (!list?.length) return '<span class="muted small">Sin alérgenos declarados</span>';
    return list.map(a => `<span class="chip chip-accent" title="${esc(a.ingredients?.join(', ') || '')}">${a.icon || ''} ${esc(a.name)}</span>`).join(' ');
}

/** Panel completo. */
export function renderBalance(a, { title = 'Balanceo' } = {}) {
    if (!a || !a.totalMass) {
        return `<div class="card"><div class="card-head"><h2>${esc(title)}</h2></div><div class="card-body">
          <div class="empty" style="padding:30px 10px"><div class="big">⚖️</div><h3>Sin datos todavía</h3><p>Añade ingredientes y cantidades para ver el balanceo en tiempo real.</p></div>
        </div></div>`;
    }
    const v = a.values;
    const cls = scoreClass(a.score);
    return `
    <div class="card">
      <div class="card-head"><h2>${esc(title)}</h2><span class="chip">Servicio a ${fmt(a.servingTemperature, 0)} ºC</span></div>
      <div class="card-body stack">
        <div class="balance-head">
          <div class="ring ${cls}" style="--p:${a.score}"><div><div><strong>${a.score}</strong><span>nota</span></div></div></div>
          <div class="kpis">
            <div class="kpi"><div class="k">PAC / temp. ideal</div><div class="v">${fmt(v.pac, 0)} · ${fmt(a.idealServingTemperature, 1)} ºC</div></div>
            <div class="kpi"><div class="k">POD (dulzor)</div><div class="v">${fmt(v.pod, 0)}</div></div>
            <div class="kpi"><div class="k">Coste / kg</div><div class="v">${a.cost.total ? money(a.cost.perKg) : '—'}${a.cost.complete || !a.cost.total ? '' : '<span class="muted small"> *</span>'}</div></div>
            <div class="kpi"><div class="k">Energía</div><div class="v">${fmt(a.energyKcal100g, 0)} kcal/100 g</div></div>
            <div class="kpi"><div class="k">Masa</div><div class="v">${fmt(a.totalMass, 1)} g</div></div>
            <div class="kpi"><div class="k">Lactosa en agua</div><div class="v">${fmt(v.lactoseInWater, 1)} %</div></div>
          </div>
        </div>
        <div>${renderComposition(v)}</div>
        <div>${renderParams(a.checks)}</div>
        <div><div class="small muted" style="margin-bottom:6px;font-weight:600">ALÉRGENOS</div>${renderAllergens(a.allergens)}</div>
        <div>${renderDiagnostics(a.diagnostics)}</div>
      </div>
    </div>`;
}
