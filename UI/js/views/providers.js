// Proveedores y tarifas de precios por ingrediente
import { get, post, put, del, getIngredients, invalidateIngredients } from '../api.js';
import { html, raw, esc, money, numOrNull, toast, toastError, modal, confirmDialog, busy, emptyState, $ } from '../ui.js';
import { mountPicker } from '../components/picker.js';

export default async function providersView(root, { store }) {
    root.innerHTML = `
    <div class="page-head">
      <div><h1>Proveedores</h1><p>Contactos y tarifas. El coste de las recetas usa el precio más barato disponible para cada ingrediente.</p></div>
      <div class="actions"><button class="btn btn-primary" id="btnNew">＋ Nuevo proveedor</button></div>
    </div>
    <div id="list"></div>`;
    const list = $('#list', root);
    let providers = [];

    async function load() {
        providers = await get('/providers');
        list.innerHTML = providers.length ? `<div class="grid grid-3">${providers.map(p => html`
          <div class="card" data-id="${p.id}">
            <div class="card-head"><h3>🚚 ${p.name}</h3><span class="chip">${p.ingredients.length} artículos</span></div>
            <div class="card-body small stack" style="gap:4px">
              ${raw(p.tlf ? `<div>📞 ${esc(p.tlf)}</div>` : '')}${raw(p.email ? `<div>✉️ ${esc(p.email)}</div>` : '')}${raw(p.address ? `<div>📍 ${esc(p.address)}</div>` : '')}
              ${raw(p.ingredients.length ? `<div class="muted" style="margin-top:6px">${p.ingredients.slice(0, 4).map(i => `${esc(i.name)} ${money(i.price)}`).join(' · ')}${p.ingredients.length > 4 ? '…' : ''}</div>` : '<div class="muted">Sin tarifas todavía</div>')}
            </div>
            <div class="card-foot"><button class="btn btn-sm btn-ghost btn-danger" data-del>Borrar</button><button class="btn btn-sm" data-edit>Editar y tarifas</button></div>
          </div>`).join('')}</div>`
            : emptyState('🚚', 'Sin proveedores', 'Añade tus proveedores para calcular el coste real de cada receta.');
    }

    list.addEventListener('click', async e => {
        const card = e.target.closest('[data-id]');
        if (!card) return;
        const p = providers.find(x => x.id === Number(card.dataset.id));
        if (e.target.closest('[data-edit]')) openForm(p);
        if (e.target.closest('[data-del]')) {
            if (!(await confirmDialog(`¿Borrar el proveedor «${p.name}» y sus tarifas?`, { ok: 'Borrar', danger: true }))) return;
            try { await del(`/providers/${p.id}`); invalidateIngredients(); toast('Proveedor borrado'); load(); } catch (err) { toastError(err); }
        }
    });
    $('#btnNew', root).addEventListener('click', () => openForm(null));

    async function openForm(p) {
        const ingredients = (await getIngredients()).filter(i => !i.shared);
        let current = p;
        modal({
            title: p ? p.name : 'Nuevo proveedor',
            drawer: true,
            body: `
              <form id="provForm" class="form-grid" style="grid-template-columns:1fr 1fr">
                <label class="field">Nombre<input class="input" name="name" required value="${esc(p?.name || '')}"></label>
                <label class="field">Teléfono<input class="input" name="tlf" value="${esc(p?.tlf || '')}"></label>
                <label class="field">Email<input class="input" name="email" type="email" value="${esc(p?.email || '')}"></label>
                <label class="field">Dirección<input class="input" name="address" value="${esc(p?.address || '')}"></label>
                <label class="field" style="grid-column:span 2">Notas<textarea class="input" name="notes" rows="2">${esc(p?.notes || '')}</textarea></label>
              </form>
              <div style="margin-top:18px" id="pricesBox"></div>`,
            footer: '<button class="btn" data-close>Cerrar</button><button class="btn btn-primary" id="btnSaveProv">Guardar datos</button>',
            onMount(el, close) {
                const form = $('#provForm', el);
                const box = $('#pricesBox', el);

                function renderPrices() {
                    if (!current) { box.innerHTML = '<p class="muted small">Guarda el proveedor para añadir su tarifa de precios.</p>'; return; }
                    box.innerHTML = `
                      <h3 style="margin-bottom:8px">Tarifa (€/kg)</h3>
                      <div class="row" style="flex-wrap:nowrap"><div id="pp" style="flex:1"></div><input class="input num" id="newPrice" type="number" step="0.01" min="0" placeholder="€/kg" style="width:110px"></div>
                      <p class="small muted" style="margin:6px 0 10px">Elige un ingrediente, escribe el precio y pulsa Enter en el buscador.</p>
                      <table class="table compact"><tbody>${current.ingredients.map(i => html`<tr data-ing="${i.id}"><td>${i.name}</td>
                        <td class="right"><input class="input sm num" data-price type="number" step="0.01" min="0" value="${i.price}" style="width:100px"></td>
                        <td class="actions"><button class="btn btn-xs btn-ghost btn-danger" data-rm>✕</button></td></tr>`).join('') || '<tr><td class="muted">Sin artículos</td></tr>'}</tbody></table>`;
                    mountPicker($('#pp', box), ingredients, async ing => {
                        const price = numOrNull($('#newPrice', box).value);
                        if (price === null) { toast('Escribe primero el precio en €/kg', 'err'); return; }
                        await setPrice(ing.id, price);
                    }, { exclude: () => new Set(current.ingredients.map(i => i.id)), types: store.meta.ingredientTypes, placeholder: 'Ingrediente…' });
                }
                async function setPrice(ingredientId, price) {
                    try {
                        current = await put(`/providers/${current.id}/ingredients`, { ingredientId, price });
                        invalidateIngredients();
                        renderPrices();
                        load();
                    } catch (err) { toastError(err); }
                }
                box.addEventListener('change', e => {
                    if (!e.target.matches('[data-price]')) return;
                    const v = numOrNull(e.target.value);
                    if (v !== null) setPrice(Number(e.target.closest('tr').dataset.ing), v).then(() => toast('Precio actualizado'));
                });
                box.addEventListener('click', async e => {
                    if (!e.target.closest('[data-rm]')) return;
                    try {
                        current = await del(`/providers/${current.id}/ingredients/${e.target.closest('tr').dataset.ing}`);
                        invalidateIngredients(); renderPrices(); load();
                    } catch (err) { toastError(err); }
                });
                $('#btnSaveProv', el).addEventListener('click', e => busy(e.currentTarget, async () => {
                    const d = Object.fromEntries(new FormData(form));
                    if (!d.name.trim()) return toast('El nombre es obligatorio', 'err');
                    const body = { name: d.name.trim(), tlf: d.tlf || null, email: d.email || null, address: d.address || null, notes: d.notes || null };
                    try {
                        current = current ? await put(`/providers/${current.id}`, body) : await post('/providers', body);
                        toast('Proveedor guardado');
                        renderPrices();
                        load();
                    } catch (err) { toastError(err); }
                }));
                renderPrices();
                void close;
            },
        });
    }

    await load();
}
