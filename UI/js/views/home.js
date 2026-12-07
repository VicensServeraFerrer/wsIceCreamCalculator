// Inicio: resumen, accesos rápidos y recetas recientes
import { get } from '../api.js';
import { html, raw, fmt, money, scoreBadge, date, $ } from '../ui.js';

export default async function homeView(root, { store }) {
    const [me, recipes, productions] = await Promise.all([get('/auth/me'), get('/recipes'), get('/productions?limit=5')]);
    const s = me.stats;
    const recent = recipes.slice(0, 6);
    const avg = recipes.length ? Math.round(recipes.reduce((t, r) => t + (r.score || 0), 0) / recipes.length) : null;
    const toFix = recipes.filter(r => (r.score ?? 0) < 75).slice(0, 4);
    const hour = new Date().getHours();
    const hello = hour < 13 ? 'Buenos días' : hour < 20 ? 'Buenas tardes' : 'Buenas noches';

    root.innerHTML = html`
    <div class="page-head">
      <div><h1>${hello}, ${store.user.userName.split(' ')[0]} 👋</h1><p>¿Qué helado vamos a equilibrar hoy?</p></div>
      <div class="actions"><a class="btn btn-primary" href="#/calculator">⚖️ Nueva receta</a></div>
    </div>

    <div class="grid grid-4">
      <a class="card stat" href="#/recipes" style="color:inherit"><span class="ico">📒</span><div class="label">Recetas</div><div class="value">${s.recipes}</div></a>
      <a class="card stat" href="#/ingredients" style="color:inherit"><span class="ico">🥛</span><div class="label">Ingredientes</div><div class="value">${s.ingredients}</div></a>
      <a class="card stat" href="#/providers" style="color:inherit"><span class="ico">🚚</span><div class="label">Proveedores</div><div class="value">${s.providers}</div></a>
      <a class="card stat" href="#/production" style="color:inherit"><span class="ico">🏭</span><div class="label">Lotes producidos</div><div class="value">${s.productions}</div></a>
    </div>

    <h2 style="margin:26px 0 12px">Empezar desde un perfil</h2>
    <div class="grid grid-3">
      ${raw(store.meta.profiles.map(p => html`
        <a class="card card-pad" href="#/calculator?profile=${p.code}" style="color:inherit;display:block">
          <div class="row" style="justify-content:space-between"><h3>${p.name}</h3><span class="chip">${fmt(p.targets.totalSolids?.target, 0)} % ST</span></div>
          <p class="small muted" style="margin-top:6px">${p.description}</p>
          <div class="row small" style="margin-top:10px;gap:6px">
            <span class="chip">Azúc. ${fmt(p.targets.sugars?.min, 0)}–${fmt(p.targets.sugars?.max, 0)} %</span>
            <span class="chip">MG ${fmt(p.targets.fat?.min, 0)}–${fmt(p.targets.fat?.max, 0)} %</span>
            <span class="chip">POD ${fmt(p.targets.pod?.target, 0)}</span>
          </div>
        </a>`).join(''))}
    </div>

    <div class="grid grid-2" style="margin-top:26px;align-items:start">
      <div class="card">
        <div class="card-head"><h2>Recetas recientes</h2>${raw(avg !== null ? `<span class="small muted">Nota media ${scoreBadge(avg)}</span>` : '')}</div>
        ${raw(recent.length ? `<table class="table"><tbody>${recent.map(r => html`<tr>
          <td><a href="#/recipe/${r.id}"><b>${r.name}</b></a><div class="small muted">${r.family?.name || 'Sin familia'} · ${fmt(r.TS, 0)} ºC</div></td>
          <td class="right num small">PAC ${fmt(r.PACTotal, 0)}<br>${r.price ? money(r.price) + '/kg' : ''}</td>
          <td class="right">${raw(scoreBadge(r.score))}</td></tr>`).join('')}</tbody></table>`
            : '<div class="card-body"><p class="muted">Aún no tienes recetas. Empieza desde uno de los perfiles de arriba.</p></div>')}
      </div>
      <div class="stack">
        ${raw(toFix.length ? `<div class="card"><div class="card-head"><h2>Necesitan un repaso</h2><span class="chip chip-warn">nota &lt; 75</span></div>
          <table class="table"><tbody>${toFix.map(r => html`<tr><td><b>${r.name}</b></td><td class="right">${raw(scoreBadge(r.score))}</td>
          <td class="actions"><a class="btn btn-xs" href="#/calculator?id=${r.id}">Reequilibrar</a></td></tr>`).join('')}</tbody></table></div>` : '')}
        <div class="card">
          <div class="card-head"><h2>Últimos lotes</h2><a class="small" href="#/production">Ver producción →</a></div>
          ${raw(productions.length ? `<table class="table compact"><tbody>${productions.map(p => html`<tr><td><b>${p.lot}</b><div class="small muted">${p.recipeName}</div></td><td class="small">${date(p.producedAt)}</td><td class="right num">${fmt(p.mixKg, 2)} kg</td></tr>`).join('')}</tbody></table>`
            : '<div class="card-body"><p class="muted small">Todavía no has registrado ningún lote.</p></div>')}
        </div>
        <div class="callout small">💡 <b>Consejo:</b> el PAC objetivo depende de la temperatura de la vitrina. A −11 ºC necesitas 261-280; a −14 ºC ≈ 330 y a −18 ºC 401-420. <a href="#/guide">Más en la guía →</a></div>
      </div>
    </div>`;
    void $;
}
