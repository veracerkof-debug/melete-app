import { esc } from '../../ui/index.js';

// Выбор тональности песни для пункта сет-листа: чипы по тональностям песни (первая — основная); it — itemOf
export const keyChips = (it, attr) => it.keys.map((k) => { const on = (it.kpick || it.keys[0]) === k; return '<button type="button" class="lchip pick ck' + (on ? ' on' : '') + '" ' + attr + '="' + esc(k) + '" aria-pressed="' + on + '" style="--c:var(--tint);--t:var(--on-tint)">' + esc(k) + '</button>'; }).join('');
