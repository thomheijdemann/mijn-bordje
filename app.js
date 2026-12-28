'use strict';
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
  let board = null, picture = null, zoom = 1, x = 0, y = 0, sending = false, toastTimer;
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
    $('hint').textContent = 'Sleep de foto om hem goed te leggen.';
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
      await board.put(PHOTO, pixels(), part => {
        const p = Math.round(part * 100);
        $('bar').firstElementChild.style.width = p + '%';
        $('bar').setAttribute('aria-valuenow', p);
      });
      await board.run('wall photo');
      mark(-1);
      toast('Gelukt! Je foto staat op je bordje.');
    } catch (e) {
      oops(e);
    }
    sending = false;
    $('bar').hidden = true;
    update();
  }

  /* ---- the board ---- */

  function update() {
    const on = !!board;
    $('state').textContent = on ? 'Verbonden' : 'Niet verbonden';
    $('state').className = on ? 'on' : '';
    $('connect').textContent = on ? 'Stop' : 'Verbind';
    $('connect').disabled = sending || !Board.supported();
    $('send').disabled = !on || !picture || sending;
    $('zoom').disabled = $('dark').disabled = !picture || sending;
    $('help').hidden = on;
    for (const id of ['name', 'savename', 'snap']) $(id).disabled = !on || sending;
    for (const b of document.querySelectorAll('.walls button, .apps button')) b.disabled = !on || sending;
  }

  function gone() {
    board = null;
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

  async function connect() {
    if (board) {
      const b = board;
      board = null;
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
      const apps = (await b.run('apps')).filter(l => l.startsWith('APP ')).map(l => {
        const [, id, kind, colour, , ...name] = l.split(' ');
        return { id, heavy: kind === 'heavy', colour: '#' + colour, name: name.join(' ') };
      });
      board = b;
      if (apps.length) icons(apps.map(a => [a.name, a.colour]));
      $('apps').replaceChildren(...apps.map(a => {
        const button = document.createElement('button'), dot = document.createElement('i');
        dot.style.background = a.colour;
        button.append(dot, a.name);
        button.onclick = () => board.run('open ' + a.id).then(() => toast(a.name + (a.heavy ? ' start. Dit is een grote app: de verbinding stopt zolang hij open is.' : ' staat open op je bordje.')), oops);
        return button;
      }));
      toast('Hoi! Je bordje is verbonden.');
    } catch (e) {
      await b.close();
      toast(/unknown command/.test(e.message) ? 'Je bordje heeft eerst een update nodig. Kijk op je bordje bij Instellingen.'
        : 'Je bordje zegt niets terug. Ga op je bordje naar het hoofdscherm en probeer het nog een keer.');
    }
    update();
  }

  /* ---- buttons ---- */

  $('walls').replaceChildren(...WALLS.map(([name, look], i) => {
    const button = document.createElement('button'), i_ = document.createElement('i');
    i_.style.background = look;
    button.append(i_, name);
    button.onclick = () => board.run('wall ' + i).then(() => { mark(i); toast(name + ' staat op je bordje.'); }, oops);
    return button;
  }));
  $('connect').onclick = connect;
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
    if (!sending) load(e.dataTransfer.files[0]);
  });

  const clock = () => { $('time').textContent = new Date().toLocaleTimeString('nl', { hour: '2-digit', minute: '2-digit' }); };
  clock();
  setInterval(clock, 5000);
  $('nochrome').hidden = Board.supported();
  icons(SAMPLE);
  draw();
  update();
}
