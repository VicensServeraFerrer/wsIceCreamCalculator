import { api, session } from './api.js';

if (session.token) location.replace('app.html');

const tabs = document.querySelectorAll('#authTabs button');
const forms = { login: document.getElementById('loginForm'), register: document.getElementById('registerForm') };
tabs.forEach(t => t.addEventListener('click', () => {
    tabs.forEach(x => x.classList.toggle('active', x === t));
    Object.entries(forms).forEach(([k, f]) => f.classList.toggle('hidden', k !== t.dataset.tab));
}));

if (new URLSearchParams(location.search).has('expired')) {
    forms.login.querySelector('[data-error]').textContent = 'Tu sesión ha caducado. Vuelve a entrar.';
}

async function submit(form, fn) {
    const err = form.querySelector('[data-error]');
    const btn = form.querySelector('button[type=submit]');
    err.textContent = '';
    btn.disabled = true;
    try {
        const { jwt } = await fn(Object.fromEntries(new FormData(form)));
        session.set(jwt);
        location.replace('app.html');
    } catch (e) {
        err.textContent = e.message;
    } finally {
        btn.disabled = false;
    }
}

forms.login.addEventListener('submit', e => {
    e.preventDefault();
    submit(forms.login, d => api('/auth/login', { method: 'POST', body: { email: d.email, password: d.password }, auth: false }));
});

forms.register.addEventListener('submit', e => {
    e.preventDefault();
    submit(forms.register, d => api('/auth/register', {
        method: 'POST', auth: false,
        body: {
            name: d.name, email: d.email, password: d.password,
            tlf: d.tlf || null, businessName: d.businessName || null,
            importLibrary: forms.register.importLibrary.checked,
        },
    }));
});
