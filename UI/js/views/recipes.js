// Recetario: tarjetas con filtros por nombre, familia y favoritos
import { get, patch, post, del } from '../api.js';
import { html, raw, esc, fmt, money, scoreBadge, toast, toastError, confirmDialog, emptyState, debounce, $, $$, downloadFile, toCSV } from '../ui.js';

export default async function recipesView(root, { params }) {
    const families = await get('/families');
    const state = { q: params.q || '', familyId: params.family || '', favorite: false, recipes: [] };

    root.innerHTML = html`
    <div class="page-head">
      <div><h1>Recetario</h1><p>Todas tus recetas con su nota de balanceo, coste y temperatura de servicio.</p></div>
      <div class="actions">
        <button class="btn" id="btnExport">⬇ Exportar CSV</button>
        <a class="btn btn-primary" href="#/calculator">＋ Nueva receta</a>
      </div>
    </div>
    <div class="card card-pad" style="margin-bottom:16px">
      <div class="row">
        <input class="input" id="q" type="search" placeholder="Buscar receta…" style="max-width:280px" value="${state.q}">
        <div class="row" id="famChips">
          <span class="chip click ${state.familyId ? '' : 'on'}" data-fam="">Todas</span>
          ${raw(families.map(f => `<span class="chip click ${String(f.id) === state.familyId ? 'on' : ''}" data-fam="${f.id}"><span class="dot" style="background:${esc(f.color || '#2f7d6b')}"></span>${esc(f.name)} <span class="muted">${f.recipeCount}</span></span>`).join(''))}
          <span class="chip click" data-fam="none">Sin familia</span>
        </div>
        <label class="checkbox" style="margin-left:auto"><input type="checkbox" id="fav"> ★ Sólo favoritas</label>
      </div>
    </div>
    <div id="list"></div>`;

    const list = $('#list', root);

    async function load() {
        const qs = new URLSearchParams();
        if (state.q) qs.set('q', state.q);
        if (state.familyId) qs.set('familyId', state.familyId);
        if (state.favorite) qs.set('favorite', 'true');
        state.recipes = await get(`/recipes?${qs}`);
        render();
    }

    function render() {
        if (!state.recipes.length) {
            list.innerHTML = emptyState('📒', 'No hay recetas', state.q || state.familyId ? 'Prueba con otros filtros.' : 'Crea tu primera receta en la calculadora.', '<a class="btn btn-primary" href="#/calculator">Abrir calculadora</a>');
            return;
        }
        list.innerHTML = `<div class="recipe-grid">${state.recipes.map(r => html`
          <div class="card recipe-card" style="--c:${r.family?.color || '#2f7d6b'}" data-id="${r.id}">
            <div class="top"></div>
            <div class="body" data-open>
              <div class="title">
                <div><h3>${r.name}</h3><div class="desc">${r.description || ''}</div></div>
                <div class="row" style="flex-wrap:nowrap">${raw(scoreBadge(r.score))}
                  ${raw(r.shared ? '<span class="chip chip-info" title="Compartida por tu obrador">compartida</span>' : `<button class="star ${r.favorite ? 'on' : ''}" data-fav title="Favorita">★</button>`)}</div>
              </div>
              <div class="row" style="margin-top:8px;gap:6px">
                ${raw(r.family ? `<span class="chip"><span class="dot" style="background:${esc(r.family.color || '#2f7d6b')}"></span>${esc(r.family.name)}</span>` : '')}
                <span class="chip">❄️ ${fmt(r.TS, 0)} ºC</span>
                ${raw(r.price ? `<span class="chip">${money(r.price)}/kg</span>` : '')}
              </div>
              <div class="facts">
                <div class="fact"><div class="k">PAC</div><div class="v">${fmt(r.PACTotal, 0)}</div></div>
                <div class="fact"><div class="k">POD</div><div class="v">${fmt(r.PODTotal, 0)}</div></div>
                <div class="fact"><div class="k">MG</div><div class="v">${fmt(r.MGTotal, 1)}</div></div>
                <div class="fact"><div class="k">ST</div><div class="v">${fmt(r.STTotal, 1)}</div></div>
              </div>
              <div class="ings">${r.lines.map(l => l.name).join(' · ')}</div>
            </div>
            <div class="foot">
              <a class="btn btn-xs btn-ghost" href="#/calculator?id=${r.id}">⚖️ Editar</a>
              <a class="btn btn-xs btn-ghost" href="#/production?recipe=${r.id}">🏭 Producir</a>
              <button class="btn btn-xs btn-ghost" data-dup>⧉ Duplicar</button>
              ${raw(r.shared ? '' : '<button class="btn btn-xs btn-ghost btn-danger" data-del style="margin-left:auto">Borrar</button>')}
            </div>
          </div>`).join('')}</div>`;
    }

    list.addEventListener('click', async e => {
        const card = e.target.closest('[data-id]');
        if (!card) return;
        const id = Number(card.dataset.id);
        const rec = state.recipes.find(r => r.id === id);
        try {
            if (e.target.closest('[data-fav]')) {
                rec.favorite = !rec.favorite;
                await patch(`/recipes/${id}`, { favorite: rec.favorite });
                return render();
            }
            if (e.target.closest('[data-dup]')) {
                const copy = await post(`/recipes/${id}/duplicate`, {});
                toast(`Creada «${copy.name}»`);
                return load();
            }
            if (e.target.closest('[data-del]')) {
                if (!(await confirmDialog(`¿Borrar la receta «${rec.name}»? Esta acción no se puede deshacer.`, { ok: 'Borrar', danger: true }))) return;
                await del(`/recipes/${id}`);
                toast('Receta borrada');
                return load();
            }
            if (e.target.closest('[data-open]')) location.hash = `#/recipe/${id}`;
        } catch (err) { toastError(err); }
    });

    $('#q', root).addEventListener('input', debounce(e => { state.q = e.target.value.trim(); load().catch(toastError); }, 250));
    $('#fav', root).addEventListener('change', e => { state.favorite = e.target.checked; load().catch(toastError); });
    $('#famChips', root).addEventListener('click', e => {
        const chip = e.target.closest('[data-fam]');
        if (!chip) return;
        state.familyId = chip.dataset.fam;
        $$('#famChips .chip', root).forEach(c => c.classList.toggle('on', c === chip));
        load().catch(toastError);
    });
    $('#btnExport', root).addEventListener('click', () => {
        const rows = [['Receta', 'Familia', 'Temp. servicio (ºC)', 'Nota', 'PAC', 'POD', 'Azúcares %', 'MG %', 'LPD %', 'Otros sólidos %', 'ST %', 'Coste €/kg', 'Ingredientes']];
        state.recipes.forEach(r => rows.push([r.name, r.family?.name || '', r.TS, r.score, r.PACTotal, r.PODTotal, r.sugarsTotal, r.MGTotal, r.LPDTotal, r.otherSolidsTotal, r.STTotal, r.price ?? '',
            r.lines.map(l => `${l.name} ${l.quantity} g`).join(', ')]));
        downloadFile('recetario.csv', toCSV(rows));
    });

    await load();
}
