/* The little language for your own apps: a piece of JavaScript. compile() makes the file that the player on the board runs
 * (apps/eigen/main/vm.c); Vm runs the same file here, so the preview does what the board will do. */
'use strict';

const Lang = (() => {
  const OP = {};
  ['NUM', 'CONST', 'NULL', 'TRUE', 'FALSE', 'GETL', 'SETL', 'GETG', 'SETG', 'DUP', 'DUP2', 'POP', 'ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'AND', 'OR',
    'XOR', 'SHL', 'SHR', 'NEG', 'NOT', 'EQ', 'NE', 'LT', 'LE', 'GT', 'GE', 'JMP', 'JF', 'JFK', 'JTK', 'CALL', 'FN', 'RET', 'ARR', 'OBJ', 'GETI', 'SETI',
    'GETF', 'SETF', 'LEN'].forEach((n, i) => { OP[n] = i; });

  /* name: [number, fewest, most values]. The numbers are the same in vm.c. */
  const FN = {
    random: [1, 0, 2], floor: [2, 1, 1], ceil: [3, 1, 1], round: [4, 1, 1], abs: [5, 1, 1], sqrt: [6, 1, 1], sin: [7, 1, 1], cos: [8, 1, 1],
    atan2: [9, 2, 2], min: [10, 1, 8], max: [11, 1, 8], pow: [12, 2, 2], time: [13, 0, 0], hour: [14, 0, 0], minute: [15, 0, 0], second: [16, 0, 0],
    day: [17, 0, 0], month: [18, 0, 0], year: [19, 0, 0], weekday: [20, 0, 0], tiltX: [21, 0, 0], tiltY: [22, 0, 0], clear: [23, 1, 1],
    rect: [24, 5, 6], circle: [25, 4, 4], line: [26, 5, 6], text: [27, 3, 6], textWidth: [28, 1, 2], rgb: [29, 3, 3], save: [30, 2, 2], load: [31, 1, 2],
    push: [32, 2, 2], pop: [33, 1, 1], shift: [34, 1, 1], removeAt: [35, 2, 2], splice: [36, 2, 3], indexOf: [37, 2, 2], includes: [38, 2, 2],
    join: [39, 1, 2], String: [40, 1, 1], Number: [41, 1, 1], toFixed: [42, 1, 2], log: [43, 1, 1], ring: [44, 5, 5], pixels: [45, 4, 4], sign: [46, 1, 1],
    dist: [47, 4, 4], slice: [48, 2, 3], toUpperCase: [49, 1, 1],
  };
  const ALIAS = { parseInt: 'Number', parseFloat: 'Number', toString: 'String', hypot: null };
  const METHODS = ['push', 'pop', 'shift', 'removeAt', 'splice', 'indexOf', 'includes', 'join', 'toFixed', 'slice', 'toString', 'toUpperCase'];
  const MATH = ['random', 'floor', 'ceil', 'round', 'abs', 'sqrt', 'sin', 'cos', 'atan2', 'min', 'max', 'pow', 'sign'];
  const HANDLERS = { setup: 0, draw: 0, touch: 2, move: 2, release: 2 };
  const WORDS = ['let', 'const', 'var', 'function', 'if', 'else', 'while', 'for', 'of', 'return', 'break', 'continue', 'true', 'false', 'null', 'undefined'];
  const NOT_YET = ['class', 'new', 'this', 'switch', 'case', 'do', 'try', 'catch', 'throw', 'async', 'await', 'import', 'export', 'typeof', 'delete', 'in', 'instanceof'];

  class Mistake extends Error {
    constructor(line, text) { super(`Regel ${line}: ${text}`); this.line = line; }
  }

  /* The board has letters without accents and one byte per letter. */
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/€/g, 'EUR')
    .replace(/…/g, '...').replace(/[^\n\x20-\x7e°]/gu, '');

  /* ---- words ---- */

  function lex(src, line = 1) {
    const out = [];
    const marks = ['===', '!==', '**=', '...', '=>', '==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '%=', '<<', '>>', '**'];
    let i = 0;
    const add = (t, v) => out.push({ t, v, line });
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
      let m = /^(0x[0-9a-f]+|\d+\.?\d*(e[+-]?\d+)?|\.\d+)/i.exec(src.slice(i, i + 40));
      if (m) { add('num', Number(m[0])); i += m[0].length; continue; }
      m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i, i + 80));
      if (m) { add(WORDS.includes(m[0]) || NOT_YET.includes(m[0]) ? 'word' : 'name', m[0]); i += m[0].length; continue; }
      if (c === '"' || c === "'" || c === '`') {
        const start = line, parts = [];
        let s = '';
        for (i++; ; i++) {
          if (i >= src.length || (src[i] === '\n' && c !== '`')) throw new Mistake(start, `de tekst is niet afgemaakt. Er ontbreekt een ${c}`);
          if (src[i] === c) break;
          if (src[i] === '\n') line++;
          if (src[i] === '\\') {
            i++;
            const e = { n: '\n', t: ' ', '\n': '' }[src[i]];
            s += e === undefined ? src[i] : e;
          } else if (c === '`' && src.startsWith('${', i)) {
            let deep = 1, end = i + 2;
            for (; end < src.length && deep; end++) deep += src[end] === '{' ? 1 : src[end] === '}' ? -1 : 0;
            if (deep) throw new Mistake(line, 'er ontbreekt een } in de tekst.');
            parts.push(s, lex(src.slice(i + 2, end - 1), line));
            s = '';
            i = end - 1;
          } else {
            s += src[i];
          }
        }
        i++;
        if (!parts.length) { add('str', plain(s)); continue; }
        parts.push(s);
        add('mark', '(');
        parts.forEach((p, n) => {
          if (n) add('mark', '+');
          if (typeof p === 'string') add('str', plain(p));
          else { add('mark', '('); out.push(...p); add('mark', ')'); }
        });
        add('mark', ')');
        continue;
      }
      const mark = marks.find(x => src.startsWith(x, i)) || ('+-*/%=<>!(){}[];,.?:&|^'.includes(c) ? c : null);
      if (!mark) throw new Mistake(line, `het teken ${c} ken ik niet.`);
      add('mark', mark);
      i += mark.length;
    }
    return out;
  }

  /* ---- sentences ---- */

  function parse(src) {
    const toks = lex(src);
    const last = toks.length ? toks[toks.length - 1].line : 1;
    const END = { t: 'end', v: 'het einde', line: last };
    let at = 0;
    const peek = (n = 0) => toks[at + n] || END;
    const is = v => { const p = peek(); return p.v === v && (p.t === 'mark' || p.t === 'word'); };
    const take = v => (is(v) ? toks[at++] : null);
    const wrong = (what, t = peek()) => new Mistake(t.line, what || `ik snap '${t.v}' hier niet.`);
    const need = (v, why) => take(v) || (() => { throw wrong(why || (peek().t === 'end' ? `er ontbreekt een ${v} aan het einde.` : `ik verwacht hier ${v} maar er staat '${peek().v}'.`)); })();
    const name = () => { if (peek().t !== 'name') throw wrong(`ik verwacht hier een naam maar er staat '${peek().v}'.`); return toks[at++].v; };

    const LEVELS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!=', '===', '!=='], ['<', '<=', '>', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];

    function binary(level) {
      if (level === LEVELS.length) return unary();
      let a = binary(level + 1);
      while (peek().t === 'mark' && LEVELS[level].includes(peek().v)) {
        const { v, line } = toks[at++];
        a = { k: v === '||' || v === '&&' ? 'logic' : 'bin', op: v, a, b: binary(level + 1), line };
      }
      return a;
    }

    function unary() {
      const { line, v } = peek();
      if (take('-')) { const a = unary(); return a.k === 'num' ? { ...a, v: -a.v } : { k: 'neg', a, line }; }
      if (take('+')) return { k: 'fn', name: 'Number', args: [unary()], line };
      if (take('!')) return { k: 'not', a: unary(), line };
      if (take('++') || take('--')) return assign(unary(), v[0], { k: 'num', v: 1, line }, line);
      let a = after();
      if (take('**')) a = { k: 'fn', name: 'pow', args: [a, unary()], line };
      return a;
    }

    function args() {
      const list = [];
      while (!take(')')) { list.push(expr()); if (!is(')')) need(','); }
      return list;
    }

    function after() {
      let a = first();
      for (;;) {
        const { line } = peek();
        if (take('.')) {
          const t = toks[at++] || END, f = t.v;
          if (t.t !== 'name' && t.t !== 'word') throw wrong(null, t);
          if (a.k === 'name' && a.v === 'Math') {
            if (f === 'PI') { a = { k: 'num', v: Math.PI, line }; continue; }
            if (!MATH.includes(f)) throw new Mistake(line, `Math.${f} kan hier niet.`);
            need('(');
            a = { k: 'fn', name: f, args: args(), line };
          } else if (a.k === 'name' && a.v === 'console') {
            need('(');
            a = { k: 'fn', name: 'log', args: args().slice(0, 1), line };
          } else if (take('(')) {
            if (!METHODS.includes(f)) throw new Mistake(line, `.${f}() kan hier niet. Gebruik een gewone for-lus.`);
            a = { k: 'fn', name: f, args: [a, ...args()], line };
          } else {
            a = f === 'length' ? { k: 'len', a, line } : { k: 'field', a, f, line };
          }
        } else if (take('[')) {
          const i = expr();
          need(']');
          a = { k: 'index', a, i, line };
        } else if (is('(')) {
          if (a.k !== 'name') throw wrong();
          at++;
          a = { k: 'call', name: a.v, args: args(), line };
        } else if (take('++')) {
          return { k: 'bin', op: '-', a: assign(a, '+', { k: 'num', v: 1, line }, line), b: { k: 'num', v: 1, line }, line, post: true };
        } else if (take('--')) {
          return { k: 'bin', op: '+', a: assign(a, '-', { k: 'num', v: 1, line }, line), b: { k: 'num', v: 1, line }, line, post: true };
        } else {
          return a;
        }
      }
    }

    function first() {
      const t = peek(), { line } = t;
      at++;
      if (t.t === 'num') return { k: 'num', v: t.v, line };
      if (t.t === 'str') return { k: 'str', v: t.v, line };
      if (t.t === 'name') {
        if (is('=>')) throw new Mistake(line, 'functies met => kan ik niet. Schrijf: function naam() { ... }');
        return { k: 'name', v: t.v, line };
      }
      if (t.t === 'word') {
        if (t.v === 'true' || t.v === 'false') return { k: t.v, line };
        if (t.v === 'null' || t.v === 'undefined') return { k: 'null', line };
        if (t.v === 'function') throw new Mistake(line, 'een functie moet los staan, met een eigen naam.');
        if (NOT_YET.includes(t.v)) throw new Mistake(line, `'${t.v}' kan ik niet.`);
      }
      if (t.t === 'mark') {
        if (t.v === '(') {
          const a = expr();
          need(')');
          if (is('=>')) throw new Mistake(line, 'functies met => kan ik niet. Schrijf: function naam() { ... }');
          return a;
        }
        if (t.v === '[') {
          const list = [];
          while (!take(']')) { list.push(expr()); if (!is(']')) need(','); }
          return { k: 'arr', list, line };
        }
        if (t.v === '{') {
          const list = [];
          while (!take('}')) {
            const f = toks[at++] || END;
            if (f.t === 'mark' || f.t === 'end') throw wrong(null, f);
            list.push([String(f.v), take(':') ? expr() : { k: 'name', v: f.v, line: f.line }]);
            if (!is('}')) need(',');
          }
          return { k: 'obj', list, line };
        }
      }
      throw wrong(null, t);
    }

    function assign(to, op, value, line) {
      if (!['name', 'field', 'index'].includes(to.k)) throw new Mistake(line, 'hier kan ik niets in bewaren.');
      return { k: 'set', to, op, value, line };
    }

    function expr() {
      const a = binary(0);
      const { v, line, t } = peek();
      if (t === 'mark') {
        if (take('?')) {
          const b = expr();
          need(':');
          return { k: 'if', a, b, c: expr(), line };
        }
        if (take('=')) return assign(a, null, expr(), line);
        if (['+=', '-=', '*=', '/=', '%='].includes(v)) { at++; return assign(a, v[0], expr(), line); }
      }
      return a;
    }

    function let_() {
      const { line } = toks[at++], list = [];
      do {
        const n = name();
        list.push([n, take('=') ? expr() : { k: 'null', line }]);
      } while (take(','));
      return { k: 'let', list, line };
    }

    const isLet = () => is('let') || is('const') || is('var');

    function body() { return is('{') ? stat() : { k: 'block', list: [stat()], line: peek().line }; }

    function stat() {
      const { line, t, v } = peek();
      if (t === 'end') throw wrong('er ontbreekt een } aan het einde.');
      if (take('{')) {
        const list = [];
        while (!take('}')) list.push(stat());
        return { k: 'block', list, line };
      }
      if (take(';')) return { k: 'block', list: [], line };
      if (isLet()) { const l = let_(); take(';'); return l; }
      if (take('if')) {
        need('(');
        const a = expr();
        need(')');
        const b = body();
        return { k: 'when', a, b, c: take('else') ? body() : null, line };
      }
      if (take('while')) {
        need('(');
        const a = expr();
        need(')');
        return { k: 'loop', a, body: body(), line };
      }
      if (take('for')) {
        need('(');
        if (isLet() && peek(1).t === 'name' && peek(2).v === 'of') {
          at++;
          const n = name();
          at++;
          const list = expr();
          need(')');
          return { k: 'each', name: n, list, body: body(), line };
        }
        const init = is(';') ? null : isLet() ? let_() : { k: 'do', a: expr(), line };
        need(';');
        const a = is(';') ? null : expr();
        need(';');
        const next = [];
        while (!is(')')) { next.push(expr()); if (!is(')')) need(','); }
        need(')');
        return { k: 'loop', init, a, next, body: body(), line };
      }
      if (take('return')) {
        const a = is(';') || is('}') || peek().line !== line ? null : expr();
        take(';');
        return { k: 'return', a, line };
      }
      if (take('break') || take('continue')) { take(';'); return { k: v, line }; }
      if (is('function')) throw wrong('een functie kan niet binnen iets anders staan.');
      const a = expr();
      take(';');
      return { k: 'do', a, line };
    }

    const main = [], functions = [];
    while (peek().t !== 'end') {
      const { line } = peek();
      if (take('function')) {
        const n = name(), params = [];
        need('(');
        while (!take(')')) { params.push(name()); if (!is(')')) need(','); }
        if (!is('{')) need('{');
        functions.push({ name: n, params, body: stat(), line });
      } else {
        main.push(stat());
      }
    }
    return { main, functions };
  }

  /* ---- the file for the board ---- */

  /* read: which language it is written in (this one, or that of c.js) */
  function compile(src, read = parse) {
    const { main, functions } = read(src);
    const code = [], consts = [], constAt = new Map(), lines = [], globals = new Map(), fns = new Map();
    const table = [{ name: '', params: [], body: { k: 'block', list: main, line: 1 }, line: 1, top: true }, ...functions];
    let scope, count, most, loops, line = 1;

    for (const f of functions) {
      if (fns.has(f.name)) throw new Mistake(f.line, `de functie ${f.name} staat er twee keer.`);
      if (FN[f.name]) throw new Mistake(f.line, `${f.name} bestaat al. Kies een andere naam voor je functie.`);
      if (f.name in HANDLERS && f.params.length > HANDLERS[f.name]) throw new Mistake(f.line, `${f.name} krijgt niet zoveel waardes.`);
      fns.set(f.name, table.indexOf(f));
    }
    for (const s of main) if (s.k === 'let') for (const [n] of s.list) {
      if (globals.has(n)) throw new Mistake(s.line, `${n} staat er twee keer.`);
      if (fns.has(n)) throw new Mistake(s.line, `${n} is al een functie.`);
      globals.set(n, globals.size);
    }

    const op = (name, wide) => {
      if (lines.length === 0 || lines[lines.length - 1][1] !== line) lines.push([code.length, line]);
      code.push(OP[name]);
      if (wide !== undefined) code.push(wide & 255, wide >> 8 & 255);
    };
    const jump = name => { op(name, 0); return code.length - 2; };
    const land = (at, to = code.length) => { code[at] = to & 255; code[at + 1] = to >> 8; };
    const constant = v => {
      const key = typeof v + v;
      if (!constAt.has(key)) { constAt.set(key, consts.length); consts.push(v); }
      return constAt.get(key);
    };
    const local = n => {
      if (scope[scope.length - 1].has(n)) throw new Mistake(line, `${n} staat er twee keer.`);
      scope[scope.length - 1].set(n, count++);
      most = Math.max(most, count);
      if (count > 200) throw new Mistake(line, 'te veel namen in een functie.');
      return count - 1;
    };
    const find = n => { for (let i = scope.length; i--;) if (scope[i].has(n)) return scope[i].get(n); return -1; };
    const access = (get, n) => {
      const l = find(n);
      if (l >= 0) return op(get ? 'GETL' : 'SETL', l);
      if (globals.has(n)) return op(get ? 'GETG' : 'SETG', globals.get(n));
      if (get && n === 'W') return op('NUM', 480);
      if (get && n === 'H') return op('NUM', 436);
      throw new Mistake(line, fns.has(n) || FN[n] ? `${n} is een functie. Zet er ( ) achter.` : `ik ken '${n}' niet. Maak hem eerst met let ${n} = ...`);
    };
    const inside = f => { const c = count; scope.push(new Map()); f(); scope.pop(); count = c; };

    const BIN = { '+': 'ADD', '-': 'SUB', '*': 'MUL', '/': 'DIV', '%': 'MOD', '&': 'AND', '|': 'OR', '^': 'XOR', '<<': 'SHL', '>>': 'SHR', '==': 'EQ', '===': 'EQ', '!=': 'NE', '!==': 'NE', '<': 'LT', '<=': 'LE', '>': 'GT', '>=': 'GE' };

    /* C only: what goes into an int loses the part behind the point */
    const whole = e => {
      if (e.whole) { op('NUM', 0); op('OR'); }
      if (e.mask && e.op) { op('NUM', e.mask); op('AND'); }
    };

    function gen(e) {
      line = e.line;
      switch (e.k) {
        case 'num':
          if (Number.isInteger(e.v) && Math.abs(e.v) < 32768 && !Object.is(e.v, -0)) op('NUM', e.v & 65535);
          else op('CONST', constant(e.v));
          break;
        case 'str': op('CONST', constant(e.v)); break;
        case 'true': op('TRUE'); break;
        case 'false': op('FALSE'); break;
        case 'null': op('NULL'); break;
        case 'name': access(true, e.v); break;
        case 'neg': gen(e.a); line = e.line; op('NEG'); break;
        case 'not': gen(e.a); op('NOT'); break;
        case 'bin': gen(e.a); gen(e.b); line = e.line; op(BIN[e.op]); break;
        case 'logic': { gen(e.a); const j = jump(e.op === '&&' ? 'JFK' : 'JTK'); gen(e.b); land(j); break; }
        case 'if': { gen(e.a); const no = jump('JF'); gen(e.b); const end = jump('JMP'); land(no); gen(e.c); land(end); break; }
        case 'arr':
          if (e.list.length > 200) throw new Mistake(e.line, 'deze lijst is te lang (hoogstens 200). Maak hem met push.');
          e.list.forEach(gen);
          op('ARR', e.list.length);
          break;
        case 'obj':
          for (const [f, v] of e.list) { op('CONST', constant(plain(f))); gen(v); }
          op('OBJ', e.list.length);
          break;
        case 'seq': gen(e.a); op('POP'); gen(e.b); break;
        case 'len': gen(e.a); line = e.line; op('LEN'); break;
        case 'field': gen(e.a); line = e.line; op('GETF', constant(plain(e.f))); break;
        case 'index': gen(e.a); gen(e.i); line = e.line; op('GETI'); break;
        case 'set': {
          const { to } = e;
          if (to.k === 'name') {
            if (e.op) gen(to);
            gen(e.value);
            line = e.line;
            if (e.op) op(BIN[e.op]);
            whole(e);
            access(false, to.v);
          } else {
            gen(to.a);
            if (to.k === 'index') gen(to.i);
            line = e.line;
            if (e.op) {
              op(to.k === 'index' ? 'DUP2' : 'DUP');
              if (to.k === 'index') op('GETI'); else op('GETF', constant(plain(to.f)));
            }
            gen(e.value);
            line = e.line;
            if (e.op) op(BIN[e.op]);
            whole(e);
            if (to.k === 'index') op('SETI'); else op('SETF', constant(plain(to.f)));
          }
          break;
        }
        case 'call':
          if (fns.has(e.name)) {
            const f = table[fns.get(e.name)];
            if (e.args.length > f.params.length) throw new Mistake(e.line, `${e.name} krijgt te veel waardes.`);
            e.args.forEach(gen);
            line = e.line;
            for (let i = e.args.length; i < f.params.length; i++) op('NULL');
            op('CALL', fns.get(e.name));
            break;
          }
          fn(e.name, e.args, e.line);
          break;
        case 'fn': fn(e.name, e.args, e.line); break;
      }
    }

    function fn(name, args, at) {
      const n = Object.hasOwn(ALIAS, name) && ALIAS[name] ? ALIAS[name] : name;
      if (!Object.hasOwn(FN, n)) throw new Mistake(at, `de functie ${name}() ken ik niet.`);
      const [id, least, top] = FN[n];
      if (name === 'parseInt') args = args.slice(0, 1);
      if (args.length < least || args.length > top) throw new Mistake(at, `${name}() krijgt ${least === top ? least : `${least} tot ${top}`} waardes, maar er staan er ${args.length}.`);
      args.forEach(gen);
      line = at;
      op('FN', id | args.length << 8);
      if (name === 'parseInt') op('FN', FN.floor[0] | 1 << 8);
    }

    function run(s) {
      line = s.line;
      switch (s.k) {
        case 'block': inside(() => s.list.forEach(run)); break;
        case 'do': {
          let a = s.a;
          for (; a.k === 'seq'; a = a.b) {
            run({ k: 'do', a: a.a, line: s.line });
            if (a.a.k === 'set' && a.b.letter) return;         /* only the new letter: nobody asks for it */
          }
          if (a.post) a = a.a;
          gen(a);
          op('POP');
          break;
        }
        case 'let':
          for (const [n, v] of s.list) {
            gen(v);
            line = s.line;
            if (s.top) op('SETG', globals.get(n)); else op('SETL', local(n));
            op('POP');
          }
          break;
        case 'when': {
          gen(s.a);
          const no = jump('JF');
          run(s.b);
          if (s.c) { const end = jump('JMP'); land(no); run(s.c); land(end); } else land(no);
          break;
        }
        case 'loop': inside(() => {
          if (s.init) run(s.init);
          const start = code.length;
          let out = -1;
          if (s.a) { gen(s.a); out = jump('JF'); }
          loops.push({ brk: [], cont: [] });
          run(s.body);
          const l = loops.pop();
          l.cont.forEach(j => land(j));
          for (const n of s.next || []) run({ k: 'do', a: n, line: n.line });
          line = s.line;
          op('JMP', start);
          if (out >= 0) land(out);
          l.brk.forEach(j => land(j));
        }); break;
        case 'each': inside(() => {
          gen(s.list);
          const list = local(' list'), i = local(' i'), item = local(s.name);
          op('SETL', list); op('POP');
          op('NUM', 0); op('SETL', i); op('POP');
          const start = code.length;
          op('GETL', i); op('GETL', list); op('LEN'); op('LT');
          const out = jump('JF');
          op('GETL', list); op('GETL', i); op('GETI'); op('SETL', item); op('POP');
          loops.push({ brk: [], cont: [] });
          run(s.body);
          const l = loops.pop();
          l.cont.forEach(j => land(j));
          line = s.line;
          op('GETL', i); op('NUM', 1); op('ADD'); op('SETL', i); op('POP');
          op('JMP', start);
          land(out);
          l.brk.forEach(j => land(j));
        }); break;
        case 'until': {
          const start = code.length;
          loops.push({ brk: [], cont: [] });
          run(s.body);
          const l = loops.pop();
          l.cont.forEach(j => land(j));
          gen(s.a);
          const out = jump('JF');
          op('JMP', start);
          land(out);
          l.brk.forEach(j => land(j));
          break;
        }
        case 'switch': inside(() => {
          gen(s.a);
          const v = local(' v');
          op('SETL', v); op('POP');
          const to = new Map();
          for (const c of s.list) if (c.k === 'case' && c.v) {
            op('GETL', v); gen(c.v); op('EQ');
            const no = jump('JF');
            to.set(c, jump('JMP'));
            land(no);
          }
          const other = jump('JMP');
          let any = false;
          loops.push({ brk: [], cont: null });
          for (const c of s.list) {
            if (c.k !== 'case') run(c);
            else if (c.v) land(to.get(c));
            else { land(other); any = true; }
          }
          if (!any) land(other);
          loops.pop().brk.forEach(j => land(j));
        }); break;
        case 'return': if (s.a) gen(s.a); else op('NULL'); op('RET'); break;
        case 'break': case 'continue':
        {
          const l = loops.filter(x => s.k === 'break' || x.cont).pop();
          if (!l) throw new Mistake(s.line, `${s.k} kan alleen in een lus.`);
          l[s.k === 'break' ? 'brk' : 'cont'].push(jump('JMP'));
        }
          break;
      }
    }

    for (const f of table) {
      f.at = code.length;
      scope = [new Map()];
      count = most = 0;
      loops = [];
      line = f.line;
      f.params.forEach(local);
      if (f.top) for (const s of f.body.list) run(s.k === 'let' ? { ...s, top: true } : s);
      else run(f.body);
      op('NULL');
      op('RET');
      f.locals = most;
    }
    if (code.length > 60000 || consts.length > 4000 || lines.length > 15000) throw new Mistake(line, 'je app is te groot.');

    const out = [];
    const u16 = v => out.push(v & 255, v >> 8 & 255);
    out.push(...[...'BOB1'].map(c => c.charCodeAt(0)));
    [consts.length, globals.size, table.length, lines.length, code.length].forEach(u16);
    for (const h of Object.keys(HANDLERS)) u16(fns.has(h) ? fns.get(h) : 0);
    for (const f of table) { u16(f.at); out.push(f.params.length, f.locals); }
    for (const [at, l] of lines) { u16(at); u16(l); }
    for (const b of code) out.push(b);
    for (const c of consts) {
      if (typeof c === 'number') out.push(0, ...new Uint8Array(new Float32Array([c]).buffer));
      else { out.push(1); u16(c.length); for (const ch of c) out.push(ch.charCodeAt(0)); }
    }
    return new Uint8Array(out);
  }

  /* ---- running it ---- */

  const COLOURS = { black: 0, white: 0xffffff, red: 0xff3b30, green: 0x34c759, blue: 0x0a84ff, yellow: 0xffd60a, orange: 0xff9500, purple: 0xaf52de, pink: 0xff2d92, gray: 0x8e8e93, grey: 0x8e8e93, brown: 0xa2845e, cyan: 0x32d2ff };
  const PIXEL = { r: 0xff3b30, g: 0x34c759, b: 0x0a84ff, y: 0xffd60a, o: 0xff9500, p: 0xaf52de, k: 0xff2d92, w: 0xffffff, a: 0x8e8e93, n: 0xa2845e, c: 0x32d2ff, d: 0x3a3a3c, x: 0 };
  const MAX_OPS = 1000000, MAX_ITEMS = 4096, MAX_TEXT = 1000, MAX_DEEP = 60, MAX_STACK = 1500, MAX_CMDS = 600;

  /* host: { now(), clock() -> [h, m, s, day, month, year, weekday], tilt() -> [x, y], width(text, size), save(k, v), load(k), log(t) }
   * What is drawn comes in vm.cmds: [kind, a, b, c, d, colour, e, text]. */
  class Vm {
    constructor(file, host, seed = 1) {
      const v = new DataView(file.buffer, file.byteOffset, file.byteLength);
      let at = 4;
      const u16 = () => { at += 2; return v.getUint16(at - 2, true); };
      const [nc, ng, nf, nl, ncode] = [u16(), u16(), u16(), u16(), u16()];
      this.handlers = {};
      for (const h of Object.keys(HANDLERS)) this.handlers[h] = u16();
      this.fns = Array.from({ length: nf }, () => ({ at: u16(), args: file[at++], locals: file[at++] }));
      this.lines = Array.from({ length: nl }, () => [u16(), u16()]);
      this.code = file.subarray(at, at += ncode);
      this.consts = Array.from({ length: nc }, () => {
        if (file[at++] === 0) { at += 4; return v.getFloat32(at - 4, true); }
        const n = u16();
        at += n;
        return String.fromCharCode(...file.subarray(at - n, at));
      });
      this.g = new Array(ng).fill(null);
      this.host = host;
      this.seed = seed >>> 0 || 1;
      this.cmds = [];
      this.call(0, []);
    }

    fail(text) { throw new Mistake(this.line(), text); }

    line() {
      let l = 1;
      for (const [at, n] of this.lines) { if (at > this.pc) break; l = n; }
      return l;
    }

    event(name, ...args) { const f = this.handlers[name]; return f ? this.call(f, args.map(Math.fround)) : null; }
    has(name) { return this.handlers[name] > 0; }

    num(v) {
      if (typeof v === 'number') return v;
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (v === null) this.fail('hier staat niets (null) waar een getal moet staan.');
      if (typeof v === 'string') return Vm.parse(v);
      return this.fail('hier moet een getal staan, geen lijst.');
    }

    static parse(s) {
      const m = /^ *(-?)(\d*)(?:\.(\d*))?/.exec(s);
      if (!m[2] && !m[3]) return NaN;
      let n = 0;
      for (const d of m[2]) n = n * 10 + +d;
      let k = 0.1;
      for (const d of m[3] || '') { n += +d * k; k *= 0.1; }
      return Math.fround(m[1] ? -n : n);
    }

    static fixed(v, digits, strip) {
      if (Number.isNaN(v)) return 'NaN';
      if (Math.abs(v) > 1e14) return v < 0 ? '-veel' : 'veel';
      const k = [1, 10, 100, 1000][digits];
      const r = Math.floor(Math.abs(v) * k + 0.5), whole = Math.floor(r / k);
      let part = digits ? String(r - whole * k).padStart(digits, '0') : '';
      if (strip) part = part.replace(/0+$/, '');
      return (v < 0 && r > 0 ? '-' : '') + whole + (part ? '.' + part : '');
    }

    str(v) {
      if (typeof v === 'string') return v;
      if (typeof v === 'number') return Vm.fixed(v, 3, true);
      if (v === null) return 'null';
      if (typeof v === 'boolean') return v ? 'true' : 'false';
      return Array.isArray(v) ? this.join(v, ',') : '[object]';
    }

    join(list, sep) {
      return this.short(list.map(x => (Array.isArray(x) || x instanceof Map ? '[..]' : x === null ? '' : this.str(x))).join(sep));
    }

    short(s) { if (s.length > MAX_TEXT) this.fail('deze tekst wordt te lang.'); return s; }
    static truth(v) { return !(v === null || v === false || v === 0 || v === '' || Number.isNaN(v)); }
    int(v) { const n = Math.floor(Math.fround(this.num(v) + 0.5)); return n > 2000 ? 2000 : n < -2000 ? -2000 : n || 0; }
    list(v) { if (!Array.isArray(v)) this.fail('dit is geen lijst.'); return v; }

    colour(v) {
      if (typeof v === 'number') return Number.isNaN(v) ? 0 : Math.min(0xffffff, Math.max(0, Math.floor(v)));
      if (typeof v !== 'string') return 0xffffff;
      if (v[0] === '#') {
        const hex = [...v.slice(1)].map(c => { const i = '0123456789abcdef'.indexOf(c.toLowerCase()); return i < 0 ? 0 : i; });
        if (hex.length === 3) return hex.reduce((a, h) => a * 256 + h * 17, 0);
        return hex.slice(0, 6).reduce((a, h) => a * 16 + h, 0);
      }
      return Object.hasOwn(COLOURS, v) ? COLOURS[v] : 0xffffff;
    }

    cmd(...c) {
      if (this.cmds.length >= MAX_CMDS) this.fail(`je tekent te veel tegelijk (hoogstens ${MAX_CMDS} dingen).`);
      this.cmds.push(c);
      return null;
    }

    rand() {
      let s = this.seed;
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      this.seed = s;
      return Math.fround((s >>> 8) / 16777216);
    }

    call(f, args) {
      const st = this.st = [], frames = [], fr = Math.fround, code = this.code;
      let left = MAX_OPS, fn = this.fns[f], bp = 0, pc = fn.at;
      for (let i = 0; i < fn.locals; i++) st.push(i < fn.args && i < args.length ? args[i] : null);
      for (;;) {
        this.pc = pc;
        if (--left === 0) this.fail('dit duurt te lang. Stopt deze lus wel?');
        if (st.length > MAX_STACK) this.fail('dit is te ingewikkeld.');
        const op = code[pc], w = code[pc + 1] | code[pc + 2] << 8;
        pc++;
        switch (op) {
          case OP.NUM: st.push(w << 16 >> 16); pc += 2; break;
          case OP.CONST: st.push(this.consts[w]); pc += 2; break;
          case OP.NULL: st.push(null); break;
          case OP.TRUE: st.push(true); break;
          case OP.FALSE: st.push(false); break;
          case OP.GETL: st.push(st[bp + w]); pc += 2; break;
          case OP.SETL: st[bp + w] = st[st.length - 1]; pc += 2; break;
          case OP.GETG: st.push(this.g[w]); pc += 2; break;
          case OP.SETG: this.g[w] = st[st.length - 1]; pc += 2; break;
          case OP.DUP: st.push(st[st.length - 1]); break;
          case OP.DUP2: st.push(st[st.length - 2], st[st.length - 1]); break;
          case OP.POP: st.pop(); break;
          case OP.ADD: {
            const b = st.pop(), a = st.pop();
            if (typeof a === 'number' && typeof b === 'number') st.push(fr(a + b));
            else if (typeof a === 'string' || typeof b === 'string') st.push(this.short(this.str(a) + this.str(b)));
            else st.push(fr(this.num(a) + this.num(b)));
            break;
          }
          case OP.SUB: { const b = this.num(st.pop()), a = this.num(st.pop()); st.push(fr(a - b)); break; }
          case OP.MUL: { const b = this.num(st.pop()), a = this.num(st.pop()); st.push(fr(a * b)); break; }
          case OP.DIV: { const b = this.num(st.pop()), a = this.num(st.pop()); st.push(fr(a / b)); break; }
          case OP.MOD: { const b = this.num(st.pop()), a = this.num(st.pop()); st.push(fr(a % b)); break; }
          case OP.AND: { const b = this.num(st.pop()), a = this.num(st.pop()); st.push(fr(a & b)); break; }
          case OP.OR: { const b = this.num(st.pop()), a = this.num(st.pop()); st.push(fr(a | b)); break; }
          case OP.XOR: { const b = this.num(st.pop()), a = this.num(st.pop()); st.push(fr(a ^ b)); break; }
          case OP.SHL: { const b = this.num(st.pop()), a = this.num(st.pop()); st.push(fr(a << b)); break; }
          case OP.SHR: { const b = this.num(st.pop()), a = this.num(st.pop()); st.push(fr(a >> b)); break; }
          case OP.NEG: st.push(-this.num(st.pop())); break;
          case OP.NOT: st.push(!Vm.truth(st.pop())); break;
          case OP.EQ: { const b = st.pop(); st.push(st.pop() === b); break; }
          case OP.NE: { const b = st.pop(); st.push(st.pop() !== b); break; }
          case OP.LT: { const b = this.num(st.pop()), a = this.num(st.pop()); st.push(a < b); break; }
          case OP.LE: { const b = this.num(st.pop()), a = this.num(st.pop()); st.push(a <= b); break; }
          case OP.GT: { const b = this.num(st.pop()), a = this.num(st.pop()); st.push(a > b); break; }
          case OP.GE: { const b = this.num(st.pop()), a = this.num(st.pop()); st.push(a >= b); break; }
          case OP.JMP: pc = w; break;
          case OP.JF: pc = Vm.truth(st.pop()) ? pc + 2 : w; break;
          case OP.JFK: if (Vm.truth(st[st.length - 1])) { st.pop(); pc += 2; } else pc = w; break;
          case OP.JTK: if (!Vm.truth(st[st.length - 1])) { st.pop(); pc += 2; } else pc = w; break;
          case OP.CALL:
            if (frames.length >= MAX_DEEP) this.fail('een functie roept steeds zichzelf aan.');
            frames.push([bp, pc + 2]);
            fn = this.fns[w];
            bp = st.length - fn.args;
            for (let i = fn.args; i < fn.locals; i++) st.push(null);
            pc = fn.at;
            break;
          case OP.RET: {
            const r = st.pop();
            st.length = bp;
            if (!frames.length) return r;
            st.push(r);
            [bp, pc] = frames.pop();
            break;
          }
          case OP.FN: st.push(this.builtin(w & 255, st.splice(st.length - (w >> 8)))); pc += 2; break;
          case OP.ARR: st.push(st.splice(st.length - w)); pc += 2; break;
          case OP.OBJ: {
            const l = st.splice(st.length - 2 * w), o = new Map();
            for (let i = 0; i < l.length; i += 2) o.set(l[i], l[i + 1]);
            st.push(o);
            pc += 2;
            break;
          }
          case OP.LEN: {
            const a = st.pop();
            if (typeof a !== 'string') this.list(a);
            st.push(a.length);
            break;
          }
          case OP.GETI: {
            const i = st.pop(), a = st.pop();
            if (a instanceof Map) { st.push(a.has(i) ? a.get(i) : null); break; }
            if (typeof a !== 'string') this.list(a);
            const n = Math.floor(this.num(i));
            st.push(n >= 0 && n < a.length ? a[n] : null);
            break;
          }
          case OP.SETI: {
            const v = st.pop(), i = st.pop(), a = st.pop();
            if (a instanceof Map) {
              if (typeof i !== 'string' || !this.consts.includes(i)) this.fail('deze naam kan niet.');
              a.set(i, v);
            } else {
              const n = Math.floor(this.num(i));
              if (!(n >= 0 && n < MAX_ITEMS)) this.fail('deze plek bestaat niet in de lijst.');
              this.list(a);
              while (a.length < n) a.push(null);
              a[n] = v;
            }
            st.push(v);
            break;
          }
          case OP.GETF: {
            const a = st.pop(), k = this.consts[w];
            if (!(a instanceof Map)) this.fail(a === null ? `hier staat niets (null), dus .${k} kan niet.` : `.${k} kan hier niet.`);
            st.push(a.has(k) ? a.get(k) : null);
            pc += 2;
            break;
          }
          case OP.SETF: {
            const v = st.pop(), a = st.pop(), k = this.consts[w];
            if (!(a instanceof Map)) this.fail(a === null ? `hier staat niets (null), dus .${k} kan niet.` : `.${k} kan hier niet.`);
            a.set(k, v);
            st.push(v);
            pc += 2;
            break;
          }
          default: this.fail('deze app is beschadigd.');
        }
      }
    }

    builtin(id, a) {
      const fr = Math.fround, n = i => this.num(a[i]), h = this.host;
      switch (id) {
        case 1: {
          const r = this.rand();
          if (!a.length) return r;
          const lo = a.length > 1 ? Math.floor(n(0)) : 0, hi = a.length > 1 ? Math.floor(n(1)) : Math.floor(n(0)) - 1;
          return hi > lo ? fr(lo + Math.floor(r * (hi - lo + 1))) : fr(lo);
        }
        case 2: return Math.floor(n(0));
        case 3: return Math.ceil(n(0)) || 0;
        case 4: return Math.floor(fr(n(0) + 0.5));
        case 5: return Math.abs(n(0));
        case 6: return fr(Math.sqrt(n(0)));
        case 7: return fr(Math.sin(n(0)));
        case 8: return fr(Math.cos(n(0)));
        case 9: return fr(Math.atan2(n(0), n(1)));
        case 10: { let m = n(0); for (let i = 1; i < a.length; i++) if (n(i) < m) m = n(i); return m; }
        case 11: { let m = n(0); for (let i = 1; i < a.length; i++) if (n(i) > m) m = n(i); return m; }
        case 12: return fr(Math.pow(n(0), n(1)));
        case 13: return fr(h.now());
        case 14: case 15: case 16: case 17: case 18: case 19: case 20: return h.clock()[id - 14];
        case 21: return fr(h.tilt()[0]);
        case 22: return fr(h.tilt()[1]);
        case 23: this.cmds.length = 0; return this.cmd('rect', 0, 0, 480, 436, this.colour(a[0]), 0, '');
        case 24: return this.cmd('rect', this.int(a[0]), this.int(a[1]), this.int(a[2]), this.int(a[3]), this.colour(a[4]), a.length > 5 ? this.int(a[5]) : 0, '');
        case 25: return this.cmd('circle', this.int(a[0]), this.int(a[1]), this.int(a[2]), 0, this.colour(a[3]), 0, '');
        case 26: return this.cmd('line', this.int(a[0]), this.int(a[1]), this.int(a[2]), this.int(a[3]), this.colour(a[4]), a.length > 5 ? this.int(a[5]) : 4, '');
        case 27: {
          const how = a.length > 5 ? a[5] : null;
          return this.cmd('text', this.int(a[1]), this.int(a[2]), Vm.size(a.length > 3 ? this.int(a[3]) : 24), how === 'center' ? 1 : how === 'right' ? 2 : 0, a.length > 4 ? this.colour(a[4]) : 0xffffff, 0, this.str(a[0]).slice(0, 200));
        }
        case 28: return h.width(this.str(a[0]), Vm.size(a.length > 1 ? this.int(a[1]) : 24));
        case 29: return [0, 1, 2].reduce((c, i) => c * 256 + Math.min(255, Math.max(0, this.int(a[i]))), 0);
        case 30: case 31: {
          const k = this.str(a[0]);
          if (!/^\w{1,12}$/.test(k)) this.fail('de naam bij save en load mag 1 tot 12 letters zijn.');
          if (id === 30) {
            const v = a[1];
            if (v !== null && typeof v === 'object') this.fail('save kan geen lijst bewaren.');
            const s = typeof v === 'string' ? 's' + v : 'n' + (v === null ? '' : Vm.fixed(this.num(v), 3, true));
            if (s.length > 61) this.fail('deze tekst is te lang om te bewaren (hoogstens 60 letters).');
            h.save(k, s);
            return null;
          }
          const s = h.load(k);
          if (!s) return a.length > 1 ? a[1] : null;
          return s[0] === 's' ? s.slice(1) : s.length > 1 ? Vm.parse(s.slice(1)) : null;
        }
        case 32: if (this.list(a[0]).length >= MAX_ITEMS) this.fail('deze lijst wordt te lang.'); a[0].push(a[1]); return a[0].length;
        case 33: return this.list(a[0]).length ? a[0].pop() : null;
        case 34: return this.list(a[0]).length ? a[0].shift() : null;
        case 35: { const i = Math.floor(n(1)); return i >= 0 && i < this.list(a[0]).length ? a[0].splice(i, 1)[0] : null; }
        case 36: {
          const l = this.list(a[0]), i = Math.floor(n(1)), many = a.length > 2 ? Math.floor(n(2)) : l.length;
          if (i >= 0 && many > 0) l.splice(i, many);
          return null;
        }
        case 37: case 38: {
          const i = typeof a[0] === 'string' ? a[0].indexOf(this.str(a[1])) : this.list(a[0]).indexOf(a[1]);
          return id === 37 ? i : i >= 0;
        }
        case 39: return this.join(this.list(a[0]), a.length > 1 ? this.str(a[1]) : ',');
        case 40: return this.str(a[0]);
        case 41: return a[0] === null ? 0 : n(0);
        case 42: return Vm.fixed(n(0), Math.min(3, Math.max(0, a.length > 1 ? this.int(a[1]) : 0)), false);
        case 43: h.log(this.str(a[0])); return null;
        case 44: return this.cmd('ring', this.int(a[0]), this.int(a[1]), this.int(a[2]), 0, this.colour(a[3]), this.int(a[4]), '');
        case 45: {
          const x = this.int(a[1]), y = this.int(a[2]), size = Math.min(100, Math.max(1, this.int(a[3])));
          this.list(a[0]).forEach((row, r) => {
            const s = this.str(row);
            for (let i = 0; i < s.length;) {
              let e = i + 1;
              while (e < s.length && s[e] === s[i]) e++;
              if (Object.hasOwn(PIXEL, s[i])) this.cmd('rect', x + i * size, y + r * size, (e - i) * size, size, PIXEL[s[i]], 0, '');
              i = e;
            }
          });
          return null;
        }
        case 46: return Math.sign(n(0)) || 0;
        case 47: { const x = fr(n(2) - n(0)), y = fr(n(3) - n(1)); return fr(Math.sqrt(fr(fr(x * x) + fr(y * y)))); }
        case 48: {
          const s = a[0];
          if (typeof s !== 'string') this.list(s);
          const cut = v => { const i = Math.floor(this.num(v)); return Math.min(s.length, Math.max(0, i < 0 ? s.length + i : i)); };
          const from = cut(a[1]), to = a.length > 2 ? cut(a[2]) : s.length;
          return s.slice(from, Math.max(from, to));
        }
        case 49: return this.str(a[0]).replace(/[a-z]/g, c => c.toUpperCase());
      }
      return this.fail('deze app is beschadigd.');
    }

    static size(s) { return s < 15 ? 14 : s < 18 ? 16 : s < 22 ? 20 : s < 28 ? 24 : s < 40 ? 32 : 48; }
  }

  return { compile, parse, Vm, Mistake, OP, FN, plain };
})();
if (typeof module !== 'undefined') module.exports = Lang;
