// Ingredientes: tabla filtrable + formulario con cálculo en vivo de PAC/POD
import { post, put, del, getIngredients, invalidateIngredients, ApiError } from '../api.js';
import { html, raw, esc, fmt, money, numOrNull, toast, toastError, modal, confirmDialog, busy, emptyState, debounce, $, $$, downloadFile, toCSV } from '../ui.js';
import { deriveIngredient } from '/domain/ingredient.js';

export default async function ingredientsView(root, { store, params }) {
    const meta = store.meta;
    const state = { type: params.type || '', q: '', showArchived: false, list: [] };

    root.innerHTML = html`
    <div class="page-head">
      <div><h1>Ingredientes</h1><p>Composición, PAC/POD calculados, alérgenos y precio de cada materia prima.</p></div>
      <div class="actions">
        <button class="btn" id="btnLib" title="Añade los ingredientes base que te falten">📚 Importar biblioteca base</button>
        <button class="btn" id="btnCsv">⬇ CSV</button>
        <button class="btn btn-primary" id="btnNew">＋ Nuevo ingrediente</button>
      </div>
    </div>
    <div class="card card-pad" style="margin-bottom:16px">
      <div class="row">
        <input class="input" id="q" type="search" placeholder="Buscar…" style="max-width:240px">
        <div class="row" id="typeChips">
          <span class="chip click on" data-type="">Todos</span>
          ${raw(meta.ingredientTypes.map(t => `<span class="chip click" data-type="${t.id}">${t.icon} ${esc(t.name)}</span>`).join(''))}
        </div>
        <label class="checkbox small" style="margin-left:auto"><input type="checkbox" id="arch"> Ver archivados</label>
      </div>
    </div>
    <div class="card"><div class="table-wrap" id="tableHost"></div></div>`;

    const host = $('#tableHost', root);

    async function load(force = true) {
        state.list = await getIngredients(force);
        render();
    }

    function filtered() {
        const q = state.q.toLowerCase();
        return state.list.filter(i => (!state.type || i.ingredientType === Number(state.type))
            && (!q || i.name.toLowerCase().includes(q))
            && (state.showArchived || !i.archived));
    }

    function render() {
        const rows = filtered();
        if (!rows.length) { host.innerHTML = emptyState('🥛', 'No hay ingredientes', 'Crea uno nuevo o importa la biblioteca base.'); return; }
        host.innerHTML = `<table class="table">
          <thead><tr><th>Ingrediente</th><th class="right">ST</th><th class="right">Azúc.</th><th class="right">MG</th><th class="right">LPD</th><th class="right">Otros</th>
          <th class="right">PAC</th><th class="right">POD</th><th class="right">€/kg</th><th>Alérgenos</th><th></th></tr></thead>
          <tbody>${rows.map(i => html`<tr data-id="${i.id}" style="${i.archived ? 'opacity:.55' : ''}">
            <td><div class="row" style="flex-wrap:nowrap;gap:8px"><span class="type-ico" style="width:28px;height:28px;border-radius:8px;background:var(--line-2);display:grid;place-items:center">${i.typeIcon}</span>
              <div><b>${i.name}</b>${raw(i.shared ? ' <span class="chip chip-info">obrador</span>' : '')}${raw(i.archived ? ' <span class="chip">archivado</span>' : '')}<div class="small muted">${i.typeName}${i.description ? ' · ' + i.description : ''}</div></div></div></td>
            <td class="right num">${fmt(i.ST, 1)}</td><td class="right num">${fmt(i.percentsugar, 1)}</td><td class="right num">${fmt(i.MG, 1)}</td>
            <td class="right num">${fmt(i.LPD, 1)}</td><td class="right num">${fmt(i.otherSolids, 1)}</td>
            <td class="right num" title="${i.pacSource === 'manual' ? 'Valor introducido' : 'Calculado'}">${fmt(i.PAC, 0)}${i.pacSource === 'manual' ? '*' : ''}</td>
            <td class="right num">${fmt(i.POD, 0)}${i.podSource === 'manual' ? '*' : ''}</td>
            <td class="right num" title="${i.priceSource || ''}">${i.pricePerKg !== null && i.pricePerKg !== undefined ? money(i.pricePerKg) : '—'}</td>
            <td>${i.allergens.map(a => a.icon).join(' ')}</td>
            <td class="actions">
              ${raw(i.shared ? '' : '<button class="btn btn-xs" data-act="edit">Editar</button>')}
              <button class="btn btn-xs btn-ghost" data-act="dup" title="Duplicar">⧉</button>
              ${raw(i.shared ? '' : i.archived ? '<button class="btn btn-xs btn-ghost" data-act="restore">Restaurar</button>' : '<button class="btn btn-xs btn-ghost btn-danger" data-act="del" title="Borrar">✕</button>')}
            </td></tr>`).join('')}</tbody></table>
          <div class="card-body small muted">* valor introducido manualmente (ficha técnica). El resto se calcula según el tipo de ingrediente.</div>`;
    }

    host.addEventListener('click', async e => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const ing = state.list.find(i => i.id === Number(btn.closest('tr').dataset.id));
        try {
            if (btn.dataset.act === 'edit') openForm(ing);
            if (btn.dataset.act === 'dup') { const c = await post(`/ingredients/${ing.id}/duplicate`, {}); toast(`Creado «${c.name}»`); await load(); openForm(c); }
            if (btn.dataset.act === 'restore') { await post(`/ingredients/${ing.id}/restore`, {}); await load(); }
            if (btn.dataset.act === 'del') {
                if (!(await confirmDialog(`¿Borrar «${ing.name}»?`, { ok: 'Borrar', danger: true }))) return;
                try {
                    await del(`/ingredients/${ing.id}`);
                    toast('Ingrediente borrado');
                } catch (err) {
                    if (err instanceof ApiError && err.status === 409) {
                        if (await confirmDialog(`${err.body.error}`, { title: 'Ingrediente en uso', ok: 'Archivar' })) {
                            await del(`/ingredients/${ing.id}?force=archive`);
                            toast('Ingrediente archivado');
                        }
                    } else throw err;
                }
                await load();
            }
        } catch (err) { toastError(err); }
    });

    $('#q', root).addEventListener('input', debounce(e => { state.q = e.target.value.trim(); render(); }, 150));
    $('#arch', root).addEventListener('change', e => { state.showArchived = e.target.checked; render(); });
    $('#typeChips', root).addEventListener('click', e => {
        const chip = e.target.closest('[data-type]');
        if (!chip) return;
        state.type = chip.dataset.type;
        $$('#typeChips .chip', root).forEach(c => c.classList.toggle('on', c === chip));
        render();
    });
    $('#btnNew', root).addEventListener('click', () => openForm(null));
    $('#btnLib', root).addEventListener('click', e => busy(e.currentTarget, async () => {
        try { const r = await post('/ingredients/library', {}); toast(r.imported ? `${r.imported} ingredientes importados` : 'Ya tienes toda la biblioteca base', r.imported ? 'ok' : 'info'); await load(); } catch (err) { toastError(err); }
    }));
    $('#btnCsv', root).addEventListener('click', () => {
        const rows = [['Nombre', 'Tipo', 'ST %', 'Azúcares %', 'MG %', 'LPD %', 'Otros sólidos %', 'PAC', 'POD', '€/kg', 'Alérgenos'],
            ...filtered().map(i => [i.name, i.typeName, i.ST, i.percentsugar, i.MG, i.LPD, i.otherSolids, i.PAC, i.POD, i.pricePerKg ?? '', i.allergens.map(a => a.name).join(', ')])];
        downloadFile('ingredientes.csv', toCSV(rows));
    });

    // ---- Formulario de alta / edición -----------------------------------------
    function openForm(ing) {
        const data = ing ? { ...ing, allergens: ing.allergens.map(a => a.id), pricePerKg: ing.referencePrice } : { ingredientType: Number(state.type) || 1, allergens: [] };
        // Para tipos en los que el PAC/POD se calcula, sólo se muestra el valor manual si lo era
        if (ing && ing.pacSource !== 'manual') data.PAC = null;
        if (ing && ing.podSource !== 'manual') data.POD = null;

        modal({
            title: ing ? `Editar · ${ing.name}` : 'Nuevo ingrediente',
            drawer: true,
            body: `
              <form id="ingForm" class="stack" autocomplete="off">
                <div class="form-grid" style="grid-template-columns:2fr 1.2fr">
                  <label class="field">Nombre<input class="input" name="name" required value="${esc(data.name || '')}"></label>
                  <label class="field">Tipo<select class="input" name="ingredientType">${meta.ingredientTypes.map(t => `<option value="${t.id}" ${t.id === data.ingredientType ? 'selected' : ''}>${t.icon} ${esc(t.name)}</option>`).join('')}</select></label>
                </div>
                <label class="field">Descripción<input class="input" name="description" value="${esc(data.description || '')}"></label>
                <div><h3 style="margin-bottom:8px">Composición</h3><div class="form-grid" id="dynFields"></div></div>
                <div class="callout" id="preview"></div>
                <div><h3 style="margin-bottom:8px">Alérgenos</h3><div class="row" id="allergens">
                  ${meta.allergens.map(a => `<span class="chip click ${data.allergens.includes(a.id) ? 'on' : ''}" data-a="${a.id}">${a.icon} ${esc(a.name)}</span>`).join('')}
                </div></div>
                <div class="form-grid">
                  <label class="field">Precio de referencia<div class="input-group"><input class="input num" name="pricePerKg" type="number" step="0.01" min="0" value="${data.pricePerKg ?? ''}"><span class="addon">€/kg</span></div>
                  <span class="hint">Se usa si no hay precio de proveedor</span></label>
                </div>
                ${ing?.providers?.length ? `<div class="small muted">Precios de proveedor: ${ing.providers.map(p => `${esc(p.name)} ${money(p.price)}/kg`).join(' · ')}</div>` : ''}
              </form>`,
            footer: '<button class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="btnSaveIng">Guardar</button>',
            onMount(el, close) {
                const form = $('#ingForm', el);
                const dyn = $('#dynFields', el);
                const values = { ...data };

                function fieldsFor(type) {
                    return meta.fieldsByType[type] || meta.fieldsByType[10];
                }
                function renderFields() {
                    const type = Number(form.ingredientType.value);
                    dyn.innerHTML = fieldsFor(type).map(f => {
                        const m = meta.fieldMeta[f] || { label: f };
                        const optional = ['PAC', 'POD'].includes(f);
                        return `<label class="field">${esc(m.label)}${optional ? ' <span class="hint">opcional</span>' : ''}
                          <div class="input-group"><input class="input num" name="${f}" type="number" step="any" ${m.min !== undefined ? `min="${m.min}"` : ''} ${m.max !== undefined ? `max="${m.max}"` : ''}
                            value="${values[f] ?? ''}" placeholder="${optional ? 'auto' : '0'}"><span class="addon">${esc(m.unit || '')}</span></div>
                          ${m.help ? `<span class="hint">${esc(m.help)}</span>` : ''}</label>`;
                    }).join('');
                    updatePreview();
                }
                function collect() {
                    const type = Number(form.ingredientType.value);
                    const out = { name: form.name.value.trim(), description: form.description.value.trim() || null, ingredientType: type };
                    for (const f of fieldsFor(type)) {
                        const v = numOrNull(form[f]?.value);
                        if (f === 'ST') out.ST = v ?? 0;
                        else if (v !== null) out[f] = v;
                    }
                    out.allergens = $$('#allergens .chip.on', el).map(c => Number(c.dataset.a));
                    out.pricePerKg = numOrNull(form.pricePerKg.value);
                    return out;
                }
                function updatePreview() {
                    const d = deriveIngredient(collect());
                    $('#preview', el).innerHTML = `
                      <div class="row" style="justify-content:space-between"><b>Valores calculados</b><span class="small muted">por 100 g</span></div>
                      <div class="grid grid-4" style="margin-top:10px;gap:8px">
                        ${[['PAC', d.PAC, d.pacSource], ['POD', d.POD, d.podSource], ['Azúcares', d.percentsugar], ['Lactosa', d.lactose], ['Otros sólidos', d.otherSolids], ['Agua', d.water], ['Alcohol', d.alcohol], ['Grasa', d.MG]]
                            .map(([k, v, src]) => `<div class="fact"><div class="k">${k}</div><div class="v">${fmt(v, 1)}${src === 'manual' ? '*' : ''}</div></div>`).join('')}
                      </div>
                      ${d.CantMax11 ? `<p class="small" style="margin-top:8px">🍷 Máximo recomendado: <b>${fmt(d.CantMax11, 0)} g/kg</b> a −11 ºC · <b>${fmt(d.CantMax18, 0)} g/kg</b> a −18 ºC</p>` : ''}
                      ${d.warnings.map(w => `<div class="diag diag-warning" style="margin-top:8px"><span>⚠️</span><span>${esc(w)}</span></div>`).join('')}`;
                }

                form.ingredientType.addEventListener('change', () => {
                    for (const input of $$('#dynFields input', el)) values[input.name] = numOrNull(input.value);
                    renderFields();
                });
                form.addEventListener('input', e => { if (e.target.name !== 'ingredientType') updatePreview(); });
                $('#allergens', el).addEventListener('click', e => { const c = e.target.closest('[data-a]'); if (c) c.classList.toggle('on'); });
                $('#btnSaveIng', el).addEventListener('click', e => busy(e.currentTarget, async () => {
                    const body = collect();
                    if (!body.name) return toast('El nombre es obligatorio', 'err');
                    try {
                        const saved = ing ? await put(`/ingredients/${ing.id}`, body) : await post('/ingredients', body);
                        invalidateIngredients();
                        toast(ing ? `«${saved.name}» actualizado${saved.refreshedRecipes ? ` · ${saved.refreshedRecipes} receta(s) recalculadas` : ''}` : `«${saved.name}» creado`);
                        close();
                        await load();
                    } catch (err) { toastError(err); }
                }));
                renderFields();
            },
        });
    }

    await load(false);
    if (params.new) openForm(null);
}
