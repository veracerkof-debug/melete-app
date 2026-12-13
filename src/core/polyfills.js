// Запасные методы для старых Android WebView (слово автора 13.12.2026: ядро работает и на слабых устройствах).
// Граница: Chromium 88 для полного вида, 80 — для JS (docs/tech/platforms.md, «Слабые устройства и старые WebView»; ниже 80 нет модульных воркеров).
// Подключается первой строкой точек входа; каждое определяется, только если его нет, — на свежем WebView ничего не меняется.
// Что здесь есть, а чего нет, сверяет tests/compat-floor.test.js: новое «молодое» API без запасного пути — красный тест.
const def = (obj, name, fn) => { try { if (obj && typeof obj[name] !== 'function') Object.defineProperty(obj, name, { value: fn, writable: true, configurable: true }); } catch { /* запасной метод необязателен */ } };

// Array/String/TypedArray.at (Chromium 92) — .at(-1) в ядре: окна, шторки, списки
const at = function (n) { n = Math.trunc(n) || 0; if (n < 0) n += this.length; return n < 0 || n >= this.length ? undefined : this[n]; };
def(Array.prototype, 'at', at); def(String.prototype, 'at', at);
['Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array', 'Int32Array', 'Uint32Array', 'Float32Array', 'Float64Array'].forEach((k) => { if (typeof globalThis[k] === 'function') def(globalThis[k].prototype, 'at', at); });
// findLast / findLastIndex (Chromium 97)
def(Array.prototype, 'findLast', function (fn, th) { for (let i = this.length - 1; i >= 0; i--) if (fn.call(th, this[i], i, this)) return this[i]; return undefined; });
def(Array.prototype, 'findLastIndex', function (fn, th) { for (let i = this.length - 1; i >= 0; i--) if (fn.call(th, this[i], i, this)) return i; return -1; });
// String.prototype.replaceAll (Chromium 85)
def(String.prototype, 'replaceAll', function (a, b) {
  if (a instanceof RegExp) { if (!a.global) throw new TypeError('replaceAll must be called with a global RegExp'); return this.replace(a, b); }
  const s = String(this), from = String(a); if (!from) return s.split('').reduce((o, c) => o + (typeof b === 'function' ? b('') : b) + c, '') + (typeof b === 'function' ? b('') : b);
  return s.split(from).join(typeof b === 'function' ? b(from) : String(b).replace(/\$\$/g, '$'));
});
// Object.hasOwn (Chromium 93)
def(Object, 'hasOwn', (o, k) => Object.prototype.hasOwnProperty.call(Object(o), k));
// AbortSignal.timeout (Chromium 103): сигнал, который сработает через ms
def(typeof AbortSignal !== 'undefined' ? AbortSignal : null, 'timeout', (ms) => { const c = new AbortController(); setTimeout(() => c.abort(new DOMException('TimeoutError', 'TimeoutError')), ms); return c.signal; });
// structuredClone (Chromium 98): простые данные — через JSON (Blob, функции и циклы не поддерживаются; в коде не используется, запас на будущее)
def(globalThis, 'structuredClone', (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v))));
// replaceChildren (Chromium 86): у элементов, документа и фрагментов
const rc = function (...nodes) { while (this.firstChild) this.removeChild(this.firstChild); nodes.forEach((n) => this.appendChild(typeof n === 'string' ? document.createTextNode(n) : n)); };
['Element', 'Document', 'DocumentFragment'].forEach((k) => { if (typeof globalThis[k] === 'function') def(globalThis[k].prototype, 'replaceChildren', rc); });
