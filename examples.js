/* Apps to begin with, and what an AI has to know to write one. */
'use strict';

const EXAMPLES = [
  ['Vang de Blob', '#34c759', 'play', `// Tik op Blob voordat de tijd op is!
let x = 240;
let y = 220;
let punten = 0;
let tijd = 20;
let record = load("record", 0);

function draw() {
  clear("black");
  if (tijd > 0) {
    tijd -= 0.04;
    circle(x, y, 45, "green");
    circle(x - 15, y - 8, 10, "white");
    circle(x + 15, y - 8, 10, "white");
    circle(x - 13, y - 6, 5, "black");
    circle(x + 17, y - 6, 5, "black");
    text("Punten: " + punten, 20, 10, 24, "white");
    text(ceil(tijd), 460, 10, 24, "yellow", "right");
  } else {
    text("Klaar!", 240, 100, 48, "green", "center");
    text(punten + " punten", 240, 180, 32, "white", "center");
    text("Record: " + record, 240, 230, 24, "yellow", "center");
    text("Tik om opnieuw te spelen", 240, 330, 24, "gray", "center");
  }
}

function touch(tx, ty) {
  if (tijd <= 0) {
    punten = 0;
    tijd = 20;
  } else if (dist(tx, ty, x, y) < 60) {
    punten++;
    x = random(60, 420);
    y = random(100, 380);
    if (punten > record) {
      record = punten;
      save("record", record);
    }
  }
}
`],
  ['Stuiterballen', '#ff9500', 'shuffle', `// Tik voor een nieuwe bal. Houd je bordje schuin!
let ballen = [];
let kleuren = ["red", "orange", "yellow", "green", "cyan", "blue", "purple", "pink"];

function nieuw(x, y) {
  if (ballen.length < 20) {
    ballen.push({ x: x, y: y, vx: random(-6, 6), vy: random(-6, 0), r: random(12, 34), kleur: kleuren[random(8)] });
  }
}

function setup() {
  nieuw(150, 100);
  nieuw(240, 60);
  nieuw(330, 120);
}

function draw() {
  clear("black");
  for (let b of ballen) {
    b.vx += tiltX() * 0.8;
    b.vy += 0.4 + tiltY() * 0.8;
    b.x += b.vx;
    b.y += b.vy;
    if (b.x < b.r) { b.x = b.r; b.vx = -b.vx * 0.85; }
    if (b.x > W - b.r) { b.x = W - b.r; b.vx = -b.vx * 0.85; }
    if (b.y < b.r) { b.y = b.r; b.vy = -b.vy * 0.85; }
    if (b.y > H - b.r) { b.y = H - b.r; b.vy = -b.vy * 0.85; }
    circle(b.x, b.y, b.r, b.kleur);
  }
}

function touch(x, y) {
  nieuw(x, y);
}
`],
  ['Dobbelsteen', '#ff3b30', 'refresh', `// Tik om te gooien
let ogen = 6;
let draait = 0;

function stip(x, y) {
  circle(x, y, 22, "black");
}

function draw() {
  if (draait > 0) {
    draait--;
    ogen = random(1, 6);
  }
  clear("black");
  rect(120, 70, 240, 240, "white", 40);
  if (ogen % 2 == 1) stip(240, 190);
  if (ogen > 1) { stip(175, 125); stip(305, 255); }
  if (ogen > 3) { stip(305, 125); stip(175, 255); }
  if (ogen == 6) { stip(175, 190); stip(305, 190); }
  text(draait > 0 ? "..." : "Je gooit " + ogen, 240, 350, 32, "white", "center");
}

function touch(x, y) {
  draait = 15;
}
`],
  ['Eigen klok', '#0a84ff', 'bell', `// Een klok met wijzers
function wijzer(deel, lengte, kleur, dikte) {
  let hoek = deel * 2 * Math.PI;
  line(240, 210, 240 + sin(hoek) * lengte, 210 - cos(hoek) * lengte, kleur, dikte);
}

function draw() {
  clear("black");
  for (let i = 0; i < 12; i++) {
    let hoek = i / 12 * 2 * Math.PI;
    circle(240 + sin(hoek) * 175, 210 - cos(hoek) * 175, i % 3 == 0 ? 9 : 4, "gray");
  }
  wijzer((hour() % 12 + minute() / 60) / 12, 95, "white", 12);
  wijzer(minute() / 60, 145, "white", 8);
  wijzer(second() / 60, 160, "orange", 3);
  circle(240, 210, 11, "orange");
  text(day() + "-" + month() + "-" + year(), 240, 400, 20, "gray", "center");
}
`],
  ['Ruimteschip', '#af52de', 'upload', `// Sleep je schip en ontwijk de stenen
let schip = [
  "...ww...",
  "..wccw..",
  "..wccw..",
  ".wwwwww.",
  "wwrwwrww",
  "w.o..o.w"
];
let x = 240;
let stenen = [];
let punten = 0;
let af = false;

function draw() {
  clear("#05060f");
  if (!af) {
    punten++;
    if (punten % 12 == 0) stenen.push({ x: random(20, 460), y: -30, r: random(14, 32), v: random(4, 8) + punten / 300 });
    for (let s of stenen) {
      s.y += s.v;
      if (dist(s.x, s.y, x, 370) < s.r + 22) af = true;
    }
    while (stenen.length > 0 && stenen[0].y > 480) stenen.shift();
  }
  for (let s of stenen) circle(s.x, s.y, s.r, "brown");
  pixels(schip, x - 28, 346, 7);
  text(punten, 240, 10, 32, "white", "center");
  if (af) {
    text("Boem!", 240, 150, 48, "red", "center");
    text("Tik om opnieuw te spelen", 240, 220, 24, "white", "center");
  }
}

function touch(tx, ty) {
  if (af) {
    af = false;
    punten = 0;
    stenen = [];
  }
  x = tx;
}

function move(tx, ty) {
  x = tx;
}
`],
  ['Leeg', '#8e8e93', 'edit', `// Jouw eigen app
function draw() {
  clear("black");
  text("Hallo!", 240, 190, 48, "white", "center");
}

function touch(x, y) {
}
`],
];

