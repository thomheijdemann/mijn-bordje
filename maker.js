/* The part of the page where you make your own app: write or paste it, try it here, put it on the board. */
'use strict';
{
  const { $, toast, oops } = Page;
  const ICONS = { play: '▶ Spelen', bell: '🔔 Bel', edit: '✏ Potlood', home: '🏠 Huis', image: '🖼 Plaatje', eye: '👁 Oog', tint: '💧 Druppel', audio: '🎵 Muziek', charge: '⚡ Bliksem',
    gps: '➤ Pijl', list: '☰ Lijst', settings: '⚙ Tandwiel', envelope: '✉ Brief', shuffle: '🔀 Door elkaar', refresh: '🔄 Rondje', upload: '⬆ Omhoog', warning: '⚠ Pas op', video: '🎬 Film' };
  /* How wide the letters are on the board (font size 48, in 1/16 pixel), from space to ~ */
  const WIDE = [207, 206, 300, 540, 477, 647, 527, 161, 259, 260, 307, 447, 174, 294, 174, 270, 512, 284, 441, 439, 514, 441, 474, 459, 495, 474, 174, 174, 447, 447, 447, 440,
    794, 562, 581, 555, 634, 515, 488, 593, 624, 238, 394, 552, 456, 733, 624, 645, 554, 645, 558, 477, 451, 607, 547, 865, 517, 497, 505, 256, 270, 256, 448, 384,
    461, 459, 524, 439, 524, 470, 271, 530, 523, 214, 218, 473, 214, 812, 523, 488, 524, 524, 315, 385, 318, 520, 429, 690, 424, 429, 400, 270, 230, 270, 447];
  const KEEP = 'mijn-bordje-apps';
  const ctx = $('play').getContext('2d');
  let vm = null, file = null, mistake = '', started = 0, open = false, connected = false, busy = false, typing, saved = {}, inC = false, was = '';
  let mine = {};
  try { mine = JSON.parse(localStorage.getItem(KEEP)) || {}; } catch (e) { /* begin with nothing */ }

  /* ---- the preview ---- */

  const width = (t, size) => Math.max(...t.split('\n').map(l => [...l].reduce((w, c) => w + (WIDE[c.charCodeAt(0) - 32] || 340), 0) * size / 768));
  const host = {
    now: () => Math.floor(performance.now() - started),
    clock: () => { const d = new Date(); return [d.getHours(), d.getMinutes(), d.getSeconds(), d.getDate(), d.getMonth() + 1, d.getFullYear(), d.getDay() || 7]; },
    tilt: () => [+$('tiltx').value, +$('tilty').value],
    width: (t, size) => Math.round(width(t, size)),
    save: (k, v) => { saved[k] = v; },
    load: k => (Object.hasOwn(saved, k) ? saved[k] : ''),
    log: t => console.log('app:', t),
  };

  function paint(list) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 480, 480);
    ctx.fillStyle = '#fff';
    ctx.font = '600 20px Montserrat, "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText($('time').textContent, 36, 29);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 44, 480, 436);
    ctx.clip();
    ctx.translate(0, 44);
    ctx.lineCap = 'round';
    for (const [kind, a, b, c, d, colour, e, text] of list) {
      ctx.fillStyle = ctx.strokeStyle = '#' + colour.toString(16).padStart(6, '0');
      ctx.beginPath();
      if (kind === 'rect') {
        if (c <= 0 || d <= 0) continue;
        ctx.roundRect(a, b, c, d, Math.max(0, Math.min(e, c / 2, d / 2)));
        ctx.fill();
      } else if (kind === 'line') {
        ctx.lineWidth = Math.max(1, e);
        ctx.moveTo(a, b);
        ctx.lineTo(c, d);
        ctx.stroke();
      } else if (kind === 'text') {
        ctx.font = `500 ${c}px Montserrat, "Segoe UI", system-ui, sans-serif`;
        text.split('\n').forEach((l, i) => {
          const w = width(l, c), is = ctx.measureText(l).width;
          if (!is) return;
          ctx.save();
          ctx.translate(a - (d === 1 ? w / 2 : d === 2 ? w : 0), b + c * 0.9 + i * c * 1.1);
          ctx.scale(w / is, 1);
          ctx.fillText(l, 0, 0);
          ctx.restore();
        });
      } else if (c > 0) {
        const thick = kind === 'ring' ? Math.min(c, Math.max(1, e)) : 0;
        ctx.arc(a, b, c - thick / 2, 0, 7);
        if (thick) { ctx.lineWidth = thick; ctx.stroke(); } else ctx.fill();
      }
    }
    ctx.restore();
  }

  function wrong(e) {
    if (!(e instanceof Lang.Mistake)) { console.error(e); e = new Error('Deze code kan ik niet lezen.'); }
    mistake = e.message;
    vm = null;
    $('mistake').hidden = false;
    $('mistaketext').textContent = e.message;
    $('fine').hidden = true;
  }

  function begin() {
    mistake = '';
    $('mistake').hidden = true;
    $('fine').hidden = false;
    started = performance.now();
    $('tilt').hidden = !open || !/\btilt[XY]\b/.test($('code').value);
    vm = file = null;
    try {
      file = Lang.compile($('code').value, inC ? LangC.parse : undefined);
      vm = new Lang.Vm(file, host, Math.floor(Math.random() * 0xffffffff));
      vm.event('setup');
      if (vm.has('draw')) vm.cmds.length = 0;
      paint(vm.cmds);
    } catch (e) {
      wrong(e);
    }
    update();
  }

  setInterval(() => {
    if (!vm || !open || document.hidden || !vm.has('draw')) return;
    try {
      vm.cmds.length = 0;
      vm.event('draw');
      paint(vm.cmds);
    } catch (e) {
      wrong(e);
      update();
    }
  }, 40);

  let finger = null;
  const touch = (name, e) => {
    const k = 480 / $('play').clientWidth, at = [Math.round(e.offsetX * k), Math.round(e.offsetY * k) - 44];
    if (!vm || (finger && name === 'move' && at[0] === finger[0] && at[1] === finger[1])) return;
    finger = at;
    try { vm.event(name, ...at); } catch (err) { wrong(err); update(); }
  };
  $('play').onpointerdown = e => { $('play').setPointerCapture(e.pointerId); finger = [-1, -1]; touch('touch', e); };
  $('play').onpointermove = e => { if (finger) touch('move', e); };
  $('play').onpointerup = $('play').onpointercancel = e => { if (finger) touch('release', e); finger = null; };

  /* ---- the code ---- */

  /* What an AI answers often has text around the code. */
  function clean(text) {
    const block = /```[^\n]*\n([\s\S]*?)```/.exec(text);
    return (block ? block[1] : text).replace(/\r/g, '').trim() + '\n';
  }

  function keep() {
    const name = $('appname').value.trim();
    if (!name) return;
    mine[name] = { code: $('code').value, colour: $('appcolour').value, icon: $('appicon').value, game: $('appgame').checked, lang: inC ? 'c' : 'js' };
    try {
      localStorage.setItem(KEEP, JSON.stringify(mine));
      localStorage.setItem(KEEP + '-last', name);
    } catch (e) { /* works without too */ }
  }

  /* ---- JavaScript or C ---- */

  const examples = () => (inC ? EXAMPLES_C : EXAMPLES), rules = () => (inC ? AI_RULES_C : AI_RULES);

  function language(c) {
    inC = c;
    $('lang-js').setAttribute('aria-pressed', !c);
    $('lang-c').setAttribute('aria-pressed', c);
  }

  /* The other language: your own code stays with your apps, and you get an example to look at. */
  function pick(c) {
    if (c === inC) return;
    keep();
    const name = $('appname').value.replace(/ \d+$/, '');
    language(c);
    example(examples().find(e => e[0] === name) || examples()[examples().length - 1]);
    choices();
    toast(c ? 'Dit is C. Je andere app staat nog bij Jouw apps.' : 'Dit is JavaScript. Je andere app staat nog bij Jouw apps.');
  }

  function choices() {
    const group = (label, names, kind) => {
      const g = document.createElement('optgroup');
      g.label = label;
      g.append(...names.map(n => new Option(n, kind + n)));
      return g;
    };
    const first = new Option('Open een app of voorbeeld', '');
    $('start').replaceChildren(first, ...(Object.keys(mine).length ? [group('Jouw apps', Object.keys(mine), 'm')] : []), group('Voorbeelden', examples().map(e => e[0]), 'v'));
  }

  function fill(name, { code, colour, icon, game, lang }) {
    language(lang === 'c');
    $('appname').value = name;
    $('appcolour').value = colour;
    $('appicon').value = Object.hasOwn(ICONS, icon) ? icon : 'play';
    $('appgame').checked = !!game;
    $('code').value = was = code;
    saved = {};
    begin();
  }

  /* A name that is not one of yours yet: opening an example must not write over your own app. */
  function free(name) {
    for (let i = 1; ; i++) {
      const n = i === 1 ? name : `${name} ${i}`;
      if (!Object.hasOwn(mine, n)) return n;
    }
  }

  const example = ([name, colour, icon, code]) => fill(free(name), { code, colour, icon, lang: inC ? 'c' : 'js', game: ['play', 'upload'].includes(icon) });

  async function copy(text, done) {
    try {
      await navigator.clipboard.writeText(text);
      toast(done);
    } catch (e) {
      toast('Kopiëren mag niet van je browser. Geef de website toestemming en probeer het nog een keer.');
    }
  }

  $('start').onchange = () => {
    const v = $('start').value, name = v.slice(1);
    if (v[0] === 'm') fill(name, mine[name]);
    if (v[0] === 'v') example(examples().find(e => e[0] === name));
    choices();
    $('start').value = '';
  };
  $('ask').onclick = () => {
    const wish = $('wish').value.trim();
    if (!wish) { toast('Schrijf eerst wat voor app je wilt.'); $('wish').focus(); return; }
    copy(aiPrompt(wish, rules()), 'Gekopieerd! Plak het nu in een AI-chat.');
  };
  $('fix').onclick = () => copy(aiFix($('code').value, mistake, rules()), 'Gekopieerd! Plak het in dezelfde AI-chat.');
  $('paste').onclick = async () => {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch (e) { toast('Klik in het zwarte vak en druk op Ctrl en V.'); $('code').focus(); return; }
    if (!text.trim()) { toast('Er is nog niets gekopieerd.'); return; }
    if ([AI_RULES, AI_RULES_C].some(r => text.startsWith(r.slice(0, 60)))) { toast('Dit is de opdracht. Plak die in een AI-chat en kopieer het antwoord.'); return; }
    if (Object.hasOwn(mine, $('appname').value.trim()) || examples().some(e => $('appname').value.startsWith(e[0]))) $('appname').value = free('Mijn app');
    $('code').value = was = clean(text);
    language(LangC.looksLikeC(was) ?? inC);
    begin();
    keep();
    choices();
  };
  $('code').oninput = () => {
    clearTimeout(typing);
    typing = setTimeout(() => {
      if ($('code').value.includes('```')) $('code').value = clean($('code').value);
      const now = $('code').value;
      if (Math.abs(now.length - was.length) > 40) language(LangC.looksLikeC(now) ?? inC);       /* pasted, not typed */
      was = now;
      begin();
      keep();
      choices();
    }, 500);
  };
  $('again').onclick = begin;
  $('lang-js').onclick = () => pick(false);
  $('lang-c').onclick = () => pick(true);
  for (const id of ['appname', 'appcolour', 'appicon', 'appgame']) $(id).onchange = () => { keep(); choices(); update(); };

  /* ---- to the board ---- */

  /* The board keeps what an app saves under the first 13 letters of this, so the part that differs is in front. */
  function idOf(name) {
    let h = 7;
    for (const c of name.toLowerCase()) h = (h * 31 + c.codePointAt(0)) % 1679616;
    return 'e' + h.toString(36).padStart(4, '0') + '-' + (Lang.plain(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'app').slice(0, 20);
  }
  const isMine = id => /^e[0-9a-z]{4}-/.test(id);

  async function install() {
    const board = Page.board(), name = Lang.plain($('appname').value).trim();
    if (!name) { toast('Geef je app eerst een naam.'); $('appname').focus(); return; }
    begin();
    if (mistake) { toast('Er zit nog een fout in je app.'); return; }
    const id = idOf(name), dir = '/data/apps/' + id, text = new TextEncoder();
    const manifest = { id, name, version: '1.0.0', type: 'light', api: 5, entry: 'app.elf', icon: { symbol: $('appicon').value, color: $('appcolour').value }, description: 'Made on the website' };
    if ($('appgame').checked) manifest.category = 'game';
    Page.busy(true);
    $('appbar').hidden = false;
    try {
      await Page.home();          /* a game that moves makes the board miss pieces */
      const answer = await fetch('speler.elf?v=bff1b4a9');
      if (!answer.ok) throw new Error('no player');
      const parts = [['app.elf', new Uint8Array(await answer.arrayBuffer())], ['app.bob', file], ['manifest.json', text.encode(JSON.stringify(manifest))]];
      const all = parts.reduce((n, p) => n + p[1].length, 0);
      let done = 0;
      for (const [to, bytes] of parts) {
        await board.put(`${dir}/${to}`, bytes, part => {
          const p = Math.round((done + part * bytes.length) / all * 100);
          $('appbar').firstElementChild.style.width = p + '%';
          $('appbar').setAttribute('aria-valuenow', p);
        });
        done += bytes.length;
      }
      await board.run('rescan', 10000);
      await board.run('open ' + id);
      await Page.apps();
      toast(`Gelukt! ${name} staat op je bordje.`);
    } catch (e) {
      if (e.message === 'no player') toast('Het bestand speler.elf ontbreekt op de website.'); else oops(e);
    }
    $('appbar').hidden = true;
    Page.busy(false);
  }

  async function remove(app) {
    if (!confirm(`${app.name} van je bordje halen? De code blijft op deze website staan.`)) return;
    const board = Page.board();
    Page.busy(true);
    try {
      await Page.home();
      for (const f of ['manifest.json', 'app.bob', 'app.elf', '']) await board.run(`rm /data/apps/${app.id}${f && '/' + f}`).catch(e => { if (!/cannot remove/.test(e.message)) throw e; });
      await board.run('rescan', 10000);
      await Page.apps();
      toast(app.name + ' is weg.');
    } catch (e) {
      oops(e);
    }
    Page.busy(false);
  }

  const listOwn = list => {
    const own = list.filter(a => isMine(a.id));
    if (!own.length) {
      const p = document.createElement('p');
      p.className = 'small';
      p.textContent = 'Je hebt er nog geen. Maak je eerste!';
      $('own').replaceChildren(p);
      return;
    }
    $('own').replaceChildren(...own.map(a => {
      const row = document.createElement('div'), dot = document.createElement('i'), name = document.createElement('b'), go = document.createElement('button'), off = document.createElement('button');
      dot.style.background = a.colour;
      name.textContent = a.name;
      go.textContent = 'Open';
      go.onclick = () => Page.home().then(() => Page.board().run('open ' + a.id)).catch(oops);
      off.textContent = 'Haal weg';
      off.onclick = () => remove(a);
      row.append(dot, name, go, off);
      return row;
    }));
  };

  function update() {
    $('install').disabled = !connected || busy || !!mistake;
    for (const b of $('own').querySelectorAll('button')) b.disabled = !connected || busy;
  }
  Page.update = (on, sending) => { connected = on; busy = sending; update(); };
  Page.listed = listOwn;
  Page.shown = on => { open = on; begin(); };

  $('install').onclick = install;
  $('appicon').replaceChildren(...Object.entries(ICONS).map(([v, n]) => new Option(n, v)));
  choices();
  let last = null;
  try { last = localStorage.getItem(KEEP + '-last'); } catch (e) { /* no matter */ }
  if (last && Object.hasOwn(mine, last)) fill(last, mine[last]); else example(EXAMPLES[0]);
}
