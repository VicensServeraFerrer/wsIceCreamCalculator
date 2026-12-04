// Perfiles de balanceo: rangos min/objetivo/máx por parámetro
import { get, post, put, del } from '../api.js';
import { html, raw, esc, fmt, numOrNull, toast, toastError, modal, confirmDialog, busy, $ } from '../ui.js';

export default async function profilesView(root, { store }) {
    const params = store.meta.parameters.filter(p => p.key !== 'pac');
    root.innerHTML = `
    <div class="page-head">
      <div><h1>Perfiles de balanceo</h1><p>Rangos objetivo para cada tipo de helado. El PAC no se fija aquí: se deriva de la temperatura de servicio de cada receta.</p></div>
      <div class="actions"><button class="btn btn-primary" id="btnNew">＋ Nuevo perfil</button></div>
    </div>
    <div id="list" class="stack"></div>`;
    const list = $('#list', root);
    let profiles = [];

    async function load() {
        profiles = await get('/profiles');
        list.innerHTML = profiles.map((p, idx) => html`
          <div class="card" data-idx="${idx}">
            <div class="card-head">
              <div><h3>${p.isDefault ? '📘' : '🎯'} ${p.name}</h3><div class="small muted">${p.description || ''}</div></div>
              <div class="row">
                ${raw(p.isDefault ? '<span class="chip">Predefinido</span>' : '<button class="btn btn-sm" data-edit>Editar</button><button class="btn btn-sm btn-ghost btn-danger" data-del>Borrar</button>')}
                <button class="btn btn-sm" data-copy>⧉ ${p.isDefault ? 'Personalizar' : 'Duplicar'}</button>
              </div>
            </div>
            <div class="table-wrap"><table class="table compact"><thead><tr><th></th>${raw(params.map(x => `<th class="right">${esc(x.short)}</th>`).join(''))}</tr></thead><tbody>
              ${raw(['min', 'target', 'max'].map(k => `<tr><td class="muted small">${{ min: 'Mínimo', target: 'Objetivo', max: 'Máximo' }[k]}</td>${params.map(x => `<td class="right num">${p.targets[x.key] ? fmt(p.targets[x.key][k], x.unit === 'pts' ? 0 : 1) : '—'}</td>`).join('')}</tr>`).join(''))}
            </tbody></table></div>
          </div>`).join('');
    }

    function openForm(p, { copy = false } = {}) {
        modal({
            title: copy ? `Nuevo perfil a partir de «${p.name}»` : p ? `Editar «${p.name}»` : 'Nuevo perfil',
            wide: true,
            body: `<form id="pf" class="stack">
              <div class="form-grid" style="grid-template-columns:2fr 3fr"><label class="field">Nombre<input class="input" name="name" required value="${esc(copy ? `${p.name} (personalizado)` : p?.name || '')}"></label>
              <label class="field">Descripción<input class="input" name="description" value="${esc(p?.description || '')}"></label></div>
              <table class="table compact"><thead><tr><th>Parámetro</th><th class="right">Mínimo</th><th class="right">Objetivo</th><th class="right">Máximo</th><th>Unidad</th></tr></thead><tbody>
              ${params.map(x => `<tr><td><b>${esc(x.label)}</b><div class="small muted">${esc(x.help)}</div></td>
                ${['min', 'target', 'max'].map(k => `<td class="right"><input class="input sm num" style="width:90px" name="${x.key}.${k}" type="number" step="any" value="${p?.targets?.[x.key]?.[k] ?? ''}"></td>`).join('')}
                <td class="small muted">${x.unit === 'pts' ? 'puntos/kg' : '%'}</td></tr>`).join('')}
              </tbody></table>
              <p class="small muted">Deja vacío un parámetro para no restringirlo.</p></form>`,
            footer: '<button class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="ok">Guardar</button>',
            onMount(el, close) {
                $('#ok', el).addEventListener('click', e => busy(e.currentTarget, async () => {
                    const form = $('#pf', el);
                    const targets = {};
                    for (const x of params) {
                        const t = Object.fromEntries(['min', 'target', 'max'].map(k => [k, numOrNull(form[`${x.key}.${k}`].value)]));
                        if (t.min !== null || t.max !== null || t.target !== null) {
                            if (t.min !== null && t.max !== null && t.min > t.max) return toast(`${x.label}: el mínimo supera al máximo`, 'err');
                            targets[x.key] = t;
                        }
                    }
                    const body = { name: form.name.value.trim(), description: form.description.value || null, targets };
                    if (!body.name) return toast('El nombre es obligatorio', 'err');
                    try { p && !copy && !p.isDefault ? await put(`/profiles/${p.id}`, body) : await post('/profiles', body); toast('Perfil guardado'); close(); load(); } catch (err) { toastError(err); }
                }));
            },
        });
    }

    list.addEventListener('click', async e => {
        const card = e.target.closest('[data-idx]');
        if (!card) return;
        const p = profiles[Number(card.dataset.idx)];
        if (e.target.closest('[data-edit]')) openForm(p);
        if (e.target.closest('[data-copy]')) openForm(p, { copy: true });
        if (e.target.closest('[data-del]')) {
            if (!(await confirmDialog(`¿Borrar el perfil «${p.name}»? Las recetas que lo usan pasarán al perfil de crema.`, { ok: 'Borrar', danger: true }))) return;
            try { await del(`/profiles/${p.id}`); toast('Perfil borrado'); load(); } catch (err) { toastError(err); }
        }
    });
    $('#btnNew', root).addEventListener('click', () => openForm(null));
    await load();
}