const AI_RULES = `Schrijf een app voor een klein bordje met een aanraakscherm. Gebruik alleen wat hieronder staat. Het is een klein stukje van JavaScript, geen browser.

TAAL
- let, function naam(a, b) { }, if / else, for (let i = 0; i < 10; i++), for (let x of lijst), while, break, continue, return, a ? b : c
- Ook: else if, + - * / % **, == != < > <= >=, && || !, += -= ++ --, lijst[i] = 3, ding.x = 5, "Punten: " + punten, \`Punten: \${punten}\`, // uitleg
- Variabelen bovenaan (buiten de functies) blijven bestaan. Gebruik ze voor alles wat je tussen twee keer draw() wilt onthouden.
- getallen, teksten, true, false, null, lijsten [1, 2] en dingen { x: 1, y: 2 }
- lijst.length, lijst.push(x), lijst.pop(), lijst.shift(), lijst.removeAt(i), lijst.indexOf(x), lijst.includes(x), lijst.join(" "), lijst.slice(a, b), getal.toFixed(1)
- NIET: class, new, =>, functies als waarde (dus geen forEach, map, filter, sort, setTimeout), switch, try, ... (spread), let { x } = y, import, document, canvas, afbeeldingen, geluid, internet
- Functies staan los in het bestand, niet in elkaar. Geef geen functie of variabele de naam van iets hieronder.

SCHERM
- 480 breed (W) en 436 hoog (H). Linksboven is 0, 0. De achtergrond is zwart. Laat belangrijke dingen 25 van de rand.
- draw() wordt 25 keer per seconde vanzelf aangeroepen. Teken daarin elke keer alles opnieuw, en begin met clear(kleur). Hoogstens 600 dingen per keer.

DEZE FUNCTIES MAAK JIJ (alleen draw is nodig)
- setup(): een keer bij het begin
- draw(): 25 keer per seconde
- touch(x, y): vinger raakt het scherm. move(x, y): vinger beweegt. release(x, y): vinger gaat los

TEKENEN
- clear(kleur)
- rect(x, y, breed, hoog, kleur, ronding)
- circle(x, y, straal, kleur) en ring(x, y, straal, kleur, dikte)
- line(x1, y1, x2, y2, kleur, dikte)
- text(tekst, x, y, grootte, kleur, "center"): grootte is 14, 16, 20, 24, 32 of 48. y is de bovenkant. "center" en "right" gaan over x. Geen emoji.
- textWidth(tekst, grootte)
- pixels(["..rr..", ".rrrr."], x, y, grootte): een plaatje van blokjes. r rood, g groen, b blauw, y geel, o oranje, p paars, k roze, w wit, a grijs, d donkergrijs, n bruin, c lichtblauw, x zwart, punt is niets
- kleur is "#ff8800", rgb(255, 128, 0) of black white red green blue yellow orange purple pink gray brown cyan

REKENEN EN DE REST
- random(a, b): heel getal van a tot en met b, ook onder nul. random(n): 0 tot en met n - 1. random(): 0 tot 1
- floor ceil round abs sqrt sin cos atan2 min max pow sign, dist(x1, y1, x2, y2), Math.PI
- time(): milliseconden sinds de start. hour() minute() second() day() month() year() weekday() (1 is maandag)
- tiltX() en tiltY(): hoe schuin het bordje ligt, van -1 tot 1. Rechts omlaag en onder omlaag zijn meer dan 0
- save("naam", waarde) en load("naam", beginwaarde): blijft bewaard. Een getal of korte tekst, naam hoogstens 12 letters. Doe save niet in elke draw

Antwoord met alleen de code, in een blok. Teksten op het scherm zijn in het Nederlands. Maak het mooi en leuk: goede kleuren, grote knoppen (minstens 60 hoog), en bij een spel punten, een einde en opnieuw beginnen.`;

const aiPrompt = (wish, rules = AI_RULES) => `${rules}\n\nDIT IS DE APP DIE IK WIL:\n${wish}`;
const aiFix = (code, mistake, rules = AI_RULES) => `${rules}\n\nDEZE CODE GEEFT EEN FOUT:\n${mistake}\n\nMaak hem goed. Dit is de code:\n${code}`;
if (typeof module !== 'undefined') module.exports = { EXAMPLES, AI_RULES };
