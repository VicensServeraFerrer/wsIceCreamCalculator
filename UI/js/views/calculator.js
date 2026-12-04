// =============================================================================
//  Calculadora / balanceador de recetas
//  - Balanceo manual: cada cambio de cantidad recalcula al instante (el
//    analizador del dominio se ejecuta en el navegador).
//  - Balanceo automático: el optimizador del servidor calcula las cantidades.
// =============================================================================
import { get, post, put, getIngredients } from '../api.js';
import { html, raw, esc, fmt, money, numOrNull, toast, toastError, modal, busy, debounce, $, $$ } from '../ui.js';
import { renderBalance } from '../components/balance.js';
import { mountPicker } from '../components/picker.js';
import { analyzeRecipe } from '/domain/analyzer.js';
import { pacTargetForTemperature } from '/domain/serving.js';

const DRAFT_KEY = 'gelato.draft';

export default async function calculatorView(root, { params, store }) {
    const meta = store.meta;
    const [ingredients, families, profiles] = await Promise.all([getIngredients(true), get('/families'), get('/profiles')]);
    const byId = new Map(ingredients.map(i => [i.id, i]));

    const state = {
        recipeId: null,
        name: '',
        description: '',
        instructions: '',
        familyId: null,
        profileKey: 'code:cream',
        TS: store.user.defaultServingTemperature ?? -11,
        batch: 1000,
        mode: 'balance',
        showLimits: false,
        lines: [],
        dirty: false,
    };

    // ---- Carga de receta existente, plantilla o borrador -------------------
    if (params.id) {
        const r = await get(`/recipes/${params.id}`);
        Object.assign(state, {
            recipeId: r.shared ? null : r.id,
            name: r.shared ? `${r.name} (copia)` : r.name,
            description: r.description || '',
            instructions: r.instructions || '',
            familyId: r.shared ? null : r.familyId,
            profileKey: r.profileId ? `id:${r.profileId}` : `code:${r.profileCode || 'cream'}`,
            TS: r.TS ?? -11,
            batch: Math.round(r.totalMass || 1000),
            lines: r.lines.filter(l => byId.has(l.id)).map(l => ({ ing: byId.get(l.id), quantity: l.quantity, fixed: false, min: null, max: null })),
        });
    } else if (params.profile) {
        state.profileKey = `code:${params.profile}`;
    } else {
        try {
            const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
            if (d && d.lines?.length) {
                Object.assign(state, d, { lines: d.lines.filter(l => byId.has(l.id)).map(l => ({ ...l, ing: byId.get(l.id) })) });
                state.restored = true;
            }
        } catch { /* borrador corrupto */ }
    }

    const profileOf = key => {
        const [kind, val] = key.split(':');
        return profiles.find(p => (kind === 'id' ? String(p.id) === val : p.isDefault && p.code === val)) || profiles[0];
    };

    // ---- Plantilla --------------------------------------------------------------
    root.innerHTML = html`
    <div class="page-head">
      <div>
        <h1 id="calcTitle">${state.recipeId ? state.name : 'Nueva receta'}</h1>
        <p>${state.recipeId ? 'Editando una receta guardada.' : 'Añade ingredientes y ajusta cantidades, o deja que el optimizador las calcule.'}</p>
      </div>
      <div class="actions">
        <button class="btn" id="btnNew">＋ Nueva</button>
        ${raw(state.recipeId ? '<button class="btn" id="btnSaveCopy">Guardar como copia</button>' : '')}
        ${raw(state.recipeId ? `<a class="btn" href="#/production?recipe=${state.recipeId}">🏭 Producir</a>` : '')}
        <button class="btn btn-primary" id="btnSave">💾 Guardar receta</button>
      </div>
    </div>

    <div class="split">
      <div class="stack">
        <div class="card card-pad">
          <div class="calc-meta">
            <label class="field">Nombre de la receta<input class="input" id="fName" value="${state.name}" placeholder="p. ej. Fiordilatte"></label>
            <label class="field">Familia
              <select class="input" id="fFamily">
                <option value="">— Sin familia —</option>
                ${raw(families.map(f => `<option value="${f.id}" ${f.id === state.familyId ? 'selected' : ''}>${esc(f.name)}</option>`).join(''))}
              </select>
            </label>
            <label class="field">Perfil de balanceo
              <select class="input" id="fProfile">
                <optgroup label="Predefinidos">
                  ${raw(profiles.filter(p => p.isDefault).map(p => `<option value="code:${p.code}">${esc(p.name)}</option>`).join(''))}
                </optgroup>
                ${raw(profiles.some(p => !p.isDefault) ? `<optgroup label="Mis perfiles">${profiles.filter(p => !p.isDefault).map(p => `<option value="id:${p.id}">${esc(p.name)}</option>`).join('')}</optgroup>` : '')}
              </select>
            </label>
            <label class="field">Temperatura de servicio
              <div class="input-group"><input class="input num" id="fTS" type="number" step="0.5" min="-24" max="-6" value="${state.TS}"><span class="addon">ºC</span></div>
              <span class="hint" id="pacHint"></span>
            </label>
            <label class="field">Lote para calcular
              <div class="input-group"><input class="input num" id="fBatch" type="number" min="100" step="100" value="${state.batch}"><span class="addon">g</span></div>
            </label>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <h2>Ingredientes</h2>
            <div class="row">
              <label class="checkbox small"><input type="checkbox" id="fLimits"> Límites por ingrediente</label>
            </div>
          </div>
          <div class="card-body" style="padding-bottom:6px"><div id="pickerHost"></div></div>
          <div class="table-wrap">
            <table class="table" id="linesTable">
              <thead><tr>
                <th>Ingrediente</th><th class="right">Cantidad</th><th class="right">% mezcla</th>
                <th class="right" title="Aportación al PAC (puntos por kg)">PAC</th><th class="right" title="Aportación al POD">POD</th>
                <th class="lim-col right">Mín (g)</th><th class="lim-col right">Máx (g)</th><th></th>
              </tr></thead>
              <tbody id="linesBody"></tbody>
              <tfoot><tr><td>Total</td><td class="right num" id="totMass"></td><td class="right">100 %</td><td class="right num" id="totPac"></td><td class="right num" id="totPod"></td><td class="lim-col"></td><td class="lim-col"></td><td></td></tr></tfoot>
            </table>
          </div>
          <div class="card-foot" style="justify-content:space-between">
            <div class="row">
              <button class="btn btn-sm" id="btnScale" title="Ajusta proporcionalmente todas las cantidades al tamaño de lote">⤢ Escalar al lote</button>
              <button class="btn btn-sm btn-ghost btn-danger" id="btnClear">Vaciar</button>
            </div>
            <div class="row">
              <div class="segmented" id="modeSeg">
                <button data-mode="balance" class="${state.mode === 'balance' ? 'active' : ''}" title="Acercarse a los objetivos del perfil">🎯 Equilibrar</button>
                <button data-mode="cost" class="${state.mode === 'cost' ? 'active' : ''}" title="La receta más barata que cumpla los rangos">💶 Mínimo coste</button>
              </div>
              <button class="btn btn-accent" id="btnOptimize">⚡ Calcular cantidades</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h2>Descripción y elaboración</h2></div>
          <div class="card-body stack">
            <label class="field">Descripción breve<input class="input" id="fDesc" value="${state.description}" placeholder="p. ej. Base blanca para vitrina"></label>
            <label class="field">Proceso de elaboración<textarea class="input" id="fInstr" rows="4" placeholder="Pasteurizar a 85 ºC, maduración 4-12 h a 4 ºC, mantecar…">${state.instructions}</textarea></label>
          </div>
        </div>
      </div>

      <div class="sticky" id="balanceHost"></div>
    </div>`;

    $('#fProfile', root).value = state.profileKey;
    $('#fLimits', root).checked = state.showLimits;

    const body = $('#linesBody', root);
    const balanceHost = $('#balanceHost', root);

    // ---- Render de filas ------------------------------------------------------------
    function renderLines() {
        $$('.lim-col', root).forEach(c => c.classList.toggle('hidden', !state.showLimits));
        if (!state.lines.length) {
            body.innerHTML = `<tr><td colspan="8"><div class="empty" style="padding:26px"><div class="big">🥄</div><h3>Receta vacía</h3><p>Busca ingredientes arriba. Consejo: añade lácteos, azúcares y el ingrediente principal y pulsa «Calcular cantidades».</p></div></td></tr>`;
            return;
        }
        body.innerHTML = state.lines.map((l, i) => {
            const t = meta.ingredientTypes.find(x => x.id === l.ing.ingredientType);
            return html`
            <tr class="ing-row ${l.fixed ? 'locked' : ''}" data-i="${i}">
              <td><div class="name"><span class="type-ico" title="${t?.name || ''}">${t?.icon || '•'}</span>
                <div><div>${l.ing.name}</div><div class="small muted">ST ${fmt(l.ing.ST, 0)} · MG ${fmt(l.ing.MG, 1)} · ${l.ing.pricePerKg !== null && l.ing.pricePerKg !== undefined ? money(l.ing.pricePerKg) + '/kg' : 'sin precio'}</div></div></div></td>
              <td class="right"><div class="input-group" style="justify-content:flex-end"><input class="input sm num qty" data-f="quantity" type="number" min="0" step="0.1" value="${l.quantity ?? ''}"><span class="addon">g</span></div></td>
              <td class="right num" data-pct></td>
              <td class="right num" data-pac></td>
              <td class="right num" data-pod></td>
              <td class="lim-col right ${state.showLimits ? '' : 'hidden'}"><input class="input sm num lim" data-f="min" type="number" min="0" placeholder="—" value="${l.min ?? ''}"></td>
              <td class="lim-col right ${state.showLimits ? '' : 'hidden'}"><input class="input sm num lim" data-f="max" type="number" min="0" placeholder="${l.autoMax ? fmt(l.autoMax, 0) : '—'}" value="${l.max ?? ''}"></td>
              <td class="actions">
                <button class="btn btn-ghost btn-xs lock-btn ${l.fixed ? 'on' : ''}" data-act="lock" title="${l.fixed ? 'Cantidad fija: el optimizador no la cambia' : 'Fijar cantidad'}">${l.fixed ? '🔒' : '🔓'}</button>
                <button class="btn btn-ghost btn-xs" data-act="up" title="Subir">↑</button>
                <button class="btn btn-ghost btn-xs btn-danger" data-act="remove" title="Quitar">✕</button>
              </td>
            </tr>`;
        }).join('');
    }

    // ---- Análisis local + actualización de columnas derivadas -----------------
    let lastAnalysis = null;
    function currentProfile() { return profileOf(state.profileKey); }
    function refresh() {
        const lines = state.lines.map(l => ({ ingredient: l.ing, quantity: Number(l.quantity) || 0 }));
        const a = analyzeRecipe({ lines, profile: currentProfile(), servingTemperature: state.TS });
        lastAnalysis = a;
        const byIdx = new Map();
        let k = 0;
        state.lines.forEach((l, i) => { if ((Number(l.quantity) || 0) > 0 && l.ing) byIdx.set(i, a.breakdown[k++]); });
        $$('tr[data-i]', body).forEach(tr => {
            const b = byIdx.get(Number(tr.dataset.i));
            tr.querySelector('[data-pct]').textContent = b ? `${fmt(b.percent, 1)} %` : '—';
            tr.querySelector('[data-pac]').textContent = b ? fmt(b.pacPoints, 0) : '—';
            tr.querySelector('[data-pod]').textContent = b ? fmt(b.podPoints, 0) : '—';
        });
        $('#totMass', root).textContent = `${fmt(a.totalMass, 1)} g`;
        $('#totPac', root).textContent = fmt(a.values.pac, 0);
        $('#totPod', root).textContent = fmt(a.values.pod, 0);
        balanceHost.innerHTML = renderBalance(a, { title: 'Balanceo en vivo' });
        const pt = pacTargetForTemperature(state.TS);
        $('#pacHint', root).textContent = `PAC objetivo ${pt.target} (${pt.min}–${pt.max})`;
        saveDraft();
    }

    const saveDraft = debounce(() => {
        if (state.recipeId) return;
        const { lines, dirty, restored, ...rest } = state;
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...rest, lines: lines.map(l => ({ id: l.ing.id, quantity: l.quantity, fixed: l.fixed, min: l.min, max: l.max })) }));
    }, 400);

    function markDirty() { state.dirty = true; }

    // ---- Eventos -------------------------------------------------------------------------
    mountPicker($('#pickerHost', root), ingredients, ing => {
        state.lines.push({ ing, quantity: null, fixed: false, min: null, max: null });
        markDirty();
        renderLines();
        refresh();
        const inputs = $$('input.qty', body);
        inputs[inputs.length - 1]?.focus();
    }, { exclude: () => new Set(state.lines.map(l => l.ing.id)), types: meta.ingredientTypes });

    body.addEventListener('input', e => {
        const tr = e.target.closest('tr[data-i]');
        if (!tr || !e.target.dataset.f) return;
        const line = state.lines[Number(tr.dataset.i)];
        line[e.target.dataset.f] = numOrNull(e.target.value);
        markDirty();
        if (e.target.dataset.f === 'quantity') refresh();
    });
    body.addEventListener('click', e => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const i = Number(btn.closest('tr').dataset.i);
        if (btn.dataset.act === 'remove') state.lines.splice(i, 1);
        if (btn.dataset.act === 'lock') state.lines[i].fixed = !state.lines[i].fixed;
        if (btn.dataset.act === 'up' && i > 0) [state.lines[i - 1], state.lines[i]] = [state.lines[i], state.lines[i - 1]];
        markDirty();
        renderLines();
        refresh();
    });

    const bind = (sel, key, conv = v => v) => $(sel, root).addEventListener('input', e => { state[key] = conv(e.target.value); markDirty(); refresh(); });
    bind('#fName', 'name');
    bind('#fDesc', 'description');
    bind('#fInstr', 'instructions');
    bind('#fFamily', 'familyId', v => (v ? Number(v) : null));
    bind('#fProfile', 'profileKey');
    bind('#fTS', 'TS', v => numOrNull(v) ?? -11);
    bind('#fBatch', 'batch', v => numOrNull(v) || 1000);
    $('#fFamily', root).addEventListener('change', e => {
        const fam = families.find(f => f.id === Number(e.target.value));
        if (fam?.profileCode && !state.lines.length) { state.profileKey = `code:${fam.profileCode}`; $('#fProfile', root).value = state.profileKey; refresh(); }
    });
    $('#fLimits', root).addEventListener('change', e => { state.showLimits = e.target.checked; renderLines(); refresh(); });
    $('#modeSeg', root).addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        state.mode = b.dataset.mode;
        $$('#modeSeg button', root).forEach(x => x.classList.toggle('active', x === b));
    });

    $('#btnScale', root).addEventListener('click', () => {
        const total = state.lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0);
        if (!total) return toast('No hay cantidades que escalar', 'info');
        const f = state.batch / total;
        state.lines.forEach(l => { if (l.quantity) l.quantity = Math.round(l.quantity * f * 10) / 10; });
        renderLines(); refresh();
        toast(`Cantidades escaladas ×${fmt(f, 3)} a ${fmt(state.batch, 0)} g`);
    });
    $('#btnClear', root).addEventListener('click', () => { state.lines = []; renderLines(); refresh(); });

    $('#btnOptimize', root).addEventListener('click', e => busy(e.currentTarget, async () => {
        if (!state.lines.length) return toast('Añade primero algunos ingredientes', 'info');
        const p = currentProfile();
        try {
            const res = await post('/recipes/optimize', {
                TS: state.TS, batch: state.batch, mode: state.mode,
                ...(p.isDefault ? { profileCode: p.code } : { profileId: p.id }),
                ingredients: state.lines.map(l => ({
                    id: l.ing.id,
                    fixed: l.fixed ? Number(l.quantity) || 0 : null,
                    min: l.fixed ? null : l.min,
                    max: l.fixed ? null : l.max,
                })),
            });
            res.lines.forEach((r, i) => { state.lines[i].quantity = r.quantity; state.lines[i].autoMax = r.autoMax; });
            markDirty();
            renderLines();
            refresh();
            if (res.status === 'optimal') toast(state.mode === 'cost' ? `Receta de mínimo coste: ${money(res.analysis.cost.perKg)}/kg` : '¡Receta equilibrada! Todos los parámetros en rango.');
            else showUnmet(res);
        } catch (err) { toastError(err); }
    }));

    function showUnmet(res) {
        modal({
            title: 'Equilibrio parcial',
            body: `<p>Con los ingredientes elegidos no se pueden cumplir todos los rangos. Se ha calculado la mejor aproximación.</p>
              <table class="table compact" style="margin-top:12px"><thead><tr><th>Parámetro</th><th class="right">Valor</th><th class="right">Rango</th><th>Sugerencia</th></tr></thead><tbody>
              ${res.unmet.map(u => html`<tr><td><b>${u.label}</b></td><td class="right num">${fmt(u.value, 1)}</td><td class="right num nowrap">${fmt(u.min, 1)} – ${fmt(u.max, 1)}</td><td>${u.hint || ''}</td></tr>`).join('')}
              </tbody></table>`,
            footer: '<button class="btn btn-primary" data-close>Entendido</button>',
            wide: true,
        });
    }

    async function save(asCopy = false) {
        if (!state.name.trim()) { toast('Ponle un nombre a la receta', 'err'); $('#fName', root).focus(); return; }
        const lines = state.lines.filter(l => Number(l.quantity) > 0);
        if (!lines.length) return toast('La receta no tiene cantidades', 'err');
        const p = currentProfile();
        const body = {
            name: asCopy ? `${state.name} (copia)` : state.name.trim(),
            description: state.description, instructions: state.instructions,
            familyId: state.familyId, TS: state.TS,
            ...(p.isDefault ? { profileCode: p.code } : { profileId: p.id }),
            ingredients: lines.map(l => ({ id: l.ing.id, quantity: Number(l.quantity) })),
        };
        const saved = state.recipeId && !asCopy ? await put(`/recipes/${state.recipeId}`, body) : await post('/recipes', body);
        state.dirty = false;
        if (!state.recipeId) localStorage.removeItem(DRAFT_KEY);
        toast(`Receta «${saved.name}» guardada · nota ${saved.analysis.score}`);
        location.hash = `#/recipe/${saved.id}`;
    }
    $('#btnSave', root).addEventListener('click', e => busy(e.currentTarget, () => save().catch(toastError)));
    $('#btnSaveCopy', root)?.addEventListener('click', e => busy(e.currentTarget, () => save(true).catch(toastError)));
    $('#btnNew', root).addEventListener('click', () => {
        localStorage.removeItem(DRAFT_KEY);
        if (location.hash === '#/calculator') window.dispatchEvent(new HashChangeEvent('hashchange'));
        else location.hash = '#/calculator';
    });

    const onUnload = e => { if (state.dirty && state.recipeId) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', onUnload);

    renderLines();
    refresh();
    if (state.restored) toast('Se ha recuperado tu borrador anterior', 'info');

    return () => window.removeEventListener('beforeunload', onUnload);
}
