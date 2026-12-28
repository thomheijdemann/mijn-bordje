/* The same apps, written in C. parse() reads the text and gives compile() of lang.js what it also gets from the little JavaScript,
 * so the player on the board does not know the difference. Numbers are floats of 32 bits there: an int is exact up to 16 million.
 * A char is a text of one letter ('\0' is the empty one), a char array or char * is a text, a pointer to a struct is the struct. */
'use strict';

const LangC = (() => {
  const L = typeof Lang !== 'undefined' ? Lang : require('./lang.js');
  const { Mistake, plain } = L;
  const HOLE = '\x01';                    /* a '\0' in the middle of a char array */
  const MARKS = ['<<=', '>>=', '...', '->', '++', '--', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '::'];
  const WORDS = ['if', 'else', 'while', 'do', 'for', 'return', 'break', 'continue', 'switch', 'case', 'default', 'struct', 'enum', 'typedef', 'sizeof'];
  const NOT_YET = { class: 'class kan ik niet. Gebruik struct.', union: 'union kan ik niet.', goto: 'goto kan ik niet. Gebruik een lus.', new: 'new kan ik niet. Maak een vaste lijst, zoals: struct Bal ballen[20];',
    delete: 'delete kan ik niet.', template: 'template kan ik niet.', auto: 'auto kan ik niet. Schrijf het soort erbij, zoals int.', vector: 'vector kan ik niet. Maak een vaste lijst, zoals: int getallen[20];',
    cout: 'cout kan ik niet. Gebruik printf of text.', cin: 'cin kan hier niet: er is geen toetsenbord.', scanf: 'scanf kan hier niet: er is geen toetsenbord.', malloc: 'malloc kan ik niet. Maak een vaste lijst, zoals: int getallen[20];',
    calloc: 'calloc kan ik niet. Maak een vaste lijst.', realloc: 'realloc kan ik niet. Maak een vaste lijst.', free: 'free kan ik niet, en het hoeft ook niet.', try: 'try kan ik niet.', private: 'private kan ik niet.', public: 'public kan ik niet.' };

  const INT = { k: 'int' }, U8 = { k: 'int', mask: 255 }, U16 = { k: 'int', mask: 65535 }, FLOAT = { k: 'float' }, BOOL = { k: 'bool' }, CHAR = { k: 'char' }, TEXT = { k: 'text' }, BUF = { k: 'text', buf: true },
    VOID = { k: 'void' }, ANY = { k: 'any' }, NULLP = { k: 'ptr', to: ANY };
  const BASE = { int: INT, long: INT, short: INT, signed: INT, unsigned: INT, int8_t: INT, int16_t: INT, int32_t: INT, int64_t: INT, uint8_t: U8, byte: U8, uint16_t: U16, uint32_t: INT, uint64_t: INT, size_t: INT,
    float: FLOAT, double: FLOAT, bool: BOOL, _Bool: BOOL, char: CHAR, void: VOID, string: TEXT, String: TEXT };
  const EXTRA = ['const', 'static', 'extern', 'inline', 'volatile', 'register', 'constexpr'];

  /* The functions of the board: what goes in (n number, c colour, t anything to show, s text, l list; after / may be left out), what comes out. */
  const BOARD = {
    floor: ['n', FLOAT], ceil: ['n', FLOAT], round: ['n', FLOAT], sqrt: ['n', FLOAT], sin: ['n', FLOAT], cos: ['n', FLOAT], atan2: ['nn', FLOAT], pow: ['nn', FLOAT], hour: ['', INT], minute: ['', INT], second: ['', INT],
    day: ['', INT], month: ['', INT], year: ['', INT], weekday: ['', INT], tiltX: ['', FLOAT], tiltY: ['', FLOAT], clear: ['c', VOID], rect: ['nnnnc/n', VOID], circle: ['nnnc', VOID], line: ['nnnnc/n', VOID],
    text: ['tnn/ncs', VOID], textWidth: ['t/n', INT], rgb: ['nnn', INT], save: ['st', VOID], ring: ['nnncn', VOID], pixels: ['lnnn', VOID], sign: ['n', INT], dist: ['nnnn', FLOAT],
  };
  const SAME = { sqrtf: 'sqrt', sinf: 'sin', cosf: 'cos', floorf: 'floor', ceilf: 'ceil', roundf: 'round', atan2f: 'atan2', powf: 'pow', millis: 'time', fabs: 'abs', fabsf: 'abs', fmin: 'min', fmax: 'max', fminf: 'min', fmaxf: 'max',
    snprintf: 'sprintf', puts: 'printf', to_string: 'str', atof: 'atoi' };
  const COLOURS = { BLACK: 0, WHITE: 0xffffff, RED: 0xff3b30, GREEN: 0x34c759, BLUE: 0x0a84ff, YELLOW: 0xffd60a, ORANGE: 0xff9500, PURPLE: 0xaf52de, PINK: 0xff2d92, GRAY: 0x8e8e93, GREY: 0x8e8e93, BROWN: 0xa2845e, CYAN: 0x32d2ff };

  /* Small helpers, in the other language; only those that are used get into the app. */
  const HELP = {
    ch: 'function c$ch(s, i) { if (i < 0) return ""; let c = s.slice(i, i + 1); return c == "HOLE" ? "" : c; }',
    setch: 'function c$setch(s, i, c) { while (s.length < i) s += "HOLE"; return s.slice(0, i) + (c == "" ? "HOLE" : c) + s.slice(i + 1); }',
    whole: 'function c$whole(s) { let i = s.indexOf("HOLE"); return i < 0 ? s : s.slice(0, i); }',
    code: 'function c$code(c) { return c == "" ? 0 : c == "\\n" ? 10 : c == "°" ? 176 : "ASCII".indexOf(c) + 32; }',
    chr: 'function c$chr(n) { return n == 10 ? "\\n" : n < 32 || n > 126 ? "" : "ASCII"[n - 32]; }',
    pad: 'function c$pad(s, n, c) { let m = ""; if (c == "0" && s[0] == "-") { m = "-"; s = s.slice(1); n--; } while (s.length < n) s = c + s; return m + s; }',
    padr: 'function c$padr(s, n) { while (s.length < n) s += " "; return s; }',
    hex: 'function c$hex(n, d) { if (n == 0) return "0"; let s = ""; while (n > 0) { s = d[n % 16] + s; n = floor(n / 16); } return s; }',
    cat: 'function c$cat(a, b) { for (let x of b) a.push(x); return a; }',
    cmp: 'function c$cmp(a, b) { if (a == b) return 0; let i = 0; while (i < a.length && a[i] == b[i]) i++; if (i >= a.length) return -1; if (i >= b.length) return 1; return c$code(a[i]) - c$code(b[i]); }',
  };
  const NEEDS = { cmp: ['code'] };
  const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');

  /* ---- words ---- */

  function lex(src, line, macros) {
    const out = [];
    let i = 0;
    const add = (t, v) => out.push({ t, v, line });
    const letter = () => {
      if (src[i] !== '\\') { const c = String.fromCodePoint(src.codePointAt(i)); i += c.length; return c; }
      i++;
      const c = src[i++];
      if (c === '\n') { line++; return ''; }
      if (c === '0') return HOLE;
      return { n: '\n', t: ' ', r: '' }[c] ?? c;
    };
    while (i < src.length) {
      const c = src[i];
      if (c === '\n') { line++; i++; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (src.startsWith('/*', i)) {
        const end = src.indexOf('*/', i + 2);
        if (end < 0) throw new Mistake(line, 'hier begint uitleg met /* maar het einde */ ontbreekt.');
        line += src.slice(i, end).split('\n').length - 1;
        i = end + 2;
        continue;
      }
      if (c === '#') {
        if (!macros) throw new Mistake(line, 'het teken # kan hier niet.');
        let end = i;
        while (end < src.length && (src[end] !== '\n' || src[end - 1] === '\\')) end++;
        const text = src.slice(i, end), m = /^#\s*(\w+)[ \t]*/.exec(text);
        if (m && m[1] === 'define') {
          const d = /^([A-Za-z_]\w*)(\(([^)]*)\))?([\s\S]*)$/.exec(text.slice(m[0].length));
          if (!d) throw new Mistake(line, 'na #define hoort een naam.');
          macros.set(d[1], { args: d[2] ? d[3].split(',').map(a => a.trim()).filter(Boolean) : null, body: lex(d[4].replace(/\\\n/g, ' '), line, null) });
        } else if (!m || !['include', 'pragma'].includes(m[1])) {
          throw new Mistake(line, `#${m ? m[1] : ''} kan ik niet.`);
        }
        line += text.split('\n').length - 1;
        i = end;
        continue;
      }
      let m = /^(0x[0-9a-f]+|0b[01]+|(\d+\.?\d*|\.\d+)(e[+-]?\d+)?)([ful]*)/i.exec(src.slice(i, i + 60));
      if (m) {
        const whole = /^(0x|0b|\d+$)/i.test(m[1]);
        const v = /^0[0-7]+$/.test(m[1]) ? parseInt(m[1], 8) : Number(m[1]);
        out.push({ t: 'num', v, whole, line });
        i += m[0].length;
        continue;
      }
      m = /^[A-Za-z_]\w*/.exec(src.slice(i, i + 80));
      if (m) { add(WORDS.includes(m[0]) ? 'word' : 'name', m[0]); i += m[0].length; continue; }
      if (c === '"') {
        let s = '';
        for (i++; src[i] !== '"';) {
          if (i >= src.length || src[i] === '\n') throw new Mistake(line, 'de tekst is niet afgemaakt. Er ontbreekt een "');
          const x = letter();
          s += x === HOLE ? '' : plain(x);
        }
        i++;
        const last = out[out.length - 1];
        if (last && last.t === 'str') last.v += s; else add('str', s);
        continue;
      }
      if (c === "'") {
        i++;
        if (src[i] === "'") throw new Mistake(line, "tussen ' ' hoort een letter.");
        const x = letter();
        if (src[i] !== "'") throw new Mistake(line, "tussen ' ' past maar een letter. Gebruik \" \" voor een tekst.");
        i++;
        add('chr', x === HOLE ? '' : plain(x).slice(0, 1));
        continue;
      }
      const mark = MARKS.find(x => src.startsWith(x, i)) || ('+-*/%=<>!(){}[];,.?:&|^~'.includes(c) ? c : null);
      if (!mark) throw new Mistake(line, `het teken ${c} ken ik niet.`);
      add('mark', mark);
      i += mark.length;
    }
    return out;
  }

  /* #define: the words are put in the place of the name */
  function expand(toks, macros, busy = []) {
    if (!macros.size) return toks;
    const out = [];
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i], m = t.t === 'name' && !busy.includes(t.v) && macros.get(t.v);
      const mark = (n, v) => toks[n] && toks[n].t === 'mark' && toks[n].v === v;
      if (!m || (m.args && !mark(i + 1, '('))) { out.push(t); continue; }
      let body = m.body.map(b => ({ ...b, line: t.line }));
      if (m.args) {
        const given = [[]];
        let deep = 1;
        for (i += 2; ; i++) {
          if (i >= toks.length) throw new Mistake(t.line, `er ontbreekt een ) na ${t.v}.`);
          const x = toks[i];
          if (x.t === 'mark' && '([{'.includes(x.v)) deep++;
          if (x.t === 'mark' && ')]}'.includes(x.v) && !--deep) break;
          if (deep === 1 && mark(i, ',')) given.push([]); else given[given.length - 1].push(x);
        }
        if (given.length !== m.args.length && !(m.args.length === 0 && !given[0].length)) throw new Mistake(t.line, `${t.v} krijgt ${m.args.length} waardes.`);
        const full = given.map(g => expand(g, macros, busy));
        body = body.flatMap(b => (b.t === 'name' && m.args.includes(b.v) ? full[m.args.indexOf(b.v)] : [b]));
      }
      if (out.length + body.length > 200000) throw new Mistake(t.line, '#define wordt te groot.');
      out.push(...expand(body, macros, [...busy, t.v]));
    }
    return out;
  }

  /* ---- sentences ---- */

  /* known: what the first reading found, as a function may be used above the place where it is made */
  function read(src, known, sure) {
    const macros = new Map(), toks = expand(lex(src, 1, macros), macros);
    const END = { t: 'end', v: 'het einde', line: toks.length ? toks[toks.length - 1].line : 1 };
    const found = { fns: new Map(), holes: known.holes };
    const main = [], functions = [], made = new Map(), help = new Set(), structs = new Map(), types = new Map(), scopes = [new Map()];
    let at = 0, inFn = null, statics = 0;

    const peek = (n = 0) => toks[at + n] || END;
    const isAt = (n, v) => peek(n).v === v && (peek(n).t === 'mark' || peek(n).t === 'word');
    const is = v => isAt(0, v);
    const take = v => (is(v) ? toks[at++] : null);
    const wrong = (what, t = peek()) => new Mistake(t.line, what || `ik snap '${t.v}' hier niet.`);
    const need = v => {
      if (take(v)) return;
      if (v === ';' && at) throw new Mistake(toks[at - 1].line, `er ontbreekt een ; achter '${toks[at - 1].v}'.`);
      throw wrong(peek().t === 'end' ? `er ontbreekt een ${v} aan het einde.` : `ik verwacht hier ${v} maar er staat '${peek().v}'.`);
    };
    const name = () => {
      if (peek().t !== 'name') throw wrong(`ik verwacht hier een naam maar er staat '${peek().v}'.`);
      if (Object.hasOwn(NOT_YET, peek().v)) throw wrong(NOT_YET[peek().v]);
      return toks[at++].v;
    };
    const find = n => { for (let i = scopes.length; i--;) if (scopes[i].has(n)) return scopes[i].get(n); return null; };
    const inside = f => { scopes.push(new Map()); try { return f(); } finally { scopes.pop(); } };

    /* ---- pieces of the tree ---- */

    const num = (v, line, ty = INT) => ({ k: 'num', v, line, ty, cv: v });
    const str = (v, line, ty = TEXT) => ({ k: 'str', v, line, ty });
    const nil = line => ({ k: 'null', line, ty: NULLP });
    const no = line => ({ k: 'false', line, ty: BOOL, cv: 0 });
    const bin = (op, a, b, ty) => ({ k: 'bin', op, a, b, line: a.line, ty });
    const fn = (n, args, ty, line) => ({ k: 'fn', name: n, args, ty, line });
    const helper = (n, args, ty, line) => { for (const h of [n, ...(NEEDS[n] || [])]) help.add(h); return { k: 'call', name: 'c$' + n, args, ty, line }; };
    const isNum = t => t.k === 'int' || t.k === 'float' || t.k === 'bool' || t.k === 'char';
    const isZero = e => e.k === 'num' && e.v === 0;
    const isNull = e => e.k === 'null' || isZero(e);
    const code = c => (c === '' ? 0 : c === '\n' ? 10 : c === '°' ? 176 : c.charCodeAt(0));
    const letterOf = n => (n === 10 ? '\n' : n < 32 || n > 126 ? '' : String.fromCharCode(n));
    const trunc = e => (e.k === 'num' ? num(Math.trunc(e.v), e.line) : { ...bin('|', e, num(0, e.line), INT), cv: e.cv === undefined ? undefined : Math.trunc(e.cv) });

    function pure(e) {
      if (!e || typeof e !== 'object') return true;
      if (Array.isArray(e)) return e.every(pure);
      if (e.k === 'set' || e.k === 'call' || e.k === 'seq' || (e.k === 'fn' && e.name === 'random')) return false;
      return ['a', 'b', 'c', 'i', 'args', 'list'].every(f => pure(e[f]));
    }

    const same = (a, b) => a.k === b.k && (a.k === 'struct' ? a.name === b.name : a.k === 'ptr' ? same(a.to, b.to) : a.k === 'arr' ? same(a.of, b.of) : true);
    const called = t => ({ int: 'int', float: 'float', bool: 'bool', char: 'char', text: 'tekst', void: 'niets', any: '?' }[t.k] || (t.k === 'struct' ? t.name : t.k === 'ptr' ? called(t.to) + ' *' : called(t.of) + '[]'));

    /* What a piece is as another type. */
    function conv(e, to, what = '') {
      const from = e.ty, line = e.line;
      if (from.k === 'any' || to.k === 'any') return { ...e, ty: to.k === 'any' ? from : to };
      const bad = why => new Mistake(line, why || `${what}hier hoort ${called(to)}, maar dit is ${called(from)}.`);
      if (from.k === 'void') throw bad(`${what}deze functie geeft niets terug.`);
      switch (to.k) {
        case 'int': case 'float': {
          if (from.k === 'text') throw bad(`${what}een tekst past niet in een ${to.k}.` + (e.k === 'str' && e.v.length === 1 ? ` Bedoel je '${e.v}' ?` : ' Gebruik atoi.'));
          if (!isNum(from)) throw bad();
          let r = e;
          if (from.k === 'char') r = e.k === 'str' ? num(code(e.v), line) : helper('code', [e], INT, line);
          else if (from.k === 'bool' || (from.k === 'float' && to.k === 'int')) r = e.k === 'false' ? num(0, line) : e.k === 'true' ? num(1, line) : trunc(e);
          if (to.mask && from.mask !== to.mask) r = r.k === 'num' ? num(r.v & to.mask, line) : bin('&', r, num(to.mask, line), to);
          return { ...r, ty: to };
        }
        case 'bool':
          if (from.k === 'bool') return e;
          if (from.k === 'struct' || from.k === 'arr') throw bad();
          return { k: 'not', a: { k: 'not', a: e, line, ty: BOOL }, line, ty: BOOL };
        case 'char':
          if (from.k === 'char') return e;
          if (e.k === 'num') return str(letterOf(Math.trunc(e.v)), line, CHAR);
          if (!isNum(from)) throw bad(from.k === 'text' ? `${what}een tekst past niet in een char. Gebruik ' ' voor een letter, of char naam[20].` : '');
          return helper('chr', [conv(e, INT)], CHAR, line);
        case 'text':
          if (from.k === 'text') return known.holes && from.buf ? helper('whole', [e], TEXT, line) : e;
          if (from.k === 'char') return { ...e, ty: TEXT };
          if (isNull(e)) return str('', line);
          throw bad(isNum(from) ? `${what}een getal is geen tekst. Gebruik sprintf.` : '');
        case 'ptr':
          if (isNull(e)) return nil(line);
          if (from.k === 'ptr' && (from.to.k === 'any' || to.to.k === 'any' || same(from.to, to.to))) return e;
          if (from.k === 'arr' && same(from.of, to.to)) return { ...e, ty: to };
          if (from.k === 'struct' && same(from, to.to)) {
            if (to.ref) return { ...e, ty: to };
            throw bad(`${what}zet er een & voor.`);
          }
          throw bad();
        case 'struct':
          if (!same(from, to)) throw bad();
          return e.lv ? { k: 'call', name: maker('copy', from), args: [e], ty: from, line } : e;
      }
      throw bad(to.k === 'arr' ? `${what}een hele lijst kan niet in een keer. Doe het in een for-lus.` : '');
    }

    const value = e => conv(e, e.ty.k === 'char' || e.ty.k === 'bool' ? INT : e.ty);
    const wantNum = (e, op) => { if (e.ty.k !== 'any' && !isNum(e.ty)) throw new Mistake(e.line, e.ty.k === 'ptr' || e.ty.k === 'arr' ? `rekenen met een pointer kan ik niet. Gebruik lijst[i].` : `met ${called(e.ty)} kan ${op} niet.`); return value(e); };

    function arith(op, a, b, line) {
      const cv = f => (a.cv === undefined || b.cv === undefined ? undefined : f(a.cv, b.cv));
      const any = a.ty.k === 'any' || b.ty.k === 'any';
      if (op === '&&' || op === '||') return { k: 'logic', op, a: conv(a, BOOL), b: conv(b, BOOL), line, ty: BOOL };
      const make = (x, y, ty) => ({ k: 'bin', op, a: x, b: y, line, ty });
      const texty = a.ty.k === 'text' || b.ty.k === 'text';
      if (op === '==' || op === '!=') {
        if (any) return make(a, b, BOOL);
        if (texty) {
          const t = e => (isNull(e) || e.ty.k === 'text' || e.ty.k === 'char' ? conv(e, TEXT) : (() => { throw new Mistake(line, 'een tekst en een getal kan ik niet vergelijken.'); })());
          return make(t(a), t(b), BOOL);
        }
        if (a.ty.k === 'char' || b.ty.k === 'char') {
          if (a.ty.k === b.ty.k || a.k === 'num' || b.k === 'num') return make(conv(a, CHAR), conv(b, CHAR), BOOL);
        }
        if (isNum(a.ty) && isNum(b.ty)) return make(value(a), value(b), BOOL);
        if (a.ty.k === 'ptr' || b.ty.k === 'ptr') return make(isNull(a) ? nil(line) : conv(a, a.ty.k === 'ptr' ? a.ty : b.ty), isNull(b) ? nil(line) : conv(b, b.ty.k === 'ptr' ? b.ty : a.ty), BOOL);
        throw new Mistake(line, `${called(a.ty)} kan ik niet vergelijken. Vergelijk de delen los.`);
      }
      if (texty && op === '+') {
        const t = e => (e.ty.k === 'text' || e.ty.k === 'char' ? conv(e, TEXT) : wantNum(e, op));
        return make(t(a), t(b), TEXT);
      }
      if (texty && !any) throw new Mistake(line, '<>='.includes(op[0]) && op.length < 3 && !op.startsWith('<<') && !op.startsWith('>>') ? 'teksten vergelijk je met strcmp.' : `met een tekst kan ${op} niet.`);
      a = wantNum(a, op);
      b = wantNum(b, op);
      if (['<', '<=', '>', '>='].includes(op)) return make(a, b, BOOL);
      if (['&', '|', '^', '<<', '>>'].includes(op)) {
        const f = { '&': (x, y) => x & y, '|': (x, y) => x | y, '^': (x, y) => x ^ y, '<<': (x, y) => x << y, '>>': (x, y) => x >> y }[op], v = cv(f);
        if (a.ty.k === 'float' || b.ty.k === 'float') throw new Mistake(line, `${op} kan alleen met een int.`);
        return a.k === 'num' && b.k === 'num' ? num(v, line) : { ...make(a, b, INT), cv: v };
      }
      const whole = !any && a.ty.k === 'int' && b.ty.k === 'int';
      if ((op === '/' || op === '%') && whole && isZero(b)) throw new Mistake(line, 'delen door 0 kan niet.');
      const v = cv({ '+': (x, y) => x + y, '-': (x, y) => x - y, '*': (x, y) => x * y, '/': (x, y) => (whole ? Math.trunc(x / y) : x / y), '%': (x, y) => x % y }[op]);
      const ty = any ? ANY : whole ? INT : FLOAT;
      if (a.k === 'num' && b.k === 'num' && Number.isFinite(v)) return num(v, line, ty);
      const r = { ...make(a, b, ty), cv: v };
      return whole && op === '/' ? { ...trunc(r), cv: v } : r;
    }

    /* The number of something that has to be known while reading, such as the size of a list. */
    function fixed(e, what) {
      const v = e.k === 'str' && e.ty.k === 'char' ? code(e.v) : e.cv;
      if (v === undefined) throw new Mistake(e.line, `${what} moet een vast getal zijn.`);
      return Math.trunc(v);
    }

    /* ---- functions that make, copy and fill lists and structs ---- */

    const V = (n, line, ty = ANY) => ({ k: 'name', v: n, line, ty });
    function maker(what, ty) {
      const key = made.get(ty) || {};
      made.set(ty, key);
      if (key[what]) return key[what];
      const n = key[what] = `c$${what}${functions.length}_${made.size}`, line = peek().line;
      const f = { name: n, params: what === 'new' ? [] : what === 'put' ? ['d', 'a'] : ['a'], line, body: null };
      functions.push(f);
      const back = a => ({ k: 'return', a, line }), field = (o, x) => ({ k: 'field', a: V(o, line), f: x, line, ty: ANY });
      const push = (l, x) => ({ k: 'do', a: fn('push', [V(l, line), x], VOID, line), line });
      const copied = (x, t) => (t.k === 'struct' || t.k === 'arr' ? { k: 'call', name: maker('copy', t), args: [x], line, ty: t } : x);
      let list;
      if (ty.k === 'struct') {
        const all = [...ty.fields];
        if (what === 'new') list = [back({ k: 'obj', list: all.map(([m, t]) => [m, ty.first.get(m) || zero(t, line)]), line })];
        if (what === 'copy') list = [back({ k: 'obj', list: all.map(([m, t]) => [m, copied(field('a', m), t)]), line })];
        if (what === 'put') list = [...all.map(([m, t]) => ({ k: 'do', a: { k: 'set', to: field('d', m), op: null, value: copied(field('a', m), t), line }, line })), back(V('d', line))];
      } else if (what === 'copy') {
        list = [{ k: 'let', list: [['b', { k: 'arr', list: [], line }]], line }, { k: 'each', name: 'x', list: V('a', line), body: push('b', copied(V('x', line), ty.of)), line }, back(V('b', line))];
      } else {
        const start = what === 'new' ? [{ k: 'let', list: [['a', { k: 'arr', list: [], line }]], line }] : [];
        list = [...start, { k: 'loop', a: bin('<', { k: 'len', a: V('a', line), line, ty: INT }, num(ty.n, line), BOOL), body: push('a', zero(ty.of, line)), line }, back(V('a', line))];
      }
      f.body = { k: 'block', list, line };
      return n;
    }

    function zero(ty, line) {
      switch (ty.k) {
        case 'int': case 'float': return num(0, line, ty);
        case 'bool': return no(line);
        case 'char': case 'text': return str('', line, ty);
        case 'struct': case 'arr': return { k: 'call', name: maker('new', ty), args: [], line, ty };
      }
      return nil(line);
    }

    /* ---- types ---- */

    const isType = (n = 0) => {
      const t = peek(n);
      if (t.t === 'word') return t.v === 'struct' || t.v === 'enum';
      if (t.t !== 'name') return false;
      if (EXTRA.includes(t.v)) return true;
      if (find(t.v)) return false;
      return types.has(t.v) || (Object.hasOwn(BASE, t.v) && !isAt(n + 1, '(')) || (t.v === 'std' && isAt(n + 1, '::') && peek(n + 2).v === 'string');
    };

    function structure() {
      const { line } = toks[at++], tag = peek().t === 'name' ? name() : null;
      let s = tag && structs.get(tag);
      if (!s) {
        s = { k: 'struct', name: tag || 'struct', fields: null, first: new Map() };
        if (tag) { structs.set(tag, s); types.set(tag, s); }
      }
      if (!take('{')) return s;
      if (s.fields) throw new Mistake(line, `struct ${tag} staat er twee keer.`);
      const fields = new Map();
      while (!take('}')) {
        if (peek().t === 'end') throw wrong(`er ontbreekt een } van struct ${s.name}.`);
        const { ty } = base();
        do {
          const d = declarator(ty);
          if (is('(')) throw wrong('een functie in een struct kan ik niet. Zet hem erbuiten.');
          if (fields.has(d.name)) throw wrong(`${d.name} staat er twee keer.`);
          if (d.ty.k === 'void' || (d.ty.k === 'struct' && !d.ty.fields)) throw wrong(`${called(d.ty)} ken ik nog niet.`);
          fields.set(d.name, d.ty);
          if (take('=')) s.first.set(d.name, initial(d.ty));
        } while (take(','));
        need(';');
      }
      if (!fields.size) throw new Mistake(line, `struct ${s.name} is leeg.`);
      s.fields = fields;
      return s;
    }

    function enumeration() {
      at++;
      if (peek().t === 'name') types.set(name(), INT);
      if (!take('{')) return INT;
      let v = 0;
      while (!take('}')) {
        const { line } = peek(), n = name();
        if (take('=')) v = fixed(ternary(), n);
        scopes[scopes.length - 1].set(n, { ty: INT, value: num(v++, line) });
        if (!is('}')) need(',');
      }
      return INT;
    }

    function base() {
      let ty = null, still = false, fixedOne = false;
      const first = peek();
      for (;;) {
        const t = peek();
        if (t.t === 'word' && t.v === 'struct' && !ty) { ty = structure(); continue; }
        if (t.t === 'word' && t.v === 'enum' && !ty) { ty = enumeration(); continue; }
        if (t.t !== 'name') break;
        if (EXTRA.includes(t.v)) { still = still || t.v === 'static'; fixedOne = fixedOne || t.v.startsWith('const'); at++; continue; }
        if (t.v === 'std' && isAt(1, '::')) { at += 2; continue; }
        if (types.has(t.v) && !ty) { ty = types.get(t.v); at++; continue; }
        if (Object.hasOwn(BASE, t.v) && (!ty || (ty.k === 'int' && ['int', 'long', 'char', 'short', 'double'].includes(t.v)))) {
          ty = t.v === 'char' && ty ? (first.v === 'unsigned' ? U8 : INT) : ty && BASE[t.v].k === 'int' ? ty : BASE[t.v];
          at++;
          continue;
        }
        break;
      }
      if (!ty) throw wrong(`'${peek().v}' is geen soort die ik ken, zoals int of float.`);
      return { ty, still, fixedOne };
    }

    /* The stars, the name and the [ ] around it. Without a name for a cast. */
    function declarator(ty, bare) {
      let stars = 0, ref = false;
      while (is('*') || (peek().t === 'name' && peek().v === 'const')) if (toks[at++].v === '*') stars++;
      if (take('&')) ref = true;
      if (is('(') && !bare) throw wrong('een pointer naar een functie kan ik niet.');
      const { line } = peek(), n = bare ? '' : name(), dims = [];
      while (take('[')) {
        if (take(']')) { if (dims.length) throw wrong('alleen de eerste [ ] mag leeg zijn.'); dims.push(-1); continue; }
        const e = expr();
        dims.push(fixed(e, 'hoe lang de lijst is'));
        if (dims[dims.length - 1] < 1 || dims[dims.length - 1] > 4096) throw new Mistake(line, 'een lijst heeft 1 tot 4096 plekken.');
        need(']');
      }
      if (ty.k === 'char' && stars) { ty = TEXT; stars--; }
      else if (ty.k === 'char' && dims.length) { ty = dims[dims.length - 1] < 0 ? TEXT : BUF; dims.pop(); }
      if (ty.k === 'struct' && !ty.fields && !stars) throw new Mistake(line, `struct ${ty.name} ken ik niet.`);
      while (stars--) ty = { k: 'ptr', to: ty.k === 'void' ? ANY : ty };
      if (ref) {
        if (ty.k !== 'struct') throw new Mistake(line, 'een & kan hier alleen bij een struct. Geef de nieuwe waarde terug met return.');
        ty = { k: 'ptr', to: ty, ref: true };
      }
      while (dims.length) ty = { k: 'arr', of: ty, n: dims.pop() };
      return { name: n, ty, line };
    }

    /* What stands behind the = of a new name. */
    function initial(ty) {
      const { line } = peek();
      if (!is('{')) {
        if (ty.k === 'arr') throw wrong('een lijst begint met { }.');
        return conv(expr(), ty);
      }
      at++;
      if (ty.k === 'struct') {
        const list = new Map(), names = [...ty.fields.keys()];
        let i = 0;
        while (!take('}')) {
          if (take('.')) { i = names.indexOf(name()); need('='); }
          if (i < 0 || i >= names.length) throw wrong(`zoveel past er niet in ${called(ty)}.`);
          list.set(names[i], initial(ty.fields.get(names[i++])));
          if (!is('}')) need(',');
        }
        return { k: 'obj', list: names.map(f => [f, list.get(f) || ty.first.get(f) || zero(ty.fields.get(f), line)]), line, ty };
      }
      const list = [];
      const of = ty.k === 'arr' ? ty.of : ty.k === 'text' ? CHAR : ty;
      while (!take('}')) { list.push(initial(of)); if (!is('}')) need(','); }
      if (ty.k === 'text') return conv(list.length === 1 && list[0].k === 'str' ? { ...list[0], ty: TEXT } : list.reduce((a, b) => arith('+', a, b, line), str('', line)), TEXT);
      if (ty.k !== 'arr') { if (list.length > 1) throw wrong('hier past maar een waarde.'); return list[0] || zero(ty, line); }
      if (ty.n < 0) ty.n = list.length;
      if (list.length > ty.n) throw new Mistake(line, `er passen maar ${ty.n} waardes in deze lijst, maar er staan er ${list.length}.`);
      let r = { k: 'arr', list: list.slice(0, 200), line, ty };
      for (let i = 200; i < list.length; i += 200) r = helper('cat', [r, { k: 'arr', list: list.slice(i, i + 200), line, ty }], ty, line);
      return list.length < ty.n ? { k: 'call', name: maker('fill', ty), args: [r], line, ty } : r;
    }

    /* ---- calculating ---- */

    const LEVELS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '<=', '>', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];

    function binary(level) {
      if (level === LEVELS.length) return unary();
      let a = binary(level + 1);
      while (peek().t === 'mark' && LEVELS[level].includes(peek().v)) {
        const { v, line } = toks[at++];
        a = arith(v, a, binary(level + 1), line);
      }
      return a;
    }

    function ternary() {
      const a = binary(0), { line } = peek();
      if (!take('?')) return a;
      let b = expr();
      need(':');
      let c = ternary();
      const lv = b.lv || c.lv, x = b.ty, y = c.ty;
      let ty = x;
      if (x.k === 'any' || y.k === 'any') ty = ANY;
      else if (isNum(x) && isNum(y)) ty = x.k === y.k ? x : x.k === 'float' || y.k === 'float' ? FLOAT : INT;
      else if (x.k === 'text' || y.k === 'text') ty = TEXT;
      else if (isNull(b)) ty = y;
      if (ty.k !== 'struct') { b = conv(b, ty); c = conv(c, ty); } else if (!same(x, y)) throw new Mistake(line, 'voor en achter de : hoort hetzelfde soort.');
      return { k: 'if', a: conv(a, BOOL), b, c, line, ty, lv: ty.k === 'struct' && lv };
    }

    function assign(to, op, v, line) {
      if (!to.lv) throw new Mistake(line, 'hier kan ik niets in bewaren.');
      if (to.sym && to.sym.fixed) throw new Mistake(line, `${to.v} is const en kan niet veranderen.`);
      const { ty } = to;
      if (to.letter) {
        const { base: s, i } = to.letter;
        if (!s.lv) throw new Mistake(line, 'deze tekst kan niet veranderen.');
        if (s.sym && s.sym.param) throw new Mistake(line, `de letters van ${s.v} kan ik in deze functie niet veranderen. Geef de nieuwe tekst terug met return.`);
        if (!pure(s) || !pure(i)) throw new Mistake(line, 'dit is te ingewikkeld. Maak er twee regels van.');
        found.holes = true;
        const x = conv(op ? arith(op, to, v, line) : v, CHAR);
        const set = { k: 'set', to: s, op: null, value: helper('setch', [s, conv(i, INT), x], s.ty, line), line, ty: s.ty };
        return { k: 'seq', a: set, b: to, line, ty: CHAR };
      }
      if (ty.k === 'arr') throw new Mistake(line, 'een hele lijst kan niet in een keer. Doe het in een for-lus.');
      if (ty.k === 'struct') {
        if (op) throw new Mistake(line, `met ${called(ty)} kan ${op} niet.`);
        if (v.ty.k !== 'any' && !same(v.ty, ty)) conv(v, ty);
        return { k: 'call', name: maker('put', ty), args: [{ ...to }, v], line, ty };
      }
      if (!op) return { k: 'set', to, op: null, value: conv(v, ty), line, ty };
      const r = arith(op, to, v, line);
      if (ty.k === 'ptr') throw new Mistake(line, 'rekenen met een pointer kan ik niet. Gebruik lijst[i].');
      if ((ty.k === 'int' && r.ty.k !== 'any') || ty.k === 'float') {
        const x = wantNum(v, op);
        return { k: 'set', to, op, value: x, line, ty, whole: ty.k === 'int' && (x.ty.k === 'float' || op === '/'), mask: ty.mask };
      }
      if (!pure(to)) throw new Mistake(line, 'dit is te ingewikkeld. Maak er twee regels van.');
      return { k: 'set', to, op: null, value: conv(r, ty), line, ty };
    }

    const OPS = ['+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='];
    function expr() {
      const a = ternary(), { v, line, t } = peek();
      if (t === 'mark' && v === '=') {
        at++;
        if (is('{') && a.ty.k === 'struct') return assign(a, null, initial(a.ty), line);
        return assign(a, null, expr(), line);
      }
      if (t === 'mark' && OPS.includes(v)) { at++; return assign(a, v.slice(0, -1), expr(), line); }
      return a;
    }

    /* Several with , between: the last one counts */
    function commas() {
      let a = expr();
      while (is(',')) { const { line } = toks[at++], b = expr(); a = { k: 'seq', a, b, line, ty: b.ty }; }
      return a;
    }

    const size = t => ({ char: 1, bool: 1, float: 4, int: t.mask === 255 ? 1 : t.mask ? 2 : 4 }[t.k] || (t.k === 'arr' ? t.n * size(t.of) : t.k === 'struct' ? [...t.fields.values()].reduce((n, f) => n + size(f), 0) : t.buf ? 64 : 4));

    function unary() {
      const { line, v, t } = peek();
      if (t === 'word' && v === 'sizeof') {
        at++;
        const many = take('(');
        let ty;
        if (many && isType()) ty = declarator(base().ty, true).ty; else ty = (many ? expr() : unary()).ty;
        if (many) need(')');
        return num(size(ty), line);
      }
      if (t !== 'mark') return after();
      if (v === '(' && isType(1)) {
        at++;
        const { ty } = declarator(base().ty, true);
        need(')');
        if (is('{')) return initial(ty);
        const e = unary();
        if (ty.k === 'void') return e;
        return { ...conv(e, ty.k === 'arr' ? { k: 'ptr', to: ty.of } : ty), lv: false };
      }
      if (take('-')) { const a = wantNum(unary(), '-'); return a.k === 'num' ? num(-a.v || 0, line, a.ty) : { k: 'neg', a, line, ty: a.ty, cv: a.cv === undefined ? undefined : -a.cv }; }
      if (take('+')) return wantNum(unary(), '+');
      if (take('!')) return { k: 'not', a: conv(unary(), BOOL), line, ty: BOOL };
      if (take('~')) return arith('-', num(-1, line), conv(unary(), INT), line);
      if (take('++') || take('--')) return assign(unary(), v[0], num(1, line), line);
      if (take('*')) {
        const a = unary();
        if (a.ty.k === 'any') return { ...a, lv: true };
        if (a.ty.k === 'text') return letterAt(a, num(0, line), line);
        if (a.ty.k !== 'ptr' && a.ty.k !== 'arr') throw new Mistake(line, 'een * kan alleen voor een pointer.');
        const ty = a.ty.to || a.ty.of;
        return a.ty.k === 'ptr' && ty.k === 'struct' ? { ...a, ty, lv: true, sym: null } : { k: 'index', a, i: num(0, line), line, ty, lv: true };
      }
      if (take('&')) {
        const a = unary();
        if (a.ty.k === 'struct') return { ...a, ty: { k: 'ptr', to: a.ty }, lv: false };
        if (a.k === 'index' && isZero(a.i)) return { ...a.a, lv: false };
        if (a.ty.k === 'arr' || a.ty.k === 'any') return a;
        throw new Mistake(line, 'een pointer kan ik alleen naar een struct of een lijst maken. Geef een nieuwe waarde terug met return.');
      }
      return after();
    }

    function letterAt(s, i, line) {
      const n = conv(i, INT);
      const r = known.holes ? helper('ch', [s, n], CHAR, line) : i.k === 'num' ? fn('slice', [s, n, num(i.v + 1, line)], CHAR, line)
        : pure(n) ? fn('slice', [s, n, arith('+', n, num(1, line), line)], CHAR, line) : helper('ch', [s, n], CHAR, line);
      return { ...r, ty: CHAR, lv: true, letter: { base: s, i: n } };
    }

    function member(a, f, line) {
      if (a.ty.k === 'any') return { k: 'field', a, f, line, ty: ANY, lv: true };
      if (a.ty.k !== 'struct') throw new Mistake(line, `.${f} kan hier niet.`);
      if (!a.ty.fields || !a.ty.fields.has(f)) throw new Mistake(line, `${called(a.ty)} heeft geen ${f}.`);
      return { k: 'field', a, f, line, ty: a.ty.fields.get(f), lv: true };
    }

    function after() {
      let a = first();
      for (;;) {
        const { line } = peek();
        if (take('.')) {
          const f = name();
          if (a.ty.k === 'text' && is('(')) {
            if (!['length', 'size', 'c_str'].includes(f)) throw new Mistake(line, `.${f}() kan ik niet.`);
            at++;
            need(')');
            a = f === 'c_str' ? a : { k: 'len', a: conv(a, TEXT), line, ty: INT };
          } else if (a.ty.k === 'ptr') {
            if (!a.ty.ref) throw new Mistake(line, `dit is een pointer. Schrijf ->${f} en niet .${f}`);
            a = member({ ...a, ty: a.ty.to }, f, line);
          } else {
            a = member(a, f, line);
          }
        } else if (take('->')) {
          const f = name();
          if (a.ty.k === 'arr') a = { k: 'index', a, i: num(0, line), line, ty: a.ty.of };
          else if (a.ty.k === 'ptr') a = { ...a, ty: a.ty.to };
          else if (a.ty.k !== 'any') throw new Mistake(line, `dit is geen pointer. Schrijf .${f} en niet ->${f}`);
          a = member(a, f, line);
        } else if (take('[')) {
          const i = expr();
          need(']');
          if (a.ty.k === 'text') { a = letterAt(a, i, line); continue; }
          if (!['arr', 'ptr', 'any'].includes(a.ty.k)) throw new Mistake(line, 'dit is geen lijst.');
          if (i.cv !== undefined && a.ty.k === 'arr' && a.ty.n > 0 && (i.cv < 0 || i.cv >= a.ty.n)) throw new Mistake(line, `plek ${i.cv} bestaat niet: de lijst gaat van 0 tot en met ${a.ty.n - 1}.`);
          a = { k: 'index', a, i: conv(i, INT), line, ty: a.ty.of || a.ty.to || ANY, lv: true };
        } else if (is('++') || is('--')) {
          const { v } = toks[at++], one = num(1, line), set = assign(a, v[0], one, line);
          if (a.letter || !['int', 'float'].includes(a.ty.k)) return set;
          return { k: 'bin', op: v === '++' ? '-' : '+', a: set, b: one, line, post: true, ty: a.ty };
        } else {
          return a;
        }
      }
    }

    function first() {
      const t = peek(), { line } = t;
      at++;
      if (t.t === 'num') return num(t.v, line, t.whole ? INT : FLOAT);
      if (t.t === 'str') return str(t.v, line);
      if (t.t === 'chr') return str(t.v, line, CHAR);
      if (t.t === 'mark' && t.v === '(') { const a = commas(); need(')'); return a; }
      if (t.t === 'mark' && t.v === '{') throw wrong('{ } kan hier niet.', t);
      if (t.t === 'mark' && t.v === '[') throw wrong('functies met [ ] kan ik niet. Maak een gewone functie.', t);
      if (t.t !== 'name') throw wrong(null, t);
      if (t.v === 'std' && take('::')) return first();
      const s = find(t.v);
      if (is('(') && !(s && !Object.hasOwn(BOARD, t.v) && !known.fns.has(t.v) && t.v !== 'time')) return call(t.v, line);
      if (s) return s.value ? { ...s.value, line } : { k: 'name', v: s.real, line, ty: s.ty, lv: true, cv: s.cv, sym: s };
      if (t.v === 'true') return { k: 'true', line, ty: BOOL, cv: 1 };
      if (t.v === 'false') return no(line);
      if (t.v === 'NULL' || t.v === 'nullptr') return nil(line);
      if (t.v === 'W' || t.v === 'H') return num(t.v === 'W' ? 480 : 436, line);
      if (t.v === 'PI' || t.v === 'M_PI') return num(Math.PI, line, FLOAT);
      if (t.v === 'INT_MAX') return num(2000000000, line);
      if (t.v === 'INT_MIN') return num(-2000000000, line);
      if (Object.hasOwn(COLOURS, t.v)) return num(COLOURS[t.v], line);
      if (Object.hasOwn(NOT_YET, t.v)) throw new Mistake(line, NOT_YET[t.v]);
      if (['let', 'var', 'function'].includes(t.v)) throw new Mistake(line, `'${t.v}' is JavaScript. Kies bovenaan JavaScript, of schrijf het in C.`);
      if (known.fns.has(t.v) || Object.hasOwn(BOARD, t.v)) throw new Mistake(line, `${t.v} is een functie. Zet er ( ) achter.`);
      throw new Mistake(line, `ik ken '${t.v}' niet. Maak hem eerst, zoals: int ${t.v} = 0;`);
    }

    function args() {
      const list = [];
      need('(');
      while (!take(')')) { list.push(expr()); if (!is(')')) need(','); }
      return list;
    }

    /* "%d punten" with what belongs in it */
    function format(list, line, who) {
      const [f, ...rest] = list;
      if (!f || f.k !== 'str') throw new Mistake(line, `${who} begint met een tekst tussen " ".`);
      let r = str('', line), i = 0, last = 0;
      const add = x => { r = r.k === 'str' && r.v === '' ? x : { k: 'bin', op: '+', a: r, b: x, line, ty: TEXT }; };
      const re = /%([-0+ #]*)(\d*)(?:\.(\d+))?(?:hh|h|ll|l|z)?([a-zA-Z%])/g;
      for (let m; (m = re.exec(f.v));) {
        if (m.index > last) add(str(f.v.slice(last, m.index), line));
        last = re.lastIndex;
        if (m[4] === '%') { add(str('%', line)); continue; }
        if (i >= rest.length) throw new Mistake(line, `bij ${m[0]} hoort nog een waarde.`);
        const e = rest[i++];
        let x;
        if ('diu'.includes(m[4])) x = fn('String', [conv(wantNum(e, m[0]), INT)], TEXT, line);
        else if (m[4] === 'f' || m[4] === 'F' || m[4] === 'g') {
          const n = m[3] === undefined ? (m[4] === 'g' ? 3 : 6) : +m[3], v = wantNum(e, m[0]);
          x = m[4] === 'g' ? fn('String', [v], TEXT, line) : fn('toFixed', [v, num(Math.min(3, n), line)], TEXT, line);
          if (n > 3 && m[4] !== 'g') x = bin('+', x, str('0'.repeat(Math.min(6, n) - 3), line), TEXT);
        } else if (m[4] === 's') {
          if (e.ty.k !== 'text' && e.ty.k !== 'any') throw new Mistake(line, `bij %s hoort een tekst. Gebruik %d voor een getal.`);
          x = conv(e, TEXT);
        } else if (m[4] === 'c') x = conv(e, CHAR);
        else if (m[4] === 'x' || m[4] === 'X') x = helper('hex', [conv(e, INT), str(m[4] === 'x' ? '0123456789abcdef' : '0123456789ABCDEF', line)], TEXT, line);
        else throw new Mistake(line, `${m[0]} ken ik niet.`);
        if (m[2]) x = m[1].includes('-') ? helper('padr', [x, num(+m[2], line)], TEXT, line) : helper('pad', [x, num(+m[2], line), str(m[1].includes('0') && m[4] !== 's' && m[4] !== 'c' ? '0' : ' ', line)], TEXT, line);
        add(x);
      }
      if (last < f.v.length) add(str(f.v.slice(last), line));
      if (i < rest.length) throw new Mistake(line, `${who} krijgt te veel waardes. Voor elke waarde hoort een %d, %f of %s in de tekst.`);
      return r;
    }

    function call(n, line) {
      const own = found.fns.get(n) || known.fns.get(n);
      if (own) {
        const list = args();
        if (list.length !== own.params.length) throw new Mistake(line, `${n} krijgt ${own.params.length} waardes, maar er staan er ${list.length}.`);
        return { k: 'call', name: own.real, args: list.map((e, i) => conv(e, own.params[i], `waarde ${i + 1} van ${n}: `)), line, ty: own.ty };
      }
      if (Object.hasOwn(NOT_YET, n)) throw new Mistake(line, NOT_YET[n]);
      const list = args(), who = n;
      n = Object.hasOwn(SAME, n) ? SAME[n] : n;
      const many = (a, b = a) => { if (list.length < a || list.length > b) throw new Mistake(line, `${who}() krijgt ${a === b ? a : `${a} tot ${b}`} waardes, maar er staan er ${list.length}.`); };
      const T = i => conv(list[i], TEXT), I = i => conv(list[i], INT);
      const store = v => {
        const to = list[0];
        if (to.sym && to.sym.param) throw new Mistake(line, `${who} kan niet in ${to.v} schrijven, want die komt van buiten de functie. Geef de tekst terug met return.`);
        if (!to.lv || !['text', 'any'].includes(to.ty.k)) throw new Mistake(line, `${who} begint met een tekst om in te schrijven, zoals: char naam[40];`);
        return assign(to, null, v, line);
      };
      switch (n) {
        case 'random': many(0, 2); return fn(n, list.map(e => wantNum(e, n)), list.length ? INT : FLOAT, line);
        case 'rand': many(0); return fn('random', [num(32768, line)], INT, line);
        case 'srand': return num(0, line);
        case 'time': return fn(n, [], INT, line);
        case 'abs': many(1); { const a = wantNum(list[0], n); return fn(n, [a], a.ty, line); }
        case 'min': case 'max': many(2, 8); { const a = list.map(e => wantNum(e, n)); return fn(n, a, a.every(e => e.ty.k === 'int') ? INT : FLOAT, line); }
        case 'tan': case 'tanf': { many(1); const a = wantNum(list[0], n); if (!pure(a)) throw new Mistake(line, 'dit is te ingewikkeld. Maak er twee regels van.'); return bin('/', fn('sin', [a], FLOAT, line), fn('cos', [a], FLOAT, line), FLOAT); }
        case 'fmod': case 'fmodf': many(2); return bin('%', wantNum(list[0], n), wantNum(list[1], n), FLOAT);
        case 'load': {
          many(1, 2);
          const d = list[1] ? (list[1].ty.k === 'char' ? conv(list[1], TEXT) : value(list[1])) : num(0, line);
          return fn(n, [T(0), d], d.ty, line);
        }
        case 'printf': return fn('log', [who === 'puts' ? T(0) : (() => { const f = format(list, line, who); return f.k === 'str' ? { ...f, v: f.v.replace(/\n$/, '') } : f.b && f.b.k === 'str' ? { ...f, b: { ...f.b, v: f.b.v.replace(/\n$/, '') } } : f; })()], VOID, line);
        case 'sprintf': { if (list.length < 2) many(2, 20); return store(format(list.slice(who === 'snprintf' ? 2 : 1), line, who)); }
        case 'strcpy': many(2); return store(T(1));
        case 'strcat': many(2); return store(arith('+', T(0), T(1), line));
        case 'strncpy': many(3); return store(fn('slice', [T(1), num(0, line), I(2)], TEXT, line));
        case 'strlen': many(1); return { k: 'len', a: T(0), line, ty: INT };
        case 'strcmp': many(2); return helper('cmp', [T(0), T(1)], INT, line);
        case 'atoi': many(1); { const v = fn('Number', [T(0)], FLOAT, line); return who === 'atoi' ? trunc(v) : v; }
        case 'str': many(1); return fn('String', [value(list[0])], TEXT, line);
        case 'toupper': many(1); return { ...fn('toUpperCase', [conv(list[0], CHAR)], CHAR, line) };
      }
      if (!Object.hasOwn(BOARD, n)) {
        if (!sure) return { k: 'call', name: n, args: list, line, ty: ANY };
        throw new Mistake(line, `de functie ${who}() ken ik niet.`);
      }
      const [take_, ty] = BOARD[n], least = take_.split('/')[0].length, kinds = take_.replace('/', '');
      many(least, kinds.length);
      return fn(n, list.map((e, i) => {
        const w = `waarde ${i + 1} van ${who}: `;
        if (kinds[i] === 'n') return conv(value(e), FLOAT, w).k ? wantNum(e, n) : e;
        if (kinds[i] === 's') return conv(e, TEXT, w);
        if (kinds[i] === 'c' && e.ty.k !== 'text') return conv(value(e), INT, w);
        if (kinds[i] === 'l') { if (!['arr', 'ptr', 'any'].includes(e.ty.k)) throw new Mistake(line, `${w}hier hoort een lijst met teksten, zoals: const char *plaatje[] = { "..rr..", ".rrrr." };`); return e; }
        if (e.ty.k === 'text') return conv(e, TEXT);
        if (e.ty.k === 'char') return conv(e, TEXT);
        if (e.ty.k !== 'any' && !isNum(e.ty)) throw new Mistake(line, `${w}${called(e.ty)} kan ik niet laten zien.`);
        return value(e);
      }), ty, line);
    }

    /* ---- sentences ---- */

    function declare(top) {
      const { line } = peek(), { ty, still, fixedOne } = base(), list = [];
      if (take(';')) return { k: 'block', list: [], line };
      do {
        const d = declarator(ty);
        if (is('(')) throw wrong(top ? null : 'een functie kan niet binnen een andere functie staan.');
        if (d.ty.k === 'void') throw new Mistake(d.line, 'void is niets. Kies int, float of iets anders.');
        if (d.ty.k === 'struct' && !d.ty.fields) throw new Mistake(d.line, `struct ${d.ty.name} ken ik niet.`);
        const hidden = still && !top, sym = { ty: d.ty, real: hidden ? `${d.name}$${++statics}` : d.name };
        let v = null;
        if (is('=')) { at++; v = initial(d.ty); } else if (is('{') && d.ty.k !== 'char') v = initial(d.ty);
        if (d.ty.k === 'arr' && d.ty.n < 0) throw new Mistake(d.line, `hoe lang is de lijst? Schrijf bijvoorbeeld ${d.name}[10].`);
        v = v || zero(d.ty, d.line);
        if (fixedOne && d.ty.k !== 'ptr' && d.ty.k !== 'text') { sym.fixed = true; if (v.cv !== undefined) sym.cv = v.cv; }
        if (scopes[scopes.length - 1].has(d.name)) throw new Mistake(d.line, `${d.name} staat er twee keer.`);
        scopes[scopes.length - 1].set(d.name, sym);
        if (hidden) main.push({ k: 'let', list: [[sym.real, v]], line: d.line }); else list.push([sym.real, v]);
      } while (take(','));
      need(';');
      return list.length ? { k: 'let', list, line } : { k: 'block', list: [], line };
    }

    const body = () => inside(() => (is('{') ? stat() : { k: 'block', list: [stat()], line: peek().line }));
    const test = () => { need('('); const a = conv(commas(), BOOL); need(')'); return a; };

    function stat() {
      const { line, t, v } = peek();
      if (t === 'end') throw wrong('er ontbreekt een } aan het einde.');
      if (take('{')) return inside(() => {
        const list = [];
        while (!take('}')) list.push(stat());
        return { k: 'block', list, line };
      });
      if (take(';')) return { k: 'block', list: [], line };
      if (t === 'word') switch (v) {
        case 'if': {
          at++;
          const a = test(), b = body();
          return { k: 'when', a, b, c: take('else') ? body() : null, line };
        }
        case 'while': { at++; const a = test(); return { k: 'loop', a, body: body(), line }; }
        case 'do': {
          at++;
          const b = body();
          if (!take('while')) throw wrong('na do { } hoort while ( ).');
          const a = test();
          need(';');
          return { k: 'until', a, body: b, line };
        }
        case 'for': {
          at++;
          need('(');
          return inside(() => {
            let init = null;
            if (isType()) init = declare(false); else { if (!is(';')) init = { k: 'do', a: commas(), line }; need(';'); }
            const a = is(';') ? null : conv(commas(), BOOL);
            need(';');
            const next = is(')') ? [] : [commas()];
            need(')');
            return { k: 'loop', init, a, next, body: body(), line };
          });
        }
        case 'switch': {
          at++;
          need('(');
          const a = commas();
          need(')');
          need('{');
          const kind = a.ty.k === 'char' ? CHAR : INT, list = [], seen = new Set();
          inside(() => {
            while (!take('}')) {
              const c = peek();
              if (c.t === 'end') throw wrong('er ontbreekt een } van switch.');
              if (take('case') || take('default')) {
                let x = null;
                if (c.v === 'case') { x = ternary(); const n = fixed(x, 'achter case'); x = conv(num(n, c.line), kind); }
                const key = x ? x.v : 'default';
                if (seen.has(key)) throw new Mistake(c.line, 'deze case staat er twee keer.');
                seen.add(key);
                need(':');
                list.push({ k: 'case', v: x, line: c.line });
              } else {
                if (!list.length) throw wrong('in switch hoort eerst case.');
                list.push(stat());
              }
            }
          });
          return { k: 'switch', a: conv(a, kind), list, line };
        }
        case 'return': {
          at++;
          const a = is(';') ? null : commas();
          need(';');
          if (a && inFn.ty.k === 'void') throw new Mistake(line, `${inFn.name} is void en geeft niets terug.`);
          if (!a && inFn.ty.k !== 'void') throw new Mistake(line, `${inFn.name} moet iets teruggeven.`);
          return { k: 'return', a: a && conv(a, inFn.ty), line };
        }
        case 'break': case 'continue': at++; need(';'); return { k: v, line };
        case 'typedef': case 'case': case 'default': case 'else': throw wrong();
      }
      if (isType()) return declare(false);
      if (t === 'name' && Object.hasOwn(NOT_YET, v) && !find(v)) throw wrong(NOT_YET[v]);
      if (t === 'name' && peek(1).t === 'name' && !['let', 'var', 'function'].includes(v)) throw wrong(`'${v}' is geen soort die ik ken, zoals int of float.`);
      const a = commas();
      need(';');
      return { k: 'do', a, line };
    }

    /* A function, or only its first line */
    function func(ty, n, line) {
      const params = [], names = [];
      need('(');
      if (peek().v === 'void' && isAt(1, ')')) at++;
      while (!take(')')) {
        const p = base();
        let bare = false;
        for (let i = 0; !bare && i < 4; i++) { if (peek(i).t === 'name' && peek(i).v !== 'const') break; if (isAt(i, ',') || isAt(i, ')')) bare = true; }
        const d = declarator(p.ty, bare);
        if (d.ty.k === 'struct' && !d.ty.fields) throw wrong(`struct ${d.ty.name} ken ik niet.`);
        params.push(d.ty.k === 'arr' ? { k: 'ptr', to: d.ty.of } : d.ty);
        names.push(d.name);
        if (!is(')')) need(',');
      }
      const taken = Object.hasOwn(L.FN, n) || ['parseInt', 'parseFloat', 'toString', 'hypot'].includes(n);
      const f = { name: n, real: taken ? n + '$' : n, ty, params };
      const old = found.fns.get(n);
      if (old && (old.params.length !== params.length || old.params.some((p, i) => !same(p, params[i])))) throw new Mistake(line, `${n} staat er twee keer, met andere waardes.`);
      if (!old) found.fns.set(n, f);
      if (take(';')) return;
      if (old && old.done) throw new Mistake(line, `de functie ${n} staat er twee keer.`);
      found.fns.get(n).done = true;
      if (!is('{')) need('{');
      if (names.includes('')) throw new Mistake(line, `geef de waardes van ${n} een naam.`);
      inFn = f;
      const b = inside(() => {
        names.forEach((p, i) => scopes[scopes.length - 1].set(p, { ty: params[i], real: p, param: true }));
        return stat();
      });
      if (ty.k !== 'void') b.list.push({ k: 'return', a: ty.k === 'struct' ? nil(line) : zero(ty, line), line: b.line });
      functions.push({ name: f.real, params: names, body: b, line });
      inFn = null;
    }

    while (peek().t !== 'end') {
      const { line, v } = peek();
      if (take(';')) continue;
      if (v === 'using' && peek().t === 'name') { while (!take(';')) { if (peek().t === 'end') need(';'); at++; } continue; }
      if (take('typedef')) {
        const { ty } = base(), d = declarator(ty);
        if (d.ty.k === 'struct' && d.ty.name === 'struct') d.ty.name = d.name;
        types.set(d.name, d.ty);
        need(';');
        continue;
      }
      if (!isType()) {
        if (peek().t === 'name' && Object.hasOwn(NOT_YET, v)) throw wrong(NOT_YET[v]);
        if (['let', 'var', 'function'].includes(v)) throw wrong(`'${v}' is JavaScript. Kies JavaScript, of schrijf het in C.`);
        if (peek().t === 'name' && peek(1).t === 'name') throw wrong(`'${v}' is geen soort die ik ken, zoals int of float.`);
        if (v === '}') throw wrong('hier staat een } te veel.');
        if (v === 'std' && isAt(1, '::') && Object.hasOwn(NOT_YET, peek(2).v)) throw wrong(NOT_YET[peek(2).v]);
        throw wrong('dit moet in een functie staan, zoals void draw() { }.');
      }
      /* is it a function? */
      const back = at, { ty } = base();
      if (peek().t !== 'mark' || !is(';')) {
        let n = 0;
        while (isAt(n, '*') || peek(n).v === 'const') n++;
        if (peek(n).t === 'name' && isAt(n + 1, '(')) {
          let r = ty;
          while (n--) if (toks[at++].v === '*') r = r.k === 'char' ? TEXT : { k: 'ptr', to: r };
          const { line: l } = peek(), nm = name();
          func(r, nm, l);
          continue;
        }
      }
      if (toks.slice(back, at).some(t => t.t === 'mark' && t.v === '{')) {      /* struct Bal { ... } bal; has been read already */
        if (take(';')) continue;
        toks.splice(back, at - back, { t: 'name', v: ' type', line });
        types.set(' type', ty);
      }
      at = back;
      main.push(declare(true));
    }
    if (found.fns.has('main')) {
      if (!found.fns.get('main').done) found.fns.delete('main');
      else main.push({ k: 'do', a: { k: 'call', name: 'main', args: found.fns.get('main').params.map(() => nil(1)), line: 1 }, line: 1 });
    }
    const real = e => { if (e && typeof e === 'object') { if (e.k === 'str' && e.v === 'HOLE') e.v = HOLE; if (e.k === 'str' && e.v === 'ASCII') e.v = ASCII; Object.values(e).forEach(real); } };
    const helpers = [...help].flatMap(h => L.parse(HELP[h]).functions);
    real(helpers);
    return { main: main.filter(s => s.k !== 'block' || s.list.length), functions: [...functions, ...helpers], found };
  }

  function parse(src) {
    const { found } = read(src, { fns: new Map(), holes: false }, false);
    const known = { fns: found.fns, holes: found.holes };
    return read(src, known, true);
  }

  /* Which of the two languages is this? null if you cannot tell. */
  function looksLikeC(text) {
    const t = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').replace(/"(\\.|[^"\n])*"/g, '""');
    if (/^\s*#\s*(include|define)\b/m.test(t) || /^\s*((static|const|unsigned)\s+)*(void|int|float|double|bool|char|struct\s+\w+|typedef)\b[\s*]*\w*\s*[({=;[]/m.test(t)) return true;
    if (/\b(let|function)\s+\w/.test(t)) return false;
    return null;
  }

  return { parse, looksLikeC };
})();
if (typeof module !== 'undefined') module.exports = LangC;
