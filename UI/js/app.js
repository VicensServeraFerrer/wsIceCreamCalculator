// Arranque de la SPA: sesión, menú y enrutado por hash (#/ruta?param=…)
import { get, getMeta, session } from './api.js';
import { $, $$, loading, toastError, esc } from './ui.js';

if (!session.token) location.replace('index.html');

export const store = { user: null, meta: null };

const routes = {
    '': () => import('./views/home.js'),
    calculator: () => import('./views/calculator.js'),
    recipes: () => import('./views/recipes.js'),
    recipe: () => import('./views/recipe.js'),
    production: () => import('./views/production.js'),
    ingredients: () => import('./views/ingredients.js'),
    providers: () => import('./views/providers.js'),
    families: () => import('./views/families.js'),
    profiles: () => import('./views/profiles.js'),
    settings: () => import('./views/settings.js'),
    guide: () => import('./views/guide.js'),
};

let cleanup = null;
let renderId = 0;

export function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, query = ''] = h.split('?');
    const [name = '', id] = path.split('/');
    return { name, id, params: Object.fromEntries(new URLSearchParams(query)) };
}

export function navigate(hash) { location.hash = hash; }

async function render() {
    const { name, id, params } = parseHash();
    const loader = routes[name] || routes[''];
    const current = ++renderId;
    $$('.nav a').forEach(a => a.classList.toggle('active', a.dataset.route === (name === 'recipe' ? 'recipes' : name || 'home')));
    try { cleanup?.(); } catch { /* noop */ }
    cleanup = null;
    const view = $('#view');
    view.innerHTML = loading();
    try {
        const mod = await loader();
        if (current !== renderId) return;
        view.innerHTML = '';
        cleanup = (await mod.default(view, { id, params, store })) || null;
        window.scrollTo(0, 0);
    } catch (e) {
        console.error(e);
        view.innerHTML = `<div class="empty"><div class="big">😵</div><h3>No se pudo cargar la página</h3><p>${esc(e.message)}</p></div>`;
    }
}

async function boot() {
    try {
        [store.user, store.meta] = await Promise.all([get('/auth/me'), getMeta()]);
    } catch (e) {
        toastError(e);
        return;
    }
    $('#userName').textContent = store.user.userName;
    $('#userEmail').textContent = store.user.email;
    if (store.user.businessName) $('#bizName').textContent = store.user.businessName;
    $('#logout').addEventListener('click', () => { session.clear(); location.replace('index.html'); });
    window.addEventListener('hashchange', render);
    render();
}

boot();
