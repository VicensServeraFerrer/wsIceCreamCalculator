// Preferencias del usuario
import { put } from '../api.js';
import { html, numOrNull, toast, toastError, busy, $ } from '../ui.js';

export default async function settingsView(root, { store }) {
    const u = store.user;
    root.innerHTML = html`
    <div class="page-head"><div><h1>Preferencias</h1><p>Valores por defecto para la calculadora y la producción.</p></div></div>
    <div class="grid grid-2" style="align-items:start">
      <form class="card" id="f">
        <div class="card-head"><h2>Obrador</h2></div>
        <div class="card-body form-grid" style="grid-template-columns:1fr 1fr">
          <label class="field">Tu nombre<input class="input" name="userName" value="${u.userName}"></label>
          <label class="field">Heladería / obrador<input class="input" name="businessName" value="${u.businessName || ''}"></label>
          <label class="field">Teléfono<input class="input" name="phoneNum" value="${u.phoneNum || ''}"></label>
          <label class="field">Email<input class="input" value="${u.email}" disabled></label>
        </div>
        <div class="card-head" style="border-top:1px solid var(--line-2)"><h2>Trabajo</h2></div>
        <div class="card-body form-grid">
          <label class="field">Temperatura de servicio por defecto<div class="input-group"><input class="input num" name="defaultServingTemperature" type="number" step="0.5" min="-24" max="-6" value="${u.defaultServingTemperature ?? -11}"><span class="addon">ºC</span></div><span class="hint">La de tu vitrina</span></label>
          <label class="field">Capacidad de la mantecadora<div class="input-group"><input class="input num" name="machineCapacity" type="number" step="0.5" min="0" value="${u.machineCapacity ?? ''}"><span class="addon">kg/tanda</span></div></label>
          <label class="field">Overrun habitual<div class="input-group"><input class="input num" name="defaultOverrun" type="number" step="5" min="0" max="150" value="${u.defaultOverrun ?? 30}"><span class="addon">%</span></div><span class="hint">Aire incorporado al mantecar</span></label>
        </div>
        <div class="card-foot"><button class="btn btn-primary" type="submit">Guardar</button></div>
      </form>
      <div class="callout">
        <h3>¿Para qué sirven?</h3>
        <ul class="small" style="padding-left:18px;margin:8px 0 0">
          <li><b>Temperatura de servicio</b>: fija el PAC objetivo de las recetas nuevas.</li>
          <li><b>Capacidad</b>: la hoja de producción reparte el lote en tandas que caben en tu máquina.</li>
          <li><b>Overrun</b>: convierte litros de helado en kg de mezcla (≈ 1,1 kg/L).</li>
        </ul>
      </div>
    </div>`;

    $('#f', root).addEventListener('submit', e => {
        e.preventDefault();
        const btn = e.target.querySelector('[type=submit]');
        busy(btn, async () => {
            const d = Object.fromEntries(new FormData(e.target));
            try {
                const saved = await put('/auth/me', {
                    userName: d.userName.trim() || u.userName, businessName: d.businessName || null, phoneNum: d.phoneNum || null,
                    defaultServingTemperature: numOrNull(d.defaultServingTemperature), machineCapacity: numOrNull(d.machineCapacity), defaultOverrun: numOrNull(d.defaultOverrun),
                });
                Object.assign(store.user, saved);
                $('#userName').textContent = saved.userName;
                $('#bizName').textContent = saved.businessName || 'Método Corvitto';
                toast('Preferencias guardadas');
            } catch (err) { toastError(err); }
        });
    });
}
