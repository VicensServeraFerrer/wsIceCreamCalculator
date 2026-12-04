// Buscador de ingredientes con autocompletado y teclado (↑ ↓ Enter)
import { esc, fmt } from '../ui.js';

/**
 * @param {HTMLElement} host       contenedor donde se pinta el buscador
 * @param {object[]} ingredients   lista completa
 * @param {(ing) => void} onPick
 * @param {object} opts { exclude: () => Set<id>, types }
 */
export function mountPicker(host, ingredients, onPick, { exclude = () => new Set(), types = [], placeholder = 'Añadir ingrediente… (escribe para buscar)' } = {}) {
    host.classList.add('picker');
    host.innerHTML = `<input class="input" type="search" placeholder="${esc(placeholder)}" autocomplete="off"><div class="picker-list hidden"></div>`;
    const input = host.querySelector('input');
    const list = host.querySelector('.picker-list');
    let items = [];
    let hl = 0;

    const typeName = id => types.find(t => t.id === id);

    function render() {
        const q = input.value.trim().toLowerCase();
        const ex = exclude();
        items = ingredients
            .filter(i => !i.archived && !ex.has(i.id))
            .filter(i => !q || i.name.toLowerCase().includes(q) || (typeName(i.ingredientType)?.name || '').toLowerCase().includes(q))
            .slice(0, 60);
        if (!items.length) { list.innerHTML = '<div class="picker-item muted">Sin resultados</div>'; return; }
        hl = Math.min(hl, items.length - 1);
        let lastType = null;
        list.innerHTML = items.map((i, idx) => {
            const t = typeName(i.ingredientType);
            const group = !q && i.ingredientType !== lastType ? `<div class="picker-group">${esc(t?.name || '')}</div>` : '';
            lastType = i.ingredientType;
            return `${group}<div class="picker-item ${idx === hl ? 'hl' : ''}" data-idx="${idx}">
              <span>${t?.icon || ''}</span><span>${esc(i.name)}</span>
              <span class="meta">ST ${fmt(i.ST, 0)} · PAC ${fmt(i.PAC, 0)} · POD ${fmt(i.POD, 0)}</span></div>`;
        }).join('');
    }
    function open() { render(); list.classList.remove('hidden'); }
    function close() { list.classList.add('hidden'); }
    function pick(idx) {
        const ing = items[idx];
        if (!ing) return;
        input.value = '';
        close();
        onPick(ing);
        input.focus();
    }

    input.addEventListener('focus', open);
    input.addEventListener('input', () => { hl = 0; open(); });
    input.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') { hl = Math.min(hl + 1, items.length - 1); render(); e.preventDefault(); }
        else if (e.key === 'ArrowUp') { hl = Math.max(hl - 1, 0); render(); e.preventDefault(); }
        else if (e.key === 'Enter') { pick(hl); e.preventDefault(); }
        else if (e.key === 'Escape') close();
    });
    list.addEventListener('mousedown', e => {
        const item = e.target.closest('[data-idx]');
        if (item) { e.preventDefault(); pick(Number(item.dataset.idx)); }
    });
    input.addEventListener('blur', () => setTimeout(close, 120));
    return { setIngredients(list2) { ingredients = list2; }, focus: () => input.focus() };
}
