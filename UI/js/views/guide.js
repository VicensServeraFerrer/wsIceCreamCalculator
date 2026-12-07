// Guía del método de balanceo y de la herramienta
import { html, raw, esc, fmt, $ } from '../ui.js';
import { pacTargetForTemperature, temperatureForPAC } from '/domain/serving.js';

export default async function guideView(root, { store }) {
    const { parameters, coefficients: C, profiles } = store.meta;
    root.innerHTML = html`
    <div class="page-head"><div><h1>Guía del método</h1><p>Cómo calcula la aplicación y cómo interpretar cada parámetro (basado en el método de balanceo de Angelo Corvitto, «Los secretos del helado»).</p></div>
      <div class="actions"><button class="btn" onclick="window.print()">🖨 Imprimir</button></div></div>

    <div class="grid grid-2" style="align-items:start">
      <div class="stack">
        <div class="card"><div class="card-head"><h2>1 · Se balancea sobre 1 kg de mezcla</h2></div><div class="card-body prose">
          <p>Cada ingrediente se describe por su composición en %: <b>sólidos totales</b>, <b>azúcares</b>, <b>materia grasa</b>, <b>LPD</b> (sólidos lácteos no grasos) y <b>otros sólidos</b>, más su <b>PAC</b> (poder anticongelante) y <b>POD</b> (poder edulcorante), en la escala en la que la sacarosa vale 100.</p>
          <p>La receta suma cada columna. Los sólidos se expresan en % del peso; PAC y POD en <b>puntos por kg de mezcla</b>:</p>
          <div class="formula">PAC receta = Σ (gramos · PAC ingrediente / 100) · 1000 / masa total</div>
          <p>La lactosa no se cuenta en «azúcares»: va dentro de la LPD (el ${fmt(C.LACTOSE_IN_LPD * 100, 0)} % de la leche en polvo desnatada es lactosa) y aporta PAC ${fmt(C.LACTOSE_PAC * 100, 0)}, como la sacarosa. Igual que en las tablas del libro, su dulzor (POD ${fmt(C.LACTOSE_POD * 100, 0)}) no se suma al dulzor de la mezcla.</p>
          <p>El <b>dulzor</b> del libro es el POD de la mezcla en %: un dulzor del 18 % equivale a 180 puntos.</p>
        </div></div>

        <div class="card"><div class="card-head"><h2>2 · El PAC depende de la temperatura de servicio</h2></div><div class="card-body prose">
          <p>Cuanto más fría está la vitrina, más PAC hace falta para que el helado siga siendo cremoso. La aplicación sigue la tabla del libro: −10 ºC → 241-260, −11 ºC → 261-280 … −18 ºC → 401-420 (cada grado más de frío, 20 puntos más):</p>
          <div class="formula">PAC objetivo = 20 · |T| + 50   (± 10)</div>
          <div class="row" style="margin-top:10px">
            <label class="field" style="width:150px">Temperatura<div class="input-group"><input class="input num" id="gT" type="number" step="0.5" value="-12"><span class="addon">ºC</span></div></label>
            <div class="callout" id="gOut" style="flex:1"></div>
          </div>
          <div class="row" style="margin-top:10px">
            <label class="field" style="width:150px">PAC de una receta<input class="input num" id="gP" type="number" value="300"></label>
            <div class="callout" id="gOut2" style="flex:1"></div>
          </div>
        </div></div>

        <div class="card"><div class="card-head"><h2>3 · Cómo se calcula el PAC de cada ingrediente</h2></div><div class="card-body">
          <table class="table compact"><tbody>
            <tr><td>🥛 Lácteos</td><td>lactosa (LPD · ${fmt(C.LACTOSE_IN_LPD, 2)}) · ${fmt(C.LACTOSE_PAC, 1)} + azúcares añadidos</td></tr>
            <tr><td>🍬 Azúcares</td><td>valor por 100 g de producto: sacarosa 100 · dextrosa 190 · azúcar invertido y miel 190 · fructosa 190 · jarabe de glucosa 62 DE 120 · 44 DE 90 · glucosa atomizada 38 DE 45</td></tr>
            <tr><td>🍓 Fruta</td><td>azúcares · ${fmt(C.FRUIT_SUGAR_PAC, 1)}</td></tr>
            <tr><td>🍫 Cacao</td><td>azúcares − cacao puro sin grasa · ${fmt(-C.COCOA_SOLIDS_PAC, 1)} − manteca de cacao · ${fmt(-C.COCOA_BUTTER_PAC, 1)}<div class="small muted">Ej. del libro: 50 g de cacao en polvo (22 % grasa, 78 % cacao puro) → 11 · 0,9 + 39 · 1,8 = 80 puntos de endurecimiento. Si no indicas la manteca, toda la grasa se toma como manteca; si das el cacao total (p. ej. cobertura 70 %), el cacao puro = total − manteca.</div></td></tr>
            <tr><td>🥜 Frutos secos</td><td>azúcares − grasa · ${fmt(-C.VEGETABLE_FAT_PAC, 1)}<div class="small muted">Ej. del libro: 100 g de pasta de avellana con 65 % de grasa → 65 · 1,4 = 91 puntos de endurecimiento.</div></td></tr>
            <tr><td>🧀 Queso / 🧂 salado</td><td>PAC lácteo + sal · ${fmt(C.SALT_PAC, 1)} (la sal tiene PAC 100, como la sacarosa; 4-8 g por kg)</td></tr>
            <tr><td>🍷 Alcohol</td><td>azúcares + grados · ${fmt(C.ALCOHOL_PAC_PER_DEGREE, 0)} — cantidad máx. = (PAC objetivo − ${C.MIN_SUGAR_PAC}) / (PAC/100) g/kg</td></tr>
          </tbody></table>
          <p class="small muted" style="margin-top:8px">Los coeficientes están centralizados en <span class="kbd">domain/constants.js</span> para poder ajustarlos al valor exacto del libro. Si introduces PAC/POD manualmente en un ingrediente, prevalecen sobre el cálculo.</p>
        </div></div>
      </div>

      <div class="stack">
        <div class="card"><div class="card-head"><h2>4 · Qué controla cada parámetro</h2></div><div class="card-body">
          <table class="table compact"><tbody>${raw(parameters.map(p => html`<tr><td><b>${p.label}</b></td><td class="small">${p.help}</td></tr>`).join(''))}</tbody></table>
        </div></div>

        <div class="card"><div class="card-head"><h2>5 · Rangos orientativos</h2></div><div class="table-wrap">
          <table class="table compact"><thead><tr><th>Perfil</th><th class="right">Azúc.</th><th class="right">MG</th><th class="right">LPD</th><th class="right">ST</th><th class="right">POD</th></tr></thead><tbody>
          ${raw(profiles.map(p => html`<tr><td>${p.name}</td>${raw(['sugars', 'fat', 'lpd', 'totalSolids', 'pod'].map(k => `<td class="right num nowrap">${p.targets[k] ? `${fmt(p.targets[k].min, 0)}–${fmt(p.targets[k].max, 0)}` : '—'}</td>`).join(''))}</tr>`).join(''))}
          </tbody></table></div>
          <div class="card-body small muted">Puedes crear tus propios perfiles en «Perfiles de balanceo».</div>
        </div>

        <div class="card"><div class="card-head"><h2>6 · El optimizador</h2></div><div class="card-body prose">
          <p>«Calcular cantidades» resuelve un problema de <b>programación lineal por metas</b> (GLPK):</p>
          <ul>
            <li>La suma de ingredientes es exactamente el lote.</li>
            <li>Cada parámetro debe quedar <b>dentro de su rango</b> (prioridad máxima) y lo más cerca posible del <b>objetivo</b>.</li>
            <li>Respeta las cantidades <b>fijadas</b> 🔒 y los <b>mínimos/máximos</b> por ingrediente. Estabilizantes, especias y licores tienen un máximo automático según su dosis.</li>
            <li>En modo <b>mínimo coste</b> busca la receta más barata que cumpla los rangos.</li>
          </ul>
          <p>Si un rango es imposible con los ingredientes elegidos, te dice cuál y qué tipo de ingrediente añadir.</p>
        </div></div>

        <div class="callout small">⚠️ Los valores de la biblioteca y de los perfiles son orientativos. Ajusta siempre la composición a la ficha técnica de tus materias primas y valida las recetas en producción.</div>
      </div>
    </div>`;

    const upd = () => {
        const t = Number($('#gT', root).value);
        const p = pacTargetForTemperature(t);
        $('#gOut', root).innerHTML = `A <b>${fmt(p.temperature, 1)} ºC</b> necesitas un PAC de <b>${p.target}</b> (rango ${p.min}–${p.max}).`;
        const pac = Number($('#gP', root).value);
        $('#gOut2', root).innerHTML = `Con PAC <b>${esc(fmt(pac, 0))}</b> la temperatura ideal de servicio es <b>${fmt(temperatureForPAC(pac), 1)} ºC</b>.`;
    };
    $('#gT', root).addEventListener('input', upd);
    $('#gP', root).addEventListener('input', upd);
    upd();
}
