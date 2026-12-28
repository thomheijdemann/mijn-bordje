/* The same examples in C, and what an AI has to know to write one. */
'use strict';

const EXAMPLES_C = [
  ['Vang de Blob', '#34c759', 'play', `// Tik op Blob voordat de tijd op is!
int x = 240;
int y = 220;
int punten = 0;
float tijd = 20;
int beste = load("record", 0);

void draw() {
  char tekst[40];
  clear(BLACK);
  if (tijd > 0) {
    tijd -= 0.04;
    circle(x, y, 45, GREEN);
    circle(x - 15, y - 8, 10, WHITE);
    circle(x + 15, y - 8, 10, WHITE);
    circle(x - 13, y - 6, 5, BLACK);
    circle(x + 17, y - 6, 5, BLACK);
    sprintf(tekst, "Punten: %d", punten);
    text(tekst, 20, 10, 24, WHITE);
    text(ceil(tijd), 460, 10, 24, YELLOW, "right");
  } else {
    text("Klaar!", 240, 100, 48, GREEN, "center");
    sprintf(tekst, "%d punten", punten);
    text(tekst, 240, 180, 32, WHITE, "center");
    sprintf(tekst, "Record: %d", beste);
    text(tekst, 240, 230, 24, YELLOW, "center");
    text("Tik om opnieuw te spelen", 240, 330, 24, GRAY, "center");
  }
}

void touch(int tx, int ty) {
  if (tijd <= 0) {
    punten = 0;
    tijd = 20;
  } else if (dist(tx, ty, x, y) < 60) {
    punten++;
    x = random(60, 420);
    y = random(100, 380);
    if (punten > beste) {
      beste = punten;
      save("record", beste);
    }
  }
}
`],
  ['Stuiterballen', '#ff9500', 'shuffle', `// Tik voor een nieuwe bal. Houd je bordje schuin!
#define MAX_BALLEN 20

struct Bal {
  float x, y;
  float vx, vy;
  int r;
  int kleur;
};

struct Bal ballen[MAX_BALLEN];
int aantal = 0;
int kleuren[] = { RED, ORANGE, YELLOW, GREEN, CYAN, BLUE, PURPLE, PINK };

void nieuw(int x, int y) {
  if (aantal == MAX_BALLEN) return;
  struct Bal *b = &ballen[aantal];
  aantal++;
  b->x = x;
  b->y = y;
  b->vx = random(-6, 6);
  b->vy = random(-6, 0);
  b->r = random(12, 34);
  b->kleur = kleuren[random(8)];
}

void setup() {
  nieuw(150, 100);
  nieuw(240, 60);
  nieuw(330, 120);
}

void draw() {
  clear(BLACK);
  for (int i = 0; i < aantal; i++) {
    struct Bal *b = &ballen[i];
    b->vx += tiltX() * 0.8;
    b->vy += 0.4 + tiltY() * 0.8;
    b->x += b->vx;
    b->y += b->vy;
    if (b->x < b->r) { b->x = b->r; b->vx = -b->vx * 0.85; }
    if (b->x > W - b->r) { b->x = W - b->r; b->vx = -b->vx * 0.85; }
    if (b->y < b->r) { b->y = b->r; b->vy = -b->vy * 0.85; }
    if (b->y > H - b->r) { b->y = H - b->r; b->vy = -b->vy * 0.85; }
    circle(b->x, b->y, b->r, b->kleur);
  }
}

void touch(int x, int y) {
  nieuw(x, y);
}
`],
  ['Dobbelsteen', '#ff3b30', 'refresh', `// Tik om te gooien
int ogen = 6;
int draait = 0;

void stip(int x, int y) {
  circle(x, y, 22, BLACK);
}

void draw() {
  if (draait > 0) {
    draait--;
    ogen = random(1, 6);
  }
  clear(BLACK);
  rect(120, 70, 240, 240, WHITE, 40);
  if (ogen % 2 == 1) stip(240, 190);
  if (ogen > 1) { stip(175, 125); stip(305, 255); }
  if (ogen > 3) { stip(305, 125); stip(175, 255); }
  if (ogen == 6) { stip(175, 190); stip(305, 190); }

  char tekst[20] = "...";
  if (draait == 0) sprintf(tekst, "Je gooit %d", ogen);
  text(tekst, 240, 350, 32, WHITE, "center");
}

void touch(int x, int y) {
  draait = 15;
}
`],
  ['Eigen klok', '#0a84ff', 'bell', `// Een klok met wijzers
void wijzer(float deel, int lengte, int kleur, int dikte) {
  float hoek = deel * 2 * PI;
  line(240, 210, 240 + sin(hoek) * lengte, 210 - cos(hoek) * lengte, kleur, dikte);
}

void draw() {
  clear(BLACK);
  for (int i = 0; i < 12; i++) {
    float hoek = i / 12.0 * 2 * PI;
    circle(240 + sin(hoek) * 175, 210 - cos(hoek) * 175, i % 3 == 0 ? 9 : 4, GRAY);
  }
  wijzer((hour() % 12 + minute() / 60.0) / 12, 95, WHITE, 12);
  wijzer(minute() / 60.0, 145, WHITE, 8);
  wijzer(second() / 60.0, 160, ORANGE, 3);
  circle(240, 210, 11, ORANGE);

  char datum[20];
  sprintf(datum, "%d-%d-%d", day(), month(), year());
  text(datum, 240, 400, 20, GRAY, "center");
}
`],
  ['Ruimteschip', '#af52de', 'upload', `// Sleep je schip en ontwijk de stenen
#define STENEN 12

const char *schip[] = {
  "...ww...",
  "..wccw..",
  "..wccw..",
  ".wwwwww.",
  "wwrwwrww",
  "w.o..o.w"
};

struct Steen {
  float x, y, v;
  int r;
  bool actief;
};

struct Steen stenen[STENEN];
int x = 240;
int punten = 0;
bool af = false;

void nieuwe_steen() {
  for (int i = 0; i < STENEN; i++) {
    if (stenen[i].actief) continue;
    stenen[i].x = random(20, 460);
    stenen[i].y = -30;
    stenen[i].r = random(14, 32);
    stenen[i].v = random(4, 8) + punten / 300.0;
    stenen[i].actief = true;
    return;
  }
}

void draw() {
  clear(rgb(5, 6, 15));
  if (!af) {
    punten++;
    if (punten % 12 == 0) nieuwe_steen();
  }
  for (int i = 0; i < STENEN; i++) {
    struct Steen *s = &stenen[i];
    if (!s->actief) continue;
    if (!af) {
      s->y += s->v;
      if (dist(s->x, s->y, x, 370) < s->r + 22) af = true;
      if (s->y > 480) s->actief = false;
    }
    circle(s->x, s->y, s->r, BROWN);
  }
  pixels(schip, x - 28, 346, 7);
  text(punten, 240, 10, 32, WHITE, "center");
  if (af) {
    text("Boem!", 240, 150, 48, RED, "center");
    text("Tik om opnieuw te spelen", 240, 220, 24, WHITE, "center");
  }
}

void touch(int tx, int ty) {
  if (af) {
    af = false;
    punten = 0;
    for (int i = 0; i < STENEN; i++) stenen[i].actief = false;
  }
  x = tx;
}

void move(int tx, int ty) {
  x = tx;
}
`],
  ['Leeg', '#8e8e93', 'edit', `// Jouw eigen app in C
void draw() {
  clear(BLACK);
  text("Hallo!", 240, 190, 48, WHITE, "center");
}

void touch(int x, int y) {
}
`],
];

