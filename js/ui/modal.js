const backdrop = () => document.getElementById('modal-backdrop');
const titleEl = () => document.getElementById('modal-title');
const bodyEl = () => document.getElementById('modal-body');

let closeCallback = null;

export function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function openModal(title, htmlContent, onMount = null, onClose = null) {
  const bd = backdrop();
  const tl = titleEl();
  const body = bodyEl();
  if (!bd || !tl || !body) return;

  tl.textContent = title;
  body.innerHTML = htmlContent;
  bd.classList.remove('hidden');
  closeCallback = onClose;

  if (typeof onMount === 'function') {
    onMount(body);
  }
}

export function closeModal() {
  const bd = backdrop();
  if (!bd) return;
  bd.classList.add('hidden');
  if (typeof closeCallback === 'function') {
    const fn = closeCallback;
    closeCallback = null;
    fn();
  }
}

export function initModalChrome() {
  const closeBtn = document.getElementById('modal-close');
  const bd = backdrop();
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (bd) {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) closeModal();
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && bd && !bd.classList.contains('hidden')) {
      closeModal();
    }
  });
}

export function showToast(message, durationMs = 2600) {
  const box = document.getElementById('toast-container');
  if (!box || !message) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, durationMs);
}
