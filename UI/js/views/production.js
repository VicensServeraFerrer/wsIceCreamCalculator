// Producción: hoja de producción escalada (kg de mezcla o litros de helado),
// reparto en tandas según la capacidad de la mantecadora y registro de lotes.
import { get, post, del } from '../api.js';
import { html, raw, esc, fmt, money, numOrNull, toast, toastError, confirmDialog, date, busy, emptyState, $ } from '../ui.js';
import { scaleRecipe } from '/domain/production.js';
import { renderAllergens } from '../components/balance.js';

export default async function productionView(root, { params, store }) {
    const [recipes, history] = await Promise.all([get('/recipes'), get('/productions')]);
    const user = store.user;
    const state = {
        recipeId: params.recipe ? Number(params.recipe) : recipes[0]?.id ?? null,
        mode: 'mass', amount: 5, overrun: user.defaultOverrun ?? 30, machineCapacity: user.machineCapacity ?? null, notes: '',
        recipe: null,
    };

    root.innerHTML = html`
    <div class="page-head">
      <div><h1>Producción</h1><p>Escala una receta a la cantidad que necesitas, repártela en tandas y registra el lote.</p></div>
      <div class="actions"><button class="btn" id="btnPrint">🖨 Imprimir hoja</button></div>
    </div>
    ${raw(!recipes.length ? emptyState('🏭', 'No hay recetas', 'Crea una receta antes de producir.', '<a class="btn btn-primary" href="#/calculator">Abrir calculadora</a>') : `
    <div class="split">
      <div class="stack">
        <div class="card card-pad no-print">
          <div class="form-grid">
            <label class="field" style="grid-column:span 2">Receta
              <select class="input" id="pRecipe">${recipes.map(r => `<option value="${r.id}" ${r.id === state.recipeId ? 'selected' : ''}>${esc(r.name)}${r.family ? ` · ${esc(r.family.name)}` : ''}</option>`).join('')}</select>
            </label>
            <label class="field">Quiero producir
              <div class="segmented" id="pMode"><button data-m="mass" class="active">kg de mezcla</button><button data-m="volume">litros de helado</button></div>
            </label>
            <label class="field">Cantidad<div class="input-group"><input class="input num" id="pAmount" type="number" min="0.1" step="0.5" value="${state.amount}"><span class="addon" id="pUnit">kg</span></div></label>
            <label class="field">Overrun (aire)<div class="input-group"><input class="input num" id="pOverrun" type="number" min="0" max="150" step="5" value="${state.overrun}"><span class="addon">%</span></div></label>
            <label class="field">Capacidad mantecadora<div class="input-group"><input class="input num" id="pCap" type="number" min="0" step="0.5" placeholder="sin límite" value="${state.machineCapacity ?? ''}"><span class="addon">kg/tanda</span></div></label>
          </div>
        </div>
        <div id="sheet"></div>
      </div>
      <div class="stack no-print">
        <div class="card">
          <div class="card-head"><h2>Registrar lote</h2></div>
          <div class="card-body stack">
            <p class="small muted">Guarda el lote con su código, cantidades, coste y alérgenos para tener trazabilidad.</p>
            <label class="field">Notas del lote<textarea class="input" id="pNotes" rows="3" placeholder="Temperatura de pasteurización, operario, incidencias…"></textarea></label>
            <button class="btn btn-primary" id="btnSaveLot">✓ Registrar lote</button>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h2>Últimos lotes</h2></div>
          <div id="history"></div>
        </div>
      </div>
    </div>`)}`;

    if (!recipes.length) return;

    const sheetEl = $('#sheet', root);
    const historyEl = $('#history', root);

    async function loadRecipe() {
        state.recipe = await get(`/recipes/${state.recipeId}`);
        renderSheet();
    }

    function renderSheet() {
        const r = state.recipe;
        if (!r) return;
        const s = scaleRecipe(r.lines, state);
        state.sheet = s;
        sheetEl.innerHTML = html`
        <div class="card">
          <div class="card-head">
            <div><h2>${r.name}</h2><div class="small muted">Servir a ${fmt(r.TS, 0)} ºC · nota de balanceo ${r.analysis.score}</div></div>
            <div class="row"><span class="chip">${fmt(s.mixKg, 2)} kg de mezcla</span><span class="chip chip-info">≈ ${fmt(s.finishedLitres, 1)} L de helado</span>${raw(s.cost ? `<span class="chip">${money(s.cost)}${s.costComplete ? '' : ' *'}</span>` : '')}</div>
          </div>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Ingrediente</th><th class="right">%</th><th class="right">Total</th>${raw(s.batches.length > 1 ? '<th class="right">Por tanda</th>' : '')}<th class="right">Coste</th><th class="no-print" style="width:40px">✓</th></tr></thead>
            <tbody>${raw(s.lines.map((l, i) => html`<tr>
              <td><b>${l.name}</b></td><td class="right num">${fmt(l.percent, 2)} %</td>
              <td class="right num"><b>${l.display}</b></td>
              ${raw(s.batches.length > 1 ? `<td class="right num">${esc(s.batches[0].lines[i].display)}</td>` : '')}
              <td class="right num">${l.cost !== null ? money(l.cost) : '—'}</td>
              <td class="no-print"><input type="checkbox" title="Marcar como pesado"></td></tr>`).join(''))}</tbody>
          </table></div>
          <div class="card-body stack">
            ${raw(s.batches.length > 1 ? `<div class="callout">🔁 <b>${s.batches.length} tandas</b> de ${fmt(s.batches[0].mixKg, 2)} kg (capacidad ${fmt(state.machineCapacity, 1)} kg).</div>` : '')}
            <div><div class="small muted" style="font-weight:600;margin-bottom:6px">ALÉRGENOS</div>${raw(renderAllergens(r.analysis.allergens))}</div>
            ${raw(r.instructions ? `<div><div class="small muted" style="font-weight:600;margin-bottom:6px">ELABORACIÓN</div><div class="prose">${esc(r.instructions).replace(/\n/g, '<br>')}</div></div>` : '')}
          </div>
        </div>`;
    }

    function renderHistory(list) {
        historyEl.innerHTML = list.length ? `<div class="table-wrap"><table class="table compact"><tbody>${list.slice(0, 15).map(p => html`
          <tr data-id="${p.id}"><td><b>${p.lot}</b><div class="small muted">${p.recipeName}</div></td><td class="small">${date(p.producedAt)}<div class="muted">${fmt(p.mixKg, 2)} kg</div></td>
          <td class="actions"><button class="btn btn-ghost btn-xs btn-danger" data-del title="Borrar registro">✕</button></td></tr>`).join('')}</tbody></table></div>`
            : '<div class="card-body muted small">Aún no hay lotes registrados.</div>';
    }

    $('#pRecipe', root).addEventListener('change', e => { state.recipeId = Number(e.target.value); loadRecipe().catch(toastError); });
    $('#pMode', root).addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        e.preventDefault();
        state.mode = b.dataset.m;
        root.querySelectorAll('#pMode button').forEach(x => x.classList.toggle('active', x === b));
        $('#pUnit', root).textContent = state.mode === 'mass' ? 'kg' : 'L';
        renderSheet();
    });
    const bind = (sel, key) => $(sel, root).addEventListener('input', e => { state[key] = numOrNull(e.target.value); renderSheet(); });
    bind('#pAmount', 'amount');
    bind('#pOverrun', 'overrun');
    bind('#pCap', 'machineCapacity');
    $('#btnPrint', root).addEventListener('click', () => window.print());
    $('#btnSaveLot', root).addEventListener('click', e => busy(e.currentTarget, async () => {
        try {
            if (!state.amount || state.amount <= 0) return toast('Indica una cantidad', 'err');
            const res = await post('/productions', {
                recipeId: state.recipeId, mode: state.mode, amount: state.amount, overrun: state.overrun ?? 0,
                machineCapacity: state.machineCapacity, notes: $('#pNotes', root).value || null, save: true,
            });
            toast(`Lote ${res.production.lot} registrado`);
            $('#pNotes', root).value = '';
            renderHistory(await get('/productions'));
        } catch (err) { toastError(err); }
    }));
    historyEl.addEventListener('click', async e => {
        const b = e.target.closest('[data-del]');
        if (!b) return;
        if (!(await confirmDialog('¿Borrar este registro de lote?', { ok: 'Borrar', danger: true }))) return;
        try { await del(`/productions/${b.closest('tr').dataset.id}`); renderHistory(await get('/productions')); } catch (err) { toastError(err); }
    });

    renderHistory(history);
    await loadRecipe();
}
