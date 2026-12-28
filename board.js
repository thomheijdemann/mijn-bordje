/* Talks to the board over the USB cable (Web Serial: Chrome or Edge on a computer).
 * One command per line; the answer ends with "DC> ok" or "DC> err ...". Log lines of the board come in between. */
'use strict';

const CRC = new Uint32Array(256).map((_, i) => {
  for (let k = 0; k < 8; k++) i = i & 1 ? (i >>> 1) ^ 0xEDB88320 : i >>> 1;
  return i;
});

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return ((c ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
}

class Board {
  constructor(port, onGone) {
    this.port = port;
    this.onGone = onGone;
    this.lines = [];
    this.wake = null;
    this.busy = Promise.resolve();
    this.open = false;
  }

  static supported() { return 'serial' in navigator; }

  static async ask(onGone) {
    const port = await navigator.serial.requestPort({ filters: [{ usbVendorId: 0x303A }] });
    const board = new Board(port, onGone);
    await board.start();
    return board;
  }

  async start() {
    await this.port.open({ baudRate: 115200, bufferSize: 65536 });
    this.open = true;
    /* RTS on with DTR off would restart the board */
    await this.port.setSignals({ dataTerminalReady: true, requestToSend: false });
    this.writer = this.port.writable.getWriter();
    this.reading = this.read();
  }

  async read() {
    const text = new TextDecoder();
    let rest = '';
    try {
      this.reader = this.port.readable.getReader();
      for (;;) {
        const { value, done } = await this.reader.read();
        if (done) break;
        const parts = (rest + text.decode(value, { stream: true })).split('\n');
        rest = parts.pop();
        for (const p of parts) this.lines.push(p.replace(/\r$/, ''));
        if (this.wake) this.wake();
      }
    } catch (e) { /* the cable is out */ }
    try { this.reader.releaseLock(); } catch (e) { /* gone already */ }
    if (this.open) {
      this.open = false;
      this.close();
      this.onGone();
    }
    if (this.wake) this.wake();
  }

  async close() {
    this.open = false;
    try { await this.reader.cancel(); } catch (e) { /* gone already */ }
    try { this.writer.releaseLock(); } catch (e) { /* gone already */ }
    try { await this.port.close(); } catch (e) { /* gone already */ }
  }

  /* One after the other: the board does one command at a time. */
  run(line, ms = 5000) {
    const job = this.busy.then(() => this.one(line, ms));
    this.busy = job.catch(() => {});
    return job;
  }

  async one(line, ms) {
    if (!this.open) throw new Error('gone');
    this.lines = [];
    await this.writer.write(new TextEncoder().encode(line + '\n'));
    const until = Date.now() + ms;
    const out = [];
    for (;;) {
      while (this.lines.length) {
        const l = this.lines.shift();
        const at = l.indexOf('DC> ');
        if (at >= 0) {
          if (l.slice(at).startsWith('DC> ok')) return out;
          throw new Error(l.slice(at + 4));
        }
        out.push(l);
      }
      if (!this.open) throw new Error('gone');
      const left = until - Date.now();
      if (left <= 0) throw new Error('timeout');
      await new Promise(done => {
        const t = setTimeout(done, left);
        this.wake = () => { clearTimeout(t); done(); };
      });
      this.wake = null;
    }
  }

  async put(path, bytes, onPart) {
    const CHUNK = 384;
    for (let at = 0; at < bytes.length; at += CHUNK) {
      const line = `wr ${path} ${at} ${btoa(String.fromCharCode(...bytes.subarray(at, at + CHUNK)))}`;
      for (let go = 0; ; go++) {          /* an answer gets lost now and then; the same piece again does no harm */
        try {
          await this.run(line, 3000);
          break;
        } catch (e) {
          if (go === 3 || e.message === 'gone') throw e;
        }
      }
      onPart(Math.min(1, (at + CHUNK) / bytes.length));
    }
    const said = (await this.run('crc ' + path, 10000)).find(l => l.startsWith('CRC '));
    if (said !== `CRC ${bytes.length} ${crc32(bytes)}`) throw new Error('damaged');
  }

  /* What is on the screen now, as a canvas. */
  async snap() {
    const out = await this.run('snap', 30000);
    const canvas = document.createElement('canvas');
    let part = null;
    for (const l of out) {
      if (l.startsWith('SNAP ')) {
        const [, name, w, h, bpp, size] = l.split(' ');
        part = { name, w: +w, h: +h, bpp: +bpp, rle: new Uint8Array(+size) };
      } else if (l.startsWith('SNAPEND ') && part) {
        if (crc32(part.rle) !== l.split(' ')[2]) throw new Error('damaged');
        this.paint(canvas, part, part.rle);
        part = null;
      } else if (part && l[0] === '~') {            /* ~PLACE:BASE64 */
        const colon = l.indexOf(':');
        part.rle.set(Uint8Array.from(atob(l.slice(colon + 1)), c => c.charCodeAt(0)), +l.slice(1, colon));
      }
    }
    if (!canvas.width) throw new Error('damaged');
    return canvas;
  }

  /* Runs: a count of 16 bits, then one pixel: RGB565 (the screen) or B, G, R, A (what lies on top of it). */
  paint(canvas, { name, w, h, bpp }, rle) {
    const image = new ImageData(w, h);
    const px = image.data;
    for (let i = 0, o = 0; i + 1 < rle.length && o < px.length; i += 2 + bpp) {
      let c;
      if (bpp === 2) {
        const v = rle[i + 2] | rle[i + 3] << 8;
        c = [(v >> 11) * 255 / 31, (v >> 5 & 63) * 255 / 63, (v & 31) * 255 / 31, 255];
      } else {
        c = [rle[i + 4], rle[i + 3], rle[i + 2], rle[i + 5]];
      }
      for (let n = rle[i] | rle[i + 1] << 8; n > 0 && o < px.length; n--, o += 4) px.set(c, o);
    }
    if (name === 'screen') {
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').putImageData(image, 0, 0);
    } else {
      const top = document.createElement('canvas');
      top.width = w;
      top.height = h;
      top.getContext('2d').putImageData(image, 0, 0);
      canvas.getContext('2d').drawImage(top, 0, 0);
    }
  }
}
