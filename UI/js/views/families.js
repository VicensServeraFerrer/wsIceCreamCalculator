// Familias de recetas (con color y perfil de balanceo sugerido)
import { get, post, put, del } from '../api.js';
import { html, raw, esc, toast, toastError, modal, confirmDialog, busy, emptyState, $ } from '../ui.js';

const COLORS = ['#2f7d6b', '#e0566b', '#f2b01e', '#7b5ea7', '#3b6fd1', '#8a6d5a', '#e07a3a', '#4aa3a2'];

export default async function familiesView(root, { store }) {
    const profiles = store.meta.profiles;
    root.innerHTML = `
    <div class="page-head">
      <div><h1>Familias</h1><p>Agrupa tus recetas (cremas, sorbetes, especiales…) y asígnales un perfil de balanceo por defecto.</p></div>
      <div class="actions"><button class="btn btn-primary" id="btnNew">＋ Nueva familia</button></div>
    </div>
    <div class="card" id="list"></div>`;
    const list = $('#list', root);
    let families = [];

    async function load() {
        families = await get('/families');
        list.innerHTML = families.length ? `<table class="table"><thead><tr><th>Familia</th><th>Perfil sugerido</th><th class="right">Recetas</th><th></th></tr></thead><tbody>
          ${families.map(f => html`<tr data-id="${f.id}">
            <td><div class="row"><span class="dot" style="background:${f.color || '#2f7d6b'};width:14px;height:14px"></span><div><b>${f.name}</b><div class="small muted">${f.description || ''}</div></div></div></td>
            <td>${profiles.find(p => p.code === f.profileCode)?.name || '—'}</td>
            <td class="right"><a href="#/recipes?family=${f.id}">${f.recipeCount}</a></td>
            <td class="actions"><button class="btn btn-xs" data-edit>Editar</button> <button class="btn btn-xs btn-ghost btn-danger" data-del>✕</button></td></tr>`).join('')}
          </tbody></table>` : emptyState('🗂️', 'Sin familias', 'Crea familias para organizar el recetario.');
    }

    function openForm(f) {
        modal({
            title: f ? 'Editar familia' : 'Nueva familia',
            body: `<form id="famForm" class="stack">
                <label class="field">Nombre<input class="input" name="name" required value="${esc(f?.name || '')}"></label>
                <label class="field">Descripción<input class="input" name="description" value="${esc(f?.description || '')}"></label>
                <label class="field">Perfil de balanceo sugerido<select class="input" name="profileCode"><option value="">—</option>${profiles.map(p => `<option value="${p.code}" ${p.code === f?.profileCode ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
                <div class="field">Color<div class="row" id="colors">${COLORS.map(c => `<button type="button" class="btn btn-icon" data-c="${c}" style="background:${c};border:3px solid ${c === (f?.color || COLORS[0]) ? '#26221e' : 'transparent'}"></button>`).join('')}</div></div>
              </form>`,
            footer: '<button class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="ok">Guardar</button>',
            onMount(el, close) {
                let color = f?.color || COLORS[0];
                $('#colors', el).addEventListener('click', e => {
                    const b = e.target.closest('[data-c]');
                    if (!b) return;
                    color = b.dataset.c;
                    el.querySelectorAll('#colors button').forEach(x => { x.style.borderColor = x === b ? '#26221e' : 'transparent'; });
                });
                $('#ok', el).addEventListener('click', e => busy(e.currentTarget, async () => {
                    const d = Object.fromEntries(new FormData($('#famForm', el)));
                    if (!d.name.trim()) return toast('El nombre es obligatorio', 'err');
                    const body = { name: d.name.trim(), description: d.description || null, profileCode: d.profileCode || null, color };
                    try { f ? await put(`/families/${f.id}`, body) : await post('/families', body); toast('Familia guardada'); close(); load(); } catch (err) { toastError(err); }
                }));
            },
        });
    }

    list.addEventListener('click', async e => {
        const tr = e.target.closest('[data-id]');
        if (!tr) return;
        const f = families.find(x => x.id === Number(tr.dataset.id));
        if (e.target.closest('[data-edit]')) openForm(f);
        if (e.target.closest('[data-del]')) {
            if (!(await confirmDialog(`¿Borrar la familia «${f.name}»? Sus recetas quedarán sin familia.`, { ok: 'Borrar', danger: true }))) return;
            try { await del(`/families/${f.id}`); toast('Familia borrada'); load(); } catch (err) { toastError(err); }
        }
    });
    $('#btnNew', root).addEventListener('click', () => openForm(null));
    await load();
    void raw;
}
