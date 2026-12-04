// Ficha de receta: composición, balanceo, elaboración e historial de lotes
import { get, post, del, getIngredients } from '../api.js';
import { html, raw, esc, fmt, money, scoreBadge, toast, toastError, confirmDialog, date, $, downloadFile, toCSV } from '../ui.js';
import { renderBalance } from '../components/balance.js';
import { analyzeRecipe } from '/domain/analyzer.js';

export default async function recipeView(root, { id, store }) {
    const [r, productions, ingredients] = await Promise.all([
        get(`/recipes/${id}`), get(`/productions?recipeId=${id}`), getIngredients(),
    ]);
    const byId = new Map(ingredients.map(i => [i.id, i]));
    const a = r.analysis;
    const mass = a.totalMass || 1;

    root.innerHTML = html`
    <div class="page-head">
      <div>
        <div class="row" style="margin-bottom:6px">
          <a href="#/recipes" class="small">← Recetario</a>
          ${raw(r.family ? `<span class="chip"><span class="dot" style="background:${esc(r.family.color || '#2f7d6b')}"></span>${esc(r.family.name)}</span>` : '')}
          ${raw(r.shared ? '<span class="chip chip-info">Compartida por tu obrador</span>' : '')}
        </div>
        <h1>${r.name} ${raw(scoreBadge(a.score))}</h1>
        <p>${r.description || ''}</p>
      </div>
      <div class="actions">
        <button class="btn" id="btnPrint">🖨 Imprimir ficha</button>
        <button class="btn" id="btnCsv">⬇ CSV</button>
        <button class="btn" id="btnDup">⧉ Duplicar</button>
        ${raw(r.shared ? '' : '<button class="btn btn-danger" id="btnDel">Borrar</button>')}
        <a class="btn" href="#/calculator?id=${r.id}">⚖️ ${r.shared ? 'Copiar y editar' : 'Editar'}</a>
        <a class="btn btn-primary" href="#/production?recipe=${r.id}">🏭 Producir</a>
      </div>
    </div>

    <div class="split">
      <div class="stack">
        <div class="card">
          <div class="card-head"><h2>Composición</h2><span class="muted small">Receta base de ${fmt(mass, 0)} g · perfil «${r.profile?.name || '—'}»</span></div>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Ingrediente</th><th class="right">Cantidad</th><th class="right">%</th><th class="right">Por kg</th><th class="right">€/kg</th><th class="right">Coste</th></tr></thead>
            <tbody>${raw(r.lines.map(l => html`<tr>
              <td><span style="margin-right:6px">${l.typeIcon || ''}</span><b>${l.name}</b></td>
              <td class="right num">${fmt(l.quantity, 1)} g</td>
              <td class="right num">${fmt((l.quantity * 100) / mass, 2)} %</td>
              <td class="right num">${fmt((l.quantity * 1000) / mass, 1)} g</td>
              <td class="right num">${l.pricePerKg !== null && l.pricePerKg !== undefined ? money(l.pricePerKg) : '—'}</td>
              <td class="right num">${l.pricePerKg !== null && l.pricePerKg !== undefined ? money((l.pricePerKg * l.quantity) / 1000, 3) : '—'}</td>
            </tr>`).join(''))}</tbody>
            <tfoot><tr><td>Total</td><td class="right num">${fmt(mass, 1)} g</td><td class="right">100 %</td><td class="right">1000 g</td><td class="right num">${a.cost.total ? money(a.cost.perKg) : '—'}</td><td class="right num">${a.cost.total ? money(a.cost.total, 3) : '—'}</td></tr></tfoot>
          </table></div>
        </div>

        <div class="card">
          <div class="card-head"><h2>¿Y a otra temperatura?</h2><span class="muted small">Simulación sin guardar</span></div>
          <div class="card-body">
            <div class="row" id="tsChips">
              ${raw([-10, -11, -12, -14, -16, -18, -20].map(t => `<span class="chip click ${t === r.TS ? 'on' : ''}" data-t="${t}">${t} ºC</span>`).join(''))}
            </div>
            <p class="small muted" style="margin-top:10px" id="tsInfo"></p>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h2>Elaboración</h2></div>
          <div class="card-body prose">${raw(r.instructions ? esc(r.instructions).replace(/\n/g, '<br>') : '<span class="muted">Sin instrucciones. Puedes añadirlas al editar la receta.</span>')}</div>
        </div>

        <div class="card">
          <div class="card-head"><h2>Lotes producidos</h2><span class="muted small">${productions.length} registro(s)</span></div>
          ${raw(productions.length ? `<div class="table-wrap"><table class="table compact"><thead><tr><th>Lote</th><th>Fecha</th><th class="right">Mezcla</th><th class="right">Helado</th><th class="right">Coste</th></tr></thead><tbody>
            ${productions.map(p => html`<tr><td><b>${p.lot}</b></td><td>${date(p.producedAt)}</td><td class="right num">${fmt(p.mixKg, 2)} kg</td><td class="right num">${fmt(p.finishedLitres, 1)} L</td><td class="right num">${p.cost !== null ? money(p.cost) : '—'}</td></tr>`).join('')}
            </tbody></table></div>` : '<div class="card-body muted">Todavía no se ha producido ningún lote de esta receta.</div>')}
        </div>
      </div>
      <div class="sticky" id="balanceHost">${raw(renderBalance(a))}</div>
    </div>`;

    // Simulación a otra temperatura (analizador local)
    const lines = r.lines.filter(l => byId.has(l.id)).map(l => ({ ingredient: byId.get(l.id), quantity: l.quantity }));
    const profile = r.profile?.targets ? r.profile : null;
    $('#tsChips', root).addEventListener('click', e => {
        const chip = e.target.closest('[data-t]');
        if (!chip) return;
        const t = Number(chip.dataset.t);
        root.querySelectorAll('#tsChips .chip').forEach(c => c.classList.toggle('on', c === chip));
        const sim = analyzeRecipe({ lines, profile, servingTemperature: t });
        $('#balanceHost', root).innerHTML = renderBalance(sim, { title: t === r.TS ? 'Balanceo' : `Simulación a ${t} ºC` });
        const pac = sim.checks.find(c => c.key === 'pac');
        $('#tsInfo', root).textContent = pac.status === 'ok'
            ? `A ${t} ºC el PAC (${fmt(pac.value, 0)}) está dentro del rango ${fmt(pac.min, 0)}–${fmt(pac.max, 0)}.`
            : `A ${t} ºC haría falta un PAC de ${fmt(pac.min, 0)}–${fmt(pac.max, 0)} (tiene ${fmt(pac.value, 0)}). Usa la calculadora con esa temperatura para reequilibrarla.`;
    });
    $('#tsInfo', root).textContent = `Temperatura ideal para el PAC actual: ${fmt(a.idealServingTemperature, 1)} ºC.`;

    $('#btnPrint', root).addEventListener('click', () => window.print());
    $('#btnCsv', root).addEventListener('click', () => {
        const rows = [['Ingrediente', 'Cantidad (g)', '%', '€/kg'], ...r.lines.map(l => [l.name, l.quantity, Math.round((l.quantity * 10000) / mass) / 100, l.pricePerKg ?? '']),
            [], ['Parámetro', 'Valor', 'Mín', 'Objetivo', 'Máx'], ...a.checks.map(c => [c.label, c.value, c.min ?? '', c.target ?? '', c.max ?? ''])];
        downloadFile(`${r.name}.csv`, toCSV(rows));
    });
    $('#btnDup', root).addEventListener('click', async () => {
        try { const c = await post(`/recipes/${r.id}/duplicate`, {}); toast(`Creada «${c.name}»`); location.hash = `#/recipe/${c.id}`; } catch (e) { toastError(e); }
    });
    $('#btnDel', root)?.addEventListener('click', async () => {
        if (!(await confirmDialog(`¿Borrar «${r.name}»?`, { ok: 'Borrar', danger: true }))) return;
        try { await del(`/recipes/${r.id}`); toast('Receta borrada'); location.hash = '#/recipes'; } catch (e) { toastError(e); }
    });
    void store;
}
