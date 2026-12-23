// 本体 src/components/ui/sheet.tsx に当たる。スマホは下から、768px 以上は右から。題名必須。
import {esc, ic, $} from '../dom.js';

let open = null;
export function openSheet({title, body, footer = '', onClose, labelledBy = 'sheet-title', wide = false}) {
  closeSheet(true);
  const root = document.getElementById('sheet-root');
  const back = document.activeElement;
  root.innerHTML = `<div class="sheet-overlay" data-close></div>
    <section class="sheet ${wide ? 'is-wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="${labelledBy}">
      <header class="sheet-head"><h2 id="sheet-title">${esc(title)}</h2><button class="btn ghost icon" data-close aria-label="閉じる">${ic('close')}</button></header>
      <div class="sheet-body"></div>
      ${footer ? `<footer class="sheet-foot">${footer}</footer>` : ''}
    </section>`;
  const bodyEl = $('.sheet-body', root);
  if (typeof body === 'string') bodyEl.innerHTML = body; else bodyEl.append(body);
  root.hidden = false; document.body.classList.add('has-sheet');
  const onKey = e => { if (e.key === 'Escape') closeSheet(); if (e.key === 'Tab') trap(e, root); };
  root.onclick = e => { if (e.target.closest('[data-close]')) closeSheet(); };
  document.addEventListener('keydown', onKey);
  open = {root, onClose, back, onKey};
  $('.sheet', root).tabIndex = -1; $('.sheet', root).focus();
  return {root, body: bodyEl, close: closeSheet};
}
function trap(e, root) {
  const f = [...root.querySelectorAll('button,a[href],input,[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent);
  if (!f.length) return; const first = f[0], last = f.at(-1);
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}
export function closeSheet(silent = false) {
  if (!open) return; const o = open; open = null;
  document.removeEventListener('keydown', o.onKey);
  o.root.hidden = true; o.root.innerHTML = ''; document.body.classList.remove('has-sheet');
  if (!silent) { o.onClose?.(); o.back?.focus?.({preventScroll: true}); }
}
export const sheetOpen = () => !!open;
