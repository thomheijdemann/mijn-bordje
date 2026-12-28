'use strict';
/* What maker.js needs of this page. */
const Page = {};
{
  const $ = id => document.getElementById(id);
  const PHOTO = '/data/wall.565';
  const SIZE = 480;
  const WALLS = [
    ['Zwart', '#000'],
    ['Nacht', 'radial-gradient(circle at 77% 21%, #f4f1de 7%, transparent 8%), linear-gradient(#04050f, #0c1238, #2a1e5c)'],
    ['Zonsondergang', 'radial-gradient(circle at 50% 60%, #ffd27a 12%, transparent 13%), linear-gradient(#1a1038, #6a1f4c, #c24a32 75%, #0e0716 76%)'],
    ['Oceaan', 'linear-gradient(#02101c, #0a4a66 48%, #075070 49%, #043049 65%, #021420 82%)'],
    ['Bos', 'linear-gradient(#0b2230, #1e5548 51%, #14452c 52%, #0a2a1a 69%, #04140c 84%)'],
    ['Noorderlicht', 'linear-gradient(170deg, #02040e 25%, #2be08a 33%, #0a2238 55%, #7a4be0 60%, #01030a 88%)'],
    ['Bubbels', 'radial-gradient(circle at 23% 23%, #5e2bd0, transparent 48%), radial-gradient(circle at 83% 44%, #d0287a, transparent 46%), radial-gradient(circle at 35% 88%, #1466d8, transparent 50%), #0a0a18'],
    ['Regenboog', 'linear-gradient(135deg, #7a1f2b, #8a4a16, #7a6a14, #1e6b3a, #15608a, #3b2f8a, #6e2478)'],
  ];
  const SAMPLE = [['Berichten', '#30b85c'], ['Klok', '#ff9500'], ['Weer', '#0a84ff'], ['Games', '#8e5cf0'], ['Tekenen', '#ff375f'], ['Store', '#0a84ff'], ['Achtergrond', '#5e5ce6'], ['Instellingen', '#6e6e73']];
  let board = null, old = false, picture = null, zoom = 1, x = 0, y = 0, sending = false, toastTimer;
  let tab = 'board', mini = false, placing = false, real = false, looking = false, lookTimer;
  const view = $('photo').getContext('2d', { willReadFrequently: true });

  function toast(text) {
    $('toast').textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 6000);
  }

  function oops(e) {
    console.warn(e);
    toast(e.message === 'gone' ? 'De kabel is los. Doe hem er weer in en klik op Verbind.'
      : e.message === 'timeout' ? 'Je bordje zegt niets terug. Staat er een groot spel open? Ga dan eerst naar het hoofdscherm.'
      : 'Dat ging mis. Probeer het nog een keer.');
  }

  /* ---- the picture ---- */

  function draw() {
    view.fillStyle = '#000';
    view.fillRect(0, 0, SIZE, SIZE);
    if (!picture) return;
    const s = SIZE / Math.min(picture.width, picture.height) * zoom;
    const w = picture.width * s, h = picture.height * s;
    x = Math.min(0, Math.max(SIZE - w, x));
    y = Math.min(0, Math.max(SIZE - h, y));
    view.imageSmoothingQuality = 'high';
    view.drawImage(picture, x, y, w, h);
    view.fillStyle = `rgba(0,0,0,${$('dark').value})`;
    view.fillRect(0, 0, SIZE, SIZE);
  }

  async function load(file) {
    if (!file) return;
    try {
      picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {
      toast('Dit bestand kan ik niet openen. Kies een JPG of PNG.');
      return;
    }
    zoom = $('zoom').value = 1;
    const s = SIZE / Math.min(picture.width, picture.height);
    x = (SIZE - picture.width * s) / 2;
    y = (SIZE - picture.height * s) / 2;
    $('screen').classList.add('can-move');
    placing = true;
    show('board', false);
    update();
    draw();
  }

  /* 16 bits per pixel, low byte first. The small pattern hides the steps between colours. */
  function pixels() {
    const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const from = view.getImageData(0, 0, SIZE, SIZE).data, to = new Uint8Array(SIZE * SIZE * 2);
    for (let i = 0; i < SIZE * SIZE; i++) {
      const d = BAYER[(i / SIZE & 3) * 4 + (i % SIZE & 3)];
      const r = Math.min(255, from[i * 4] + (d >> 1)), g = Math.min(255, from[i * 4 + 1] + (d >> 2)), b = Math.min(255, from[i * 4 + 2] + (d >> 1));
      const v = r >> 3 << 11 | g >> 2 << 5 | b >> 3;
      to[i * 2] = v & 255;
      to[i * 2 + 1] = v >> 8;
    }
    return to;
  }

  async function send() {
    sending = true;
    update();
    $('bar').hidden = false;
    try {
      await home();
      await board.put(PHOTO, pixels(), part => {
        const p = Math.round(part * 100);
        $('bar').firstElementChild.style.width = p + '%';
        $('bar').setAttribute('aria-valuenow', p);
      });
      await board.run('wall photo');
      mark(-1);
      toast('Gelukt! Je foto staat op je bordje.');
      show('board', true);
    } catch (e) {
      oops(e);
    }
    sending = false;
    $('bar').hidden = true;
    update();
  }

  /* ---- the board ---- */

  function update() {
    const on = !!board && !old;
    $('state').textContent = board ? 'Verbonden' : 'Niet verbonden';
    $('state').className = board ? 'on' : '';
    $('connect').textContent = board ? 'Stop' : 'Verbind';
    $('connect').disabled = sending || !Board.supported();
    $('send').disabled = !on || !picture || sending;
    $('zoom').disabled = $('dark').disabled = !picture || sending;
    $('help').hidden = !!board;
    $('update').disabled = !board || sending;
    $('looks').hidden = !choice();
    for (const id of ['name', 'savename', 'snap']) $(id).disabled = !on || sending;
    for (const b of document.querySelectorAll('.apps button')) b.disabled = !on || sending;
    for (const b of document.querySelectorAll('.walls button')) b.disabled = sending || (!on && (!mini || !!board));
    if (Page.update) Page.update(on, sending);
  }

  const choice = () => tab === 'board' && ((board && !old) || (mini && picture));

  function gone() {
    board = null;
    show(tab, false);
    update();
    toast('De kabel is los.');
  }

  function mark(n) {
    document.querySelectorAll('.walls button').forEach((b, i) => b.setAttribute('aria-pressed', i === n));
  }

  function icons(list) {
    $('icons').replaceChildren(...list.slice(0, 12).map(([name, colour]) => {
      const cell = document.createElement('span'), icon = document.createElement('i');
      icon.style.background = colour;
      icon.textContent = name[0];
      cell.append(icon, name);
      return cell;
    }));
  }

  function version(v) {
    $('version').textContent = `Op je bordje staat launcher ${v}. Je bordje haalt zelf de nieuwste launcher en apps uit de Store. Daarvoor moet het op wifi zitten.`;
  }

  /* The board opens an app only when no other one is open. */
  async function home() {
    await board.run('btn');
    await new Promise(done => setTimeout(done, 700));
  }

  async function apps() {
    const list = (await board.run('apps')).filter(l => l.startsWith('APP ')).map(l => {
      const [, id, kind, colour, , ...name] = l.split(' ');
      return { id, heavy: kind === 'heavy', colour: '#' + colour, name: name.join(' ') };
    });
    if (list.length) icons(list.map(a => [a.name, a.colour]));
    $('apps').replaceChildren(...list.map(a => {
      const button = document.createElement('button'), dot = document.createElement('i');
      dot.style.background = a.colour;
      button.append(dot, a.name);
      button.onclick = () => home().then(() => board.run('open ' + a.id)).then(() => {
        toast(a.name + (a.heavy ? ' start. Dit is een grote app: de verbinding stopt zolang hij open is.' : ' staat open op je bordje.'));
        look(900);
      }, oops);
      return button;
    }));
    if (Page.listed) Page.listed(list);
  }

  /* ---- the real picture of the board; a click is a finger ---- */

  function show(to, live) {
    tab = to;
    real = live && !!board && !old;
    const small = tab === 'board' && !real && mini && !(picture && placing);
    $('live').hidden = tab !== 'board' || !real;
    $('mini').hidden = $('keys').hidden = !small;
    for (const id of ['photo', 'time', 'icons']) $(id).hidden = small;
    document.querySelector('.dock').hidden = small;
    if (mini) Bordje.show(small);
    $('reallook').textContent = board ? 'Echt beeld' : 'Probeer het bordje';
    $('play').hidden = tab !== 'make';
    $('reallook').setAttribute('aria-pressed', real || small);
    $('photolook').setAttribute('aria-pressed', !real && !small);
    $('looks').hidden = !choice();
    $('hint').textContent = tab === 'make' ? 'Dit is je app. Probeer hem maar!' : real ? 'Dit is je echte scherm. Klik en veeg erop met de muis.'
      : small ? 'Dit is een bordje om te proberen. Klik en veeg erop!'
      : picture ? 'Sleep de foto om hem goed te leggen.' : 'Sleep een foto hierheen, of kies er een.';
    look(0);
  }

  function look(ms) {
    clearTimeout(lookTimer);
    lookTimer = setTimeout(async () => {
      if (!real || tab !== 'board' || !board || looking) return;
      if (sending || document.hidden) { look(1500); return; }
      looking = true;
      let next = 4000;
      try {
        const now = await board.snap();
        if (real) $('live').getContext('2d').drawImage(now, 0, 0);
      } catch (e) {
        console.warn(e);        /* the next one is better */
      }
      looking = false;
      if (again) { again = false; next = 100; }
      look(next);
    }, ms);
  }
  let again = false, down = null;
  $('live').onpointerdown = e => {
    $('live').setPointerCapture(e.pointerId);
    down = [e.offsetX, e.offsetY, Date.now()];
  };
  $('live').onpointerup = async e => {
    if (!down || !board) return;
    const k = 480 / $('live').clientWidth, at = v => Math.min(479, Math.max(0, Math.round(v * k)));
    const [x1, y1, t] = down, far = Math.hypot(e.offsetX - x1, e.offsetY - y1) * k > 20;
    down = null;
    $('live').classList.add('busy');
    try {
      await board.run(far ? `swipe ${at(x1)} ${at(y1)} ${at(e.offsetX)} ${at(e.offsetY)} ${Math.min(1000, Math.max(120, Date.now() - t))}` : `tap ${at(x1)} ${at(y1)}`, 12000);
    } catch (err) {
      if (err.message !== 'busy') oops(err);
    }
    $('live').classList.remove('busy');
    if (looking) again = true; else look(400);
  };
  $('live').onpointercancel = () => { down = null; };

  /* ---- updates: the board gets them itself from the Store ---- */

  const ask = line => board.run(line).then(() => '', e => { if (!e.message.startsWith('autoupdate')) throw e; return e.message; });

  async function bring() {
    const b = board, last = t => (/last '(.*)'/.exec(t) || [])[1];
    sending = true;
    update();
    try {
      const before = last(await ask('autoupdate'));
      const said = await ask('autoupdate now');
      if (/not started/.test(said)) {
        toast('Je bordje heeft geen wifi. Zet eerst wifi aan bij Instellingen.');
      } else {
        toast('Je bordje zoekt nu naar updates. Laat de kabel erin.');
        let now = said;
        for (let i = 0; i < 200 && board === b && (i === 0 || /busy/.test(now)); i++) {
          await new Promise(done => setTimeout(done, 3000));
          if (board !== b) break;
          $('version').textContent = 'Je bordje is bezig met updates. Laat de kabel erin.';
          now = await ask('autoupdate').catch(e => { if (e.message === 'timeout') return ', busy'; throw e; });
        }
        if (board === b) {
          const what = last(now), n = +(/, (\d+) app/.exec(what) || [])[1];
          toast(what === before ? 'Geen updates gevonden. Of je bordje kon de Store niet bereiken.' : n ? `Klaar! ${n} ${n === 1 ? 'app is' : 'apps zijn'} bijgewerkt.` : 'Alles is al helemaal nieuw!');
          if (!old) { version((await b.run('hello')).find(l => l.startsWith('HELLO ')).split(' ')[2]); await apps(); }
        }
      }
    } catch (e) {
      if (e.message !== 'gone') oops(e);
    }
    if (board !== b) toast('Je bordje start opnieuw op. Klik over een minuut weer op Verbind.');
    sending = false;
    update();
  }

  async function connect() {
    if (board) {
      const b = board;
      board = null;
      old = false;
      show(tab, false);
      update();
      await b.close();
      return;
    }
    let b;
    try {
      b = await Board.ask(gone);
    } catch (e) {
      if (e.name !== 'NotFoundError') toast('Verbinden lukt niet. Is er een ander programma met je bordje bezig? Sluit dat eerst.');
      return;
    }
    try {
      const hello = (await b.run('hello', 4000)).find(l => l.startsWith('HELLO '));
      if (!hello) throw new Error('timeout');
      $('name').value = hello.split(' ').slice(5).join(' ');
      await b.run('time ' + Math.floor(Date.now() / 1000));
      const wall = (await b.run('wall')).find(l => l.startsWith('WALL '));
      if (wall) mark(+wall.split(' ')[1]);
      version(hello.split(' ')[2]);
      board = b;
      old = false;
      await apps();
      show(tab, true);
      toast('Hoi! Je bordje is verbonden.');
    } catch (e) {
      if (/unknown command/.test(e.message)) {
        board = b;
        old = true;
        toast('Je bordje heeft eerst een update nodig. Klik op Werk mijn bordje bij.');
      } else {
        board = null;
        await b.close();
        toast('Je bordje zegt niets terug. Ga op je bordje naar het hoofdscherm en probeer het nog een keer.');
      }
    }
    update();
  }

  /* ---- buttons ---- */

  function tryWall(i, name) {
    Bordje.wall(i);
    mark(i);
    placing = false;
    show('board', false);
    toast(name + ' staat op het bordje op je scherm.');
  }

  $('walls').replaceChildren(...WALLS.map(([name, look], i) => {
    const button = document.createElement('button'), i_ = document.createElement('i');
    i_.style.background = look;
    button.append(i_, name);
    button.onclick = () => (!board ? tryWall(i, name) : board.run('wall ' + i).then(() => { mark(i); toast(name + ' staat op je bordje.'); show('board', true); }, oops));
    return button;
  }));
  $('connect').onclick = connect;
  $('update').onclick = bring;
  $('reallook').onclick = () => {
    placing = false;
    if (!board && picture) Bordje.photo(pixels());
    show('board', true);
  };
  $('photolook').onclick = () => { placing = true; show('board', false); };
  for (const t of ['board', 'make']) $('tab-' + t).onclick = () => {
    for (const o of ['board', 'make']) {
      $('tab-' + o).setAttribute('aria-selected', o === t);
      $('panel-' + o).hidden = o !== t;
    }
    show(t, true);
    if (Page.shown) Page.shown(t === 'make');
  };
  $('send').onclick = send;
  $('file').onchange = e => { load(e.target.files[0]); e.target.value = ''; };
  $('dark').oninput = draw;
  $('zoom').oninput = e => {
    const to = +e.target.value, half = SIZE / 2;
    x = half - (half - x) * to / zoom;
    y = half - (half - y) * to / zoom;
    zoom = to;
    draw();
  };
  $('nameform').onsubmit = e => {
    e.preventDefault();
    const name = $('name').value.trim();
    if (!name || new TextEncoder().encode(name).length > 24) {
      toast('Vul een naam in van 1 tot 24 letters.');
      return;
    }
    board.run('name ' + name).then(() => toast('Je bordje heet nu ' + name + '.'), oops);
  };
  $('snap').onclick = async () => {
    $('snap').disabled = true;
    try {
      const a = document.createElement('a');
      a.href = (await board.snap()).toDataURL('image/png');
      a.download = 'mijn-bordje.png';
      a.click();
    } catch (e) {
      oops(e);
    }
    update();
  };

  const canvas = $('photo');
  let drag = null;
  canvas.onpointerdown = e => {
    if (!picture || sending) return;
    canvas.setPointerCapture(e.pointerId);
    drag = [e.clientX - x * canvas.clientWidth / SIZE, e.clientY - y * canvas.clientWidth / SIZE];
  };
  canvas.onpointermove = e => {
    if (!drag) return;
    x = (e.clientX - drag[0]) * SIZE / canvas.clientWidth;
    y = (e.clientY - drag[1]) * SIZE / canvas.clientWidth;
    draw();
  };
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
  addEventListener('dragover', e => { e.preventDefault(); $('screen').classList.add('over'); });
  addEventListener('dragleave', () => $('screen').classList.remove('over'));
  addEventListener('drop', e => {
    e.preventDefault();
    $('screen').classList.remove('over');
    if (!sending && tab === 'board') load(e.dataTransfer.files[0]);
  });

  const clock = () => { $('time').textContent = new Date().toLocaleTimeString('nl', { hour: '2-digit', minute: '2-digit' }); };
  clock();
  setInterval(clock, 5000);
  /* ---- the mini board, as long as no real one is connected ---- */

  Bordje.start($('mini'), e => { console.warn(e); mini = false; show(tab, real); update(); }).then(() => {
    mini = true;
    show(tab, real);
    update();
  }, e => console.warn(e));             /* then the picture with the letters stays */
  const press = (bit, down) => {
    if ($('mini').hidden) return;
    Bordje.key(bit, down);
    document.querySelector(`[data-key="${bit}"]`).classList.toggle('down', down);
  };
  for (const b of document.querySelectorAll('.keys button')) {
    b.onpointerdown = e => { b.setPointerCapture(e.pointerId); press(+b.dataset.key, true); };
    b.onpointerup = b.onpointercancel = () => press(+b.dataset.key, false);
    b.onclick = e => { if (!e.detail) { press(+b.dataset.key, true); setTimeout(() => press(+b.dataset.key, false), 150); } };    /* with the keyboard */
  }
  const ARROWS = { ArrowLeft: 1, ArrowDown: 2, ArrowRight: 4 };
  for (const kind of ['keydown', 'keyup']) addEventListener(kind, e => {
    if (!ARROWS[e.key] || e.repeat && kind === 'keydown' || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || $('mini').hidden) {
      if (ARROWS[e.key] && e.target === $('mini')) e.preventDefault();
      return;
    }
    e.preventDefault();
    press(ARROWS[e.key], kind === 'keydown');
  });
  setInterval(() => { if (tab === 'board' && mini) $('tilt').hidden = $('mini').hidden || !Bordje.tilts(); }, 400);
  for (const id of ['tiltx', 'tilty']) $(id).addEventListener('input', () => Bordje.tilt(+$('tiltx').value, +$('tilty').value));

  $('nochrome').hidden = Board.supported();
  icons(SAMPLE);
  draw();
  update();
  Object.assign(Page, { $, toast, oops, apps, home, board: () => (old ? null : board), busy: on => { sending = on; update(); } });
}
