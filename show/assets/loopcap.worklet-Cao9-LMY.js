// Захват микрофона для лупера: куски по 2048 отсчётов уходят в главный поток вместе со временем первого отсчёта
// (часы контекста). Не в главном потоке, как ScriptProcessor, — тяжёлый экран не роняет и не рвёт запись.
class LoopCap extends AudioWorkletProcessor {
  constructor(opts) {
    super();
    const o = (opts && opts.processorOptions) || {};
    this.size = o.size || 2048; this.buf = new Float32Array(this.size); this.p = 0; this.t = 0;
    this.port.onmessage = (e) => { if (e.data === 'stop') this.end = true; };
  }
  process(inputs) {
    if (this.end) return false;
    const inp = inputs[0] && inputs[0][0];
    const n = inp ? inp.length : 128;
    let i = 0;
    while (i < n) {
      if (this.p === 0) this.t = currentTime + i / sampleRate;
      const m = Math.min(n - i, this.size - this.p);
      if (inp) this.buf.set(inp.subarray(i, i + m), this.p); else this.buf.fill(0, this.p, this.p + m);
      this.p += m; i += m;
      if (this.p === this.size) { this.port.postMessage({ t: this.t, d: this.buf }, [this.buf.buffer]); this.buf = new Float32Array(this.size); this.p = 0; }
    }
    return true;
  }
}
registerProcessor('melete-loopcap', LoopCap);
