// Utilidades de interfaz: plantillas seguras, formato, toasts, modales…

/** Escapa texto para insertarlo en HTML. */
export function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Plantilla: html`<b>${x}</b>` escapa los valores salvo los marcados con raw(). */
export function html(strings, ...values) {
    return strings.reduce((out, s, i) => {
        if (i >= values.length) return out + s;
        const v = values[i];
        const rendered = Array.isArray(v) ? v.map(x => (x?.__raw ? x.value : esc(x))).join('') : v?.__raw ? v.value : esc(v);
        return out + s + rendered;
    }, '');
}
export const raw = value => ({ __raw: true, value: value ?? '' });

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function fmt(v, d = 1) {
    if (v === null || v === undefined || v === '' || !Number.isFinite(Number(v))) return '—';
    return Number(v).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
}
export const fmtInt = v => fmt(v, 0);
export function money(v, d = 2) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    return Number(v).toLocaleString('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d });
}
export function grams(g) {
    if (!Number.isFinite(g)) return '—';
    return g >= 1000 ? `${fmt(g / 1000, 3)} kg` : `${fmt(g, g < 10 ? 2 : 1)} g`;
}
export function date(d) {
    return new Date(d).toLocaleString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export function scoreClass(s) { return s >= 85 ? '' : s >= 65 ? 'mid' : 'low'; }
export function scoreBadge(s) {
    return s === null || s === undefined ? '<span class="score low">—</span>' : `<span class="score ${scoreClass(s)}" title="Nota de balanceo">${Math.round(s)}</span>`;
}
export function numOrNull(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
}

export function debounce(fn, ms = 250) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// ---- Toasts ------------------------------------------------------------------
export function toast(message, type = 'ok') {
    let box = $('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span>${type === 'err' ? '⚠️' : type === 'ok' ? '✓' : 'ℹ️'}</span><span>${esc(message)}</span>`;
    box.appendChild(el);
    setTimeout(() => el.remove(), type === 'err' ? 6000 : 3200);
}
export const toastError = e => toast(e?.message || String(e), 'err');

// ---- Modales -----------------------------------------------------------------
/**
 * Abre un modal. `body` es HTML; `onMount(el, close)` permite enlazar eventos.
 * Devuelve { el, close }.
 */
export function modal({ title, body = '', footer = '', wide = false, drawer = false, onMount, onClose } = {}) {
    const overlay = document.createElement('div');
    overlay.className = `overlay${drawer ? ' drawer-overlay' : ''}`;
    overlay.innerHTML = `
      <div class="${drawer ? 'drawer' : `modal${wide ? ' wide' : ''}`}" role="dialog" aria-modal="true">
        <div class="modal-head"><h2>${esc(title)}</h2><button class="btn btn-ghost btn-icon" data-close aria-label="Cerrar">✕</button></div>
        <div class="modal-body">${body}</div>
        ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
      </div>`;
    document.body.appendChild(overlay);
    const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); onClose?.(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('mousedown', e => { if (e.target === overlay) close(); });
    overlay.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
    onMount?.(overlay, close);
    overlay.querySelector('input, select, textarea')?.focus();
    return { el: overlay, close };
}

export function confirmDialog(message, { title = 'Confirmar', ok = 'Aceptar', danger = false } = {}) {
    return new Promise(resolve => {
        let done = false;
        modal({
            title,
            body: `<p>${esc(message)}</p>`,
            footer: `<button class="btn" data-close>Cancelar</button><button class="btn ${danger ? 'btn-accent' : 'btn-primary'}" data-ok>${esc(ok)}</button>`,
            onMount(el, close) {
                el.querySelector('[data-ok]').addEventListener('click', () => { done = true; close(); resolve(true); });
            },
            onClose() { if (!done) resolve(false); },
        });
    });
}

/** Pone un botón en estado "cargando" mientras se ejecuta fn. */
export async function busy(btn, fn) {
    const prev = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span>${prev}`;
    try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = prev; }
}

export function downloadFile(name, content, type = 'text/csv;charset=utf-8') {
    const blob = new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function toCSV(rows) {
    return '﻿' + rows.map(r => r.map(c => {
        const s = typeof c === 'number' ? String(c).replace('.', ',') : String(c ?? '');
        return /[;"\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
    }).join(';')).join('\n');
}

export function loading() { return '<div class="loading"><span class="spinner"></span></div>'; }
export function emptyState(icon, title, text = '', action = '') {
    return `<div class="empty"><div class="big">${icon}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action ? `<div style="margin-top:14px">${action}</div>` : ''}</div>`;
}