const AI_RULES_C = `Schrijf een app in C voor een klein bordje met een aanraakscherm. Gebruik alleen wat hieronder staat. Het is een klein stukje van C, zonder besturingssysteem.

TAAL
- int, float, bool, char, void, const, static, struct, enum, typedef, #define (ook met waardes). Een int is precies tot 16 miljoen, dus maak geen eigen toevalsgetallen of hashes.
- if / else, for, while, do while, switch / case, break, continue, return, a ? b : c, alle gewone rekentekens. 7 / 2 is 3, zoals altijd in C.
- Vaste lijsten: int a[10]; int kaart[8][8]; struct Bal ballen[20]; int b[] = { 1, 2, 3 }; Een lijst heeft hoogstens 4096 plekken en een rij van { } het liefst minder dan 200.
- Pointers alleen naar een struct of een lijst: struct Bal *b = &ballen[i]; b->x += 2; void vul(int *lijst, int n)
- Teksten: char naam[40]; sprintf(naam, "Punten: %d", punten); en strcpy, strcat, strcmp, strlen, atoi. const char *dagen[] = { "ma", "di" };
- printf schrijft alleen in het logboek van de computer, niet op het scherm.
- NIET: malloc, free, een pointer naar een gewone int (geef de waarde terug met return), rekenen met pointers (p++), pointers naar functies, union, goto, #if, scanf, bestanden, class, new, template, vector, cout
- Een functie mag de letters van een char * die hij krijgt niet veranderen. Geef teksten niet mee om te vullen.
- Schrijf geen main en geen while (true): het bordje roept draw() zelf aan. Variabelen buiten de functies blijven bestaan. Gebruik ze voor alles wat je tussen twee keer draw() wilt onthouden.

SCHERM
- 480 breed (W) en 436 hoog (H). Linksboven is 0, 0. De achtergrond is zwart. Laat belangrijke dingen 25 van de rand.
- draw() wordt 25 keer per seconde vanzelf aangeroepen. Teken daarin elke keer alles opnieuw, en begin met clear(kleur). Hoogstens 600 dingen per keer.

DEZE FUNCTIES MAAK JIJ (alleen draw is nodig)
- void setup(): een keer bij het begin
- void draw(): 25 keer per seconde
- void touch(int x, int y): vinger raakt het scherm. void move(int x, int y): vinger beweegt. void release(int x, int y): vinger gaat los

TEKENEN (deze functies bestaan al, maak ze niet zelf)
- clear(kleur)
- rect(x, y, breed, hoog, kleur, ronding)
- circle(x, y, straal, kleur) en ring(x, y, straal, kleur, dikte)
- line(x1, y1, x2, y2, kleur, dikte)
- text(tekst, x, y, grootte, kleur, "center"): grootte is 14, 16, 20, 24, 32 of 48. y is de bovenkant. "center" en "right" gaan over x. tekst mag ook een getal zijn. Geen emoji.
- textWidth(tekst, grootte)
- pixels(plaatje, x, y, grootte): een plaatje van blokjes, met const char *plaatje[] = { "..rr..", ".rrrr." }; r rood, g groen, b blauw, y geel, o oranje, p paars, k roze, w wit, a grijs, d donkergrijs, n bruin, c lichtblauw, x zwart, punt is niets
- kleur is een int: 0xFF8800, rgb(255, 128, 0) of BLACK WHITE RED GREEN BLUE YELLOW ORANGE PURPLE PINK GRAY BROWN CYAN

REKENEN EN DE REST
- random(a, b): heel getal van a tot en met b, ook onder nul. random(n): 0 tot en met n - 1. random(): 0 tot 1. rand() kan ook
- floor ceil round abs sqrt sin cos tan atan2 min max pow sign, dist(x1, y1, x2, y2), PI
- time(): milliseconden sinds de start. hour() minute() second() day() month() year() weekday() (1 is maandag)
- tiltX() en tiltY(): hoe schuin het bordje ligt, van -1 tot 1. Rechts omlaag en onder omlaag zijn meer dan 0
- save("naam", waarde) en load("naam", beginwaarde): blijft bewaard. Een getal of korte tekst, naam hoogstens 12 letters. Doe save niet in elke draw

Antwoord met alleen de code, in een blok. Teksten op het scherm zijn in het Nederlands. Maak het mooi en leuk: goede kleuren, grote knoppen (minstens 60 hoog), en bij een spel punten, een einde en opnieuw beginnen.`;
if (typeof module !== 'undefined') module.exports = { EXAMPLES_C, AI_RULES_C };
