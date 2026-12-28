'use strict';
/*
 * The mini board: the real launcher and the real small apps, built for the browser (sim/, bordje.wasm). This file is what
 * is around it: the screen, the finger, the clock, the files and what it remembers. There is no sound.
 */
const Bordje = (() => {
  const SIZE = 480, KEEP = 'mini-bordje:';
  const TEXT = new TextEncoder(), READ = new TextDecoder();
  const files = new Map(Object.entries(BordjeFiles).map(([k, v]) => [k, TEXT.encode(v)]));
  const memory = new Map();             /* what it remembers, if the browser does not let us keep it */
  let module, run, mem, canvas, image, going = false, keys = 0, tilt = [0, 0], crashed = 0, onCrash = () => {};

  const colours = new Uint32Array(65536);
  for (let v = 0; v < 65536; v++) {
    const r = v >> 11, g = v >> 5 & 63, b = v & 31;
    colours[v] = 0xff000000 | (b << 3 | b >> 2) << 16 | (g << 2 | g >> 4) << 8 | (r << 3 | r >> 2);
  }

  const bytes = (at, n) => new Uint8Array(mem.buffer, at, n);
  const str = at => { const m = new Uint8Array(mem.buffer); let e = at; while (m[e]) e++; return READ.decode(m.subarray(at, e)); };
  const put = (at, cap, text) => { const b = TEXT.encode(text).subarray(0, cap - 1); bytes(at, b.length + 1).set(b); bytes(at + b.length, 1)[0] = 0; return b.length; };

  const saved = {
    get(k) { try { return localStorage.getItem(KEEP + k) ?? memory.get(k); } catch (e) { return memory.get(k); } },
    set(k, v) { memory.set(k, v); try { localStorage.setItem(KEEP + k, v); } catch (e) { /* only until the page closes */ } },
    drop(k) { memory.delete(k); try { localStorage.removeItem(KEEP + k); } catch (e) { /* idem */ } },
    names() {
      const all = new Set(memory.keys());
      try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i).startsWith(KEEP)) all.add(localStorage.key(i).slice(KEEP.length)); } catch (e) { /* idem */ }
      return [...all];
    },
  };

  const MATHS = { 0: Math.sin, 1: Math.cos, 2: Math.tan, 3: Math.asin, 4: Math.acos, 5: Math.atan, 6: Math.exp, 7: Math.log, 8: Math.log10, 9: Math.log2, 10: Math.cbrt,
    11: Math.tanh, 12: Math.sinh, 13: Math.cosh, 20: Math.pow, 21: Math.atan2, 22: (x, y) => x % y, 23: Math.hypot };

  const exponent = s => s.replace(/e([+-])(\d)$/, 'e$10$2');
  function format(v, prec, kind) {
    if (kind === 'f') return v < 1e21 ? v.toFixed(Math.min(prec, 60)) : String(BigInt(v)) + (prec ? '.' + '0'.repeat(prec) : '');
    if (kind === 'e') return exponent(v.toExponential(Math.min(prec, 60)));
    prec = prec || 1;
    const e = v ? +v.toExponential(prec - 1).split('e')[1] : 0;
    if (e < -4 || e >= prec) return exponent(v.toExponential(prec - 1).replace(/\.?0+e/, 'e'));
    const s = v.toFixed(Math.min(60, prec - 1 - e));
    return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
  }

  const calls = {
    js_math: (n, x, y) => MATHS[n](x, y),
    js_format: (at, cap, v, prec, kind) => put(at, cap, format(v, prec, String.fromCharCode(kind))),
    js_number: (at, n) => parseFloat(READ.decode(bytes(at, n))) || 0,
    js_ms: () => performance.now(),
    js_clock: () => Date.now() / 1000,
    js_random: Math.random,
    js_local(t, at) {
      const d = new Date(t * 1000), y = d.getFullYear(), day = Math.round((Date.UTC(y, d.getMonth(), d.getDate()) - Date.UTC(y, 0, 1)) / 864e5);
      const summer = d.getTimezoneOffset() < Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset());
      new Int32Array(mem.buffer, at, 9).set([d.getSeconds(), d.getMinutes(), d.getHours(), d.getDate(), d.getMonth(), y - 1900, d.getDay(), day, summer ? 1 : 0]);
    },
    js_make(at) { const [s, m, h, d, mon, y] = new Int32Array(mem.buffer, at, 9); return Math.floor(new Date(y + 1900, mon, d, h, m, s).getTime() / 1000); },
    js_print: () => {},
    js_abort() { throw new Error('the mini board stopped'); },
    js_file_size: p => files.get(str(p))?.length ?? -1,
    js_file_read(p, at, to, n) { const part = files.get(str(p))?.subarray(at, at + n); if (!part) return 0; bytes(to, part.length).set(part); return part.length; },
    js_file_write(p, at, from, n) {
      const name = str(p), was = at ? files.get(name) || new Uint8Array(0) : new Uint8Array(0), now = new Uint8Array(Math.max(was.length, at + n));
      now.set(was);
      now.set(bytes(from, n), at);
      files.set(name, now);
    },
    js_file_remove: p => (files.delete(str(p)) ? 0 : -1),
    js_file_entry(dir, i, to, cap) {
      const d = str(dir) + '/', names = [...new Set([...files.keys()].filter(k => k.startsWith(d)).map(k => k.slice(d.length).split('/')[0]))];
      if (i >= names.length) return 0;
      put(to, cap, names[i]);
      return 1;
    },
    js_keep_get(space, key, to, cap) {
      const v = saved.get(str(space) + '/' + str(key));
      if (v == null) return -1;
      const b = Uint8Array.from(atob(v), c => c.charCodeAt(0));
      if (to && b.length <= cap) bytes(to, b.length).set(b);
      return b.length;
    },
    js_keep_set(space, key, from, n) {
      const k = str(space) + '/' + str(key);
      if (n < 0) saved.drop(k); else saved.set(k, btoa(String.fromCharCode(...bytes(from, n))));
    },
    js_keep_wipe(space) { const s = str(space); for (const k of saved.names()) if (!s || k.startsWith(s + '/')) saved.drop(k); },
    async js_http(id, at) {
      const url = str(at), me = run;
      let status = -1, body = '';
      try {
        if (/^https:\/\/[a-z-]+\.open-meteo\.com\//.test(url)) {      /* the weather; nothing else leaves this page */
          const answer = await fetch(url, { referrerPolicy: 'no-referrer', credentials: 'omit' });
          status = answer.status;
          body = await answer.text();
        }
      } catch (e) { status = -1; }
      await new Promise(done => setTimeout(done, 50));                  /* never during the call that asked */
      if (me !== run) return;
      const b = TEXT.encode(body), to = me.sim_alloc(b.length + 1);
      bytes(to, b.length).set(b);
      bytes(to + b.length, 1)[0] = 0;
      safe(() => me.sim_http(id, status, to, b.length));
      if (me === run) me.sim_free(to);
    },
    js_tilt(at) { asked = performance.now(); const [x, y] = tilt; new Float32Array(mem.buffer, at, 6).set([-x * .6, -y * .6, Math.sqrt(Math.max(0, 1 - (x * x + y * y) * .36)), 0, 0, 0]); },
    js_buttons: () => keys,
    js_restart() { files.delete('/data/wall.565'); setTimeout(() => boot().catch(onCrash), 300); },
    js_app(at) {
      const a = apps[str(at)];
      if (!a) return 0;
      bytes(a.data[0], a.data[1] - a.data[0]).set(fresh.subarray(a.data[0], a.data[1]));
      bytes(a.bss[0], a.bss[1] - a.bss[0]).fill(0);
      return a.main;
    },
  };
  let apps, fresh, asked = -1e9;

  async function boot() {
    const env = {};
    for (const i of WebAssembly.Module.imports(module)) env[i.name] = calls[i.name];
    const { exports } = await WebAssembly.instantiate(module, { env });
    run = exports;
    mem = exports.memory;
    fresh = new Uint8Array(mem.buffer).slice();
    apps = JSON.parse(READ.decode(WebAssembly.Module.customSections(module, 'sim')[0])).apps;
    keys = 0;
    run.sim_start();
    if (files.has('/data/wall.565')) run.sim_wall();
  }

  /* An app that goes wrong must not take the page with it: start again. */
  function safe(what) {
    try {
      return what();
    } catch (e) {
      console.warn(e);
      run = null;
      if (++crashed > 3) { going = false; onCrash(e); return 0; }
      boot().then(() => { if (going) next(); }, onCrash);
      return 0;
    }
  }

  function paint() {
    const from = new Uint16Array(mem.buffer, run.sim_pixels(), SIZE * SIZE), to = new Uint32Array(image.data.buffer);
    for (let i = 0; i < from.length; i++) to[i] = colours[from[i]];
    canvas.getContext('2d').putImageData(image, 0, 0);
  }

  let waiting = 0;                /* one loop, however often it is switched on and off */
  function next() {
    cancelAnimationFrame(waiting);
    waiting = requestAnimationFrame(frame);
  }

  function frame() {
    if (!going || !run) return;
    const changed = safe(() => run.sim_frame());
    if (!run) return;
    if (changed) paint();
    const light = run.sim_light();
    canvas.style.filter = light >= 100 ? '' : light ? `brightness(${0.35 + light / 154})` : 'brightness(0)';
    next();
  }

  /* A big app that cannot run here has a picture of 480 x 480. */
  async function picture(id, file) {
    const answer = await fetch(file);
    if (!answer.ok) return;
    const c = new OffscreenCanvas(SIZE, SIZE), g = c.getContext('2d');
    g.drawImage(await createImageBitmap(await answer.blob()), 0, 0, SIZE, SIZE);
    const from = g.getImageData(0, 0, SIZE, SIZE).data, to = new Uint16Array(SIZE * SIZE);
    for (let i = 0; i < to.length; i++) to[i] = from[i * 4] >> 3 << 11 | from[i * 4 + 1] >> 2 << 5 | from[i * 4 + 2] >> 3;
    files.set(`/data/apps/${id}/shot.565`, new Uint8Array(to.buffer));
  }

  let pressed = false;
  function finger(e, down) {
    if (!run) return;
    const r = canvas.getBoundingClientRect(), k = SIZE / r.width;
    safe(() => run.sim_touch(Math.round((e.clientX - r.left) * k), Math.round((e.clientY - r.top) * k), down));
  }

  return {
    /* Loads it the first time; false if this browser cannot. */
    async start(on, failed) {
      canvas = on;
      onCrash = failed;
      image = canvas.getContext('2d').createImageData(SIZE, SIZE);
      const answer = await fetch('bordje.wasm?v=16ee490d');
      if (!answer.ok) throw new Error('no wasm');
      module = await WebAssembly.compile(await answer.arrayBuffer());
      canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); pressed = true; finger(e, 1); };
      canvas.onpointermove = e => { if (pressed) finger(e, 1); };
      canvas.onpointerup = canvas.onpointercancel = e => { if (pressed) finger(e, 0); pressed = false; };
      await boot();
      picture('blobrush', 'blobrush.jpg?v=f3519d6d').catch(e => console.warn(e));
    },
    show(on) {
      if (on === going) return;
      going = on;
      if (on && run) next();
    },
    key(bit, down) {
      if (down) keys |= bit; else keys &= ~bit;
      if (run && down) safe(() => run.sim_key(bit));
    },
    tilt(x, y) { tilt = [x, y]; },
    tilts: () => performance.now() - asked < 800,
    photo(b) { files.set('/data/wall.565', b); if (run) safe(() => run.sim_wall()); },
    wall(n) { if (run) safe(() => run.sim_wallpaper(n)); },
    file(name, b) { files.set(name, b); },
    inside: () => run,
  };
})();
