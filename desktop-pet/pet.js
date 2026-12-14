'use strict';
const video = document.querySelector('#avatar');
const still = document.querySelector('#still');
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
if (navigator.userAgent.includes('Windows')) document.querySelector('#portrait').title = 'Clique para expandir ou recolher o chat · Ctrl+Shift+M';
const sources = Object.freeze({default: 'assets/qin/1.mp4', working: 'assets/qin/2.mp4', making_something: 'assets/qin/2.mp4', thinking: 'assets/qin/3.mp4', celebration: 'assets/qin/4.mp4'});
let latest = null, currentSrc = null, celebrationUntil = 0, previousUnread = 0, celebrationTimer;
function render(state) {
  if (!state) return;
  latest = state;
  document.body.dataset.kind = state.kind;
  document.querySelector('#status').textContent = state.label;
  document.querySelector('#detail').textContent = state.detail;
  document.querySelector('#status').title = state.scope;
  document.querySelector('.eyebrow span').textContent = state.mode === 'native' ? '· Conexão direta' : '· Local';
  const open = document.querySelector('#open');
  open.textContent = state.mode === 'native' ? state.accountPhase === 'signed_out' ? 'Entrar no Muse' : 'Reconectar ↻' : 'Abrir Muse ↗';
  open.disabled = !!state.accountPhase && state.accountPhase !== 'signed_out';
  const variant = Date.now() < celebrationUntil && state.kind === 'idle' ? 'celebration' : state.kind === 'syncing' ? 'thinking' : state.variant;
  const src = motion.matches ? null : sources[variant] ?? null;
  if (src !== currentSrc) {
    currentSrc = src; video.classList.remove('ready'); video.pause();
    if (src) { video.src = src; video.load(); void video.play().catch(() => {}); }
    else { video.removeAttribute('src'); video.load(); }
  }
}
video.addEventListener('canplay', () => { if (currentSrc) video.classList.add('ready'); });
video.addEventListener('error', () => video.classList.remove('ready'));
still.addEventListener('error', () => { still.hidden = true; });
motion.addEventListener('change', () => render(latest));
document.querySelector('#open').addEventListener('click', () => window.pet.openMuse());
document.querySelector('#hide').addEventListener('click', () => window.pet.hide());
const portrait = document.querySelector('#portrait'), menuDot = document.querySelector('#menu-dot'), orbit = document.querySelector('#orbit');
let orbitOpen = false, orbitPending = false;
function renderOrbit(expanded) {
  orbitOpen = expanded; document.body.dataset.orbit = String(expanded); orbit.hidden = !expanded;
  menuDot.setAttribute('aria-expanded', String(expanded));
  menuDot.setAttribute('aria-label', expanded ? 'Recolher menu' : 'Expandir menu');
}
async function toggleOrbit() {
  if (orbitPending) return; orbitPending = true;
  try { renderOrbit(await window.pet.setOrbit(!orbitOpen)); } finally { orbitPending = false; }
}
portrait.addEventListener('click', () => window.pet.compose());
menuDot.addEventListener('click', event => { event.stopPropagation(); void toggleOrbit(); });
document.querySelector('#orbit-account').addEventListener('click', () => window.pet.accountMenu());
for (const button of document.querySelectorAll('[data-workspace]')) button.addEventListener('click', () => window.pet.workspace(button.dataset.workspace));
window.lucide.createIcons();
document.addEventListener('keydown', event => { if (event.key === 'Escape' && orbitOpen) void window.pet.setOrbit(false); });
document.addEventListener('click', event => {
  if (orbitOpen && !event.target.closest('button,.handle')) void window.pet.setOrbit(false);
});
window.pet.onOrbit(renderOrbit);
window.pet.onState(render);
window.pet.onUnread(count => { if (count > previousUnread && latest?.kind === 'idle') { celebrationUntil = Date.now()+4500; clearTimeout(celebrationTimer); celebrationTimer=setTimeout(()=>render(latest),4600); render(latest); } previousUnread=count; const badge=document.querySelector('#unread'); badge.hidden=!count; badge.textContent=count>9?'9+':String(count); });
void window.pet.getState().then(render);
