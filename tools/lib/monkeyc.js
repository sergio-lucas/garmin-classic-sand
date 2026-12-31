'use strict';
// Runs the project's real Monkey C source in Node, for previews and tests.
// The parser is @markw65/prettier-plugin-monkeyc. Each file is translated to JavaScript with
// Monkey C semantics: Number and Float stay distinct, integer division truncates, Numbers wrap
// at 32 bits, array access is bounds-checked, and declared types are checked as the code runs.
// This is NOT Garmin's compiler or simulator. It covers the language features this project uses
// and throws on anything it does not know.
const fs = require('fs');
const path = require('path');
const { parsers } = require('@markw65/prettier-plugin-monkeyc');

class Flt { // Float, or Double when dbl is true
  constructor(v, dbl = false) { this.v = dbl ? v : Math.fround(v); this.dbl = dbl; }
  valueOf() { return this.v; }
}
const isNum = (v) => typeof v === 'number';
const numeric = (v) => isNum(v) || v instanceof Flt;
const fail = (msg) => { throw new Error(`Monkey C runtime: ${msg}`); };
const typeName = (v) => v === null ? 'Null' : isNum(v) ? 'Number' : v instanceof Flt ? (v.dbl ? 'Double' : 'Float') : typeof v === 'string' ? 'String'
  : typeof v === 'boolean' ? 'Boolean' : Array.isArray(v) ? 'Array' : v instanceof Sym ? 'Symbol' : v.constructor.name;
class Sym { constructor(n) { this.name = n; } }

const arith = {
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b,
};
function bin(op, a, b) {
  if (op === '==') return numeric(a) && numeric(b) ? +a === +b : a === b;
  if (op === '!=') return !bin('==', a, b);
  if (op === '+' && (typeof a === 'string' || typeof b === 'string')) {
    if (typeof a !== 'string' || typeof b !== 'string') fail(`String + ${typeName(a)}/${typeName(b)}: convert explicitly`);
    return a + b;
  }
  if (!numeric(a) || !numeric(b)) fail(`${typeName(a)} ${op} ${typeName(b)}`);
  if (['<', '>', '<=', '>='].includes(op)) return op === '<' ? +a < +b : op === '>' ? +a > +b : op === '<=' ? +a <= +b : +a >= +b;
  if (['&', '|', '^', '<<', '>>'].includes(op)) {
    if (!isNum(a) || !isNum(b)) fail(`bitwise ${op} on ${typeName(a)}, ${typeName(b)}`);
    return op === '&' ? a & b : op === '|' ? a | b : op === '^' ? a ^ b : op === '<<' ? a << b : a >> b;
  }
  if (isNum(a) && isNum(b)) {
    if ((op === '/' || op === '%') && b === 0) fail('division by zero');
    if (op === '*') return Math.imul(a, b);
    const r = arith[op](a, b); return Math.trunc(r) | 0;
  }
  if (op === '%') fail('% needs integers');
  return new Flt(arith[op](+a, +b), !!(a.dbl || b.dbl));
}
const neg = (v) => (isNum(v) ? -v | 0 : v instanceof Flt ? new Flt(-v.v, v.dbl) : fail(`-${typeName(v)}`));

function fmt(v, spec) {
  const m = /^%(0?)(\d*)(?:\.(\d+))?([df])$/.exec(spec) || fail(`format "${spec}"`);
  const s = m[4] === 'd' ? String(Math.trunc(+v)) : (+v).toFixed(m[3] === undefined ? 6 : +m[3]);
  return s.padStart(+m[2] || 0, m[1] ? '0' : ' ');
}
const METHODS = {
  num: {
    toNumber: (v) => Math.trunc(+v) | 0, toFloat: (v) => new Flt(+v), toString: (v) => String(+v), format: (v, s) => fmt(v, s),
    equals: (v, o) => typeName(v) === typeName(o) && +v === +o,
    abs: (v) => (isNum(v) ? Math.abs(v) : new Flt(Math.abs(v.v), v.dbl)),
  },
  bool: { equals: (v, o) => v === o },
  str: { toNumber: (v) => (/^\s*-?\d+/.test(v) ? parseInt(v, 10) : null), length: (v) => v.length, toString: (v) => v },
  arr: { size: (v) => v.length, add: (v, x) => { v.push(x); return v; }, indexOf: (v, x) => v.findIndex((y) => bin('==', y, x)) },
};
function call(obj, name, args) {
  if (obj === null || obj === undefined) fail(`method "${name}" called on null`);
  const table = numeric(obj) ? METHODS.num : typeof obj === 'string' ? METHODS.str : typeof obj === 'boolean' ? METHODS.bool : Array.isArray(obj) ? METHODS.arr : null;
  if (table) return (Object.hasOwn(table, name) ? table[name] : fail(`${typeName(obj)}.${name}() is not known to the preview runtime`))(obj, ...args);
  if (name === 'get' && Object.getPrototypeOf(obj) === Object.prototype && !('get' in obj)) return obj[args[0] instanceof Sym ? args[0].name : args[0]] ?? null; // Dictionary
  const f = obj[name];
  if (typeof f !== 'function') fail(`${typeName(obj)}.${name}() does not exist`);
  if (f.arity !== undefined && f.arity !== args.length) fail(`${name}() takes ${f.arity} arguments, got ${args.length}`);
  return f.apply(obj, args);
}
function get(obj, name) {
  if (obj === null || obj === undefined) fail(`property "${name}" read on null`);
  if (!(name in Object(obj))) fail(`${typeName(obj)}.${name} does not exist`);
  return obj[name];
}
const at = (arr, i) => {
  if (!Array.isArray(arr)) fail(`indexing ${typeName(arr)}`);
  if (!isNum(i)) fail(`array index is ${typeName(i)}, must be Number`);
  if (i < 0 || i >= arr.length) fail(`array index ${i} out of bounds (${arr.length})`);
  return i;
};
const setProp = (o, k, v) => { if (!(k in o)) fail(`assignment to unknown member ${typeName(o)}.${k}`); return (o[k] = v); };
const has = (obj, name) => {
  if (typeof obj === 'function') return name in obj.prototype || name in obj;
  return obj !== null && name in obj;
};
const bool = (v) => (typeof v === 'boolean' ? v : fail(`condition is ${typeName(v)}, must be Boolean`));
function isA(v, cls) {
  if (cls && cls.langType) return cls.langType === 'Exception' ? v instanceof Error : typeName(v) === cls.langType;
  return typeof cls === 'function' && v instanceof cls;
}

// Runtime check of "as Type" declarations. Names that are not listed are looked up as classes.
const KNOWN = {
  Method: (v) => typeof v?.invoke === 'function',
  Number: (v) => isNum(v), Float: (v) => v instanceof Flt && !v.dbl, Double: (v) => v instanceof Flt && v.dbl,
  Numeric: numeric, Boolean: (v) => typeof v === 'boolean', String: (v) => typeof v === 'string', Null: (v) => v === null,
  Array: Array.isArray, Object: (v) => v !== null, Void: () => true, Dictionary: (v) => v !== null && typeof v === 'object',
};
const ALIASES = { ResourceId: 'object', FontType: 'object', BitmapType: 'object', AffineTransform: 'object', BufferedBitmap: 'object', ClockTime: 'object', Dc: 'object', WatchFacePowerInfo: 'object', Point2D: 'array' };
for (const n of ['MenuItem', 'SlideType', 'ClickEvent', 'Drawable', 'ComplicationDrawableRef', 'ComplicationRef', 'Settings', 'Color', 'Id', 'WatchFaceConfigType', 'Type', 'Views', 'Delegates']) ALIASES[n] = 'object';

/** exclude: annotations to leave out, like excludeAnnotations in monkey.jungle. */
function load(root, toybox, rez, files, exclude = []) {
  const sources = files || walk(path.join(root, 'source'));
  const asts = sources.map((f) => ({ file: path.relative(root, f), ast: parsers.monkeyc.parse(fs.readFileSync(f, 'utf8'), {}) }));
  const excluded = (n) => exclude.some((a) => n.attrs?.attributes?.elements.some((e) => e.argument?.name === a));
  for (const a of asts) a.ast.body = a.ast.body.filter((n) => !excluded(n));
  const globals = {}, classes = {}, modules = {}, used = new Set();

  for (const { ast } of asts) for (const n of ast.body) {
    if (n.type === 'ClassDeclaration') classes[n.id.name] = n;
    if (n.type === 'ModuleDeclaration') modules[n.id.name] = n;
  }
  const items = (n) => (n.body ? n.body.body.map((e) => e.item || e).filter((e) => !excluded(e)) : []);
  const idName = (id) => (id.type === 'BinaryExpression' ? id.left.name : id.name);
  const members = (n) => {
    const out = new Set();
    for (const it of items(n)) {
      if (it.type === 'FunctionDeclaration') out.add(it.id.name);
      if (it.type === 'VariableDeclaration') it.declarations.forEach((d) => out.add(idName(d.id)));
    }
    return out;
  };
  const classMembers = (n) => {
    const s = members(n), sup = n.superClass && (n.superClass.name || n.superClass.property.name);
    if (sup && classes[sup]) for (const m of classMembers(classes[sup])) s.add(m);
    return s;
  };
  const superName = (n) => n.superClass && (n.superClass.name || n.superClass.property.name);

  function checkType(value, spec, where) {
    const parts = spec.ts || [spec];
    const ok = parts.some((p) => {
      const nm = typeof p.name === 'string' ? p.name : p.name ? p.name.name || p.name.property.name : null;
      if (!nm) return true;
      if (KNOWN[nm]) {
        if (!KNOWN[nm](value)) return false;
        if (nm === 'Array' && p.generics && value.length && value[0] !== null) { checkType(value[0], p.generics[0], `${where}[0]`); }
        return true;
      }
      if (ALIASES[nm]) return ALIASES[nm] === 'array' ? Array.isArray(value) : value !== null;
      if (globals[nm]) return value instanceof globals[nm];
      return fail(`unknown type ${nm} at ${where}`);
    });
    if (!ok) fail(`${where}: declared ${parts.map((p) => p.name.name || p.name.property?.name || p.name).join(' or ')}, got ${typeName(value)}`);
    return value;
  }
  const specs = [];
  const typed = (code, spec, where) => { specs.push(spec); return `$t(${code},$specs[${specs.length - 1}],${JSON.stringify(where)})`; };

  function compile(file, fnNode, cls, mod, imports) {
    const name = `${cls ? cls.id.name + '.' : mod ? mod.id.name + '.' : ''}${fnNode.id.name}`;
    const own = cls ? classMembers(cls) : null, modMembers = mod ? members(mod) : null;
    const line = (n) => `${file}:${n.loc ? n.loc.start.line : '?'} ${name}`;
    const scopes = [new Set()];
    const local = (n) => scopes.some((s) => s.has(n));
    const params = (fnNode.params || []).map((p) => { const n = idName(p); scopes[0].add(n); return { n, spec: p.type === 'BinaryExpression' ? p.right : null }; });

    const ident = (n, node) => {
      if (n === 'self' || n === 'me') return 'this';
      if (local(n)) return `v_${n}`;
      if (own && (own.has(n) || (cls.toyboxBase && n in cls.toyboxBase.prototype && !(n in Object.prototype)))) return `this.${n}`;
      if (modMembers && modMembers.has(n)) return `$g.${mod.id.name}.${n}`;
      if (classes[n] || modules[n]) return `$g.${n}`;
      if (n === 'Rez') return '$rez';
      if (n === 'Toybox') return '$tb';
      if (imports[n]) { return `$api(${JSON.stringify(imports[n])})`; }
      return fail(`${line(node)}: undefined symbol "${n}"`);
    };
    const E = (n) => {
      switch (n.type) {
        case 'Literal':
          if (n.value === null || typeof n.value === 'boolean' || typeof n.value === 'string') return JSON.stringify(n.value);
          return /^0x/i.test(n.raw) ? intLit(n) : /[.fFdD]/.test(n.raw) ? `new $F(${parseFloat(n.raw)},${/d$/i.test(n.raw)})` : intLit(n);
        case 'Identifier': return ident(n.name, n);
        case 'ThisExpression': return 'this';
        case 'ParenthesizedExpression': return `(${E(n.expression)})`;
        case 'ArrayExpression': return `[${n.elements.map(E).join(',')}]`;
        case 'SizedArrayExpression': return `new Array($int(${E(n.size)})).fill(null)`;
        case 'ObjectExpression': return `({${n.properties.map((p) => `[$key(${E(p.key)})]:${E(p.value)}`).join(',')}})`;
        case 'NewExpression': {
          const c = n.callee.type === 'Identifier' ? ident(n.callee.name, n) : E(n.callee);
          return `new (${c})(${n.arguments.map(E).join(',')})`;
        }
        case 'UnaryExpression':
          if (n.operator === ':') return `$sym(${JSON.stringify(n.argument.name)})`;
          if (n.operator === '!') return `!$b(${E(n.argument)})`;
          if (n.operator === '-') return `$neg(${E(n.argument)})`;
          return fail(`${line(n)}: unary ${n.operator}`);
        case 'LogicalExpression': {
          const op = { and: '&&', or: '||' }[n.operator] || n.operator;
          return `($b(${E(n.left)})${op}$b(${E(n.right)}))`;
        }
        case 'ConditionalExpression': return `($b(${E(n.test)})?${E(n.consequent)}:${E(n.alternate)})`;
        case 'BinaryExpression': {
          if (n.operator === 'as') return typed(E(n.left), n.right, line(n));
          if (n.operator === 'has') return `$has(${E(n.left)},${JSON.stringify(n.right.argument.name)})`;
          if (n.operator === 'instanceof') return `$is(${E(n.left)},${E(n.right)})`;
          if (n.operator === '&&' || n.operator === '||') return `($b(${E(n.left)})${n.operator}$b(${E(n.right)}))`;
          return `$bin("${n.operator}",${E(n.left)},${E(n.right)})`;
        }
        case 'MemberExpression':
          if (n.computed) { return `$idx(${E(n.object)},${E(n.property)})`; }
          return `$get(${E(n.object)},${JSON.stringify(n.property.name)})`;
        case 'CallExpression': {
          const args = `[${n.arguments.map(E).join(',')}]`, c = n.callee;
          if (c.type === 'MemberExpression') {
            const o = c.object;
            if (cls && o.type === 'Identifier' && o.name === superName(cls) && !local(o.name)) return `$super.prototype.${c.property.name}.apply(this,${args})`;
            return `$call(${E(o)},${JSON.stringify(c.property.name)},${args})`;
          }
          if (c.name === 'method' && cls) return `$method(this,${args})`;
          const r = ident(c.name, n), dot = r.lastIndexOf('.');
          return `$call(${r.slice(0, dot)},${JSON.stringify(r.slice(dot + 1))},${args})`;
        }
        case 'AssignmentExpression': return assign(n);
        case 'UpdateExpression': return assign({ left: n.argument, operator: n.operator[0] + '=', right: { type: 'Literal', value: 1, raw: '1' } });
        default: return fail(`${line(n)}: expression ${n.type}`);
      }
    };
    const intLit = (n) => { const v = Number(n.raw); if (v > 2147483647) fail(`${line(n)}: ${n.raw} does not fit a Number`); return String(v); };
    const assign = (n) => {
      const L = n.left, op = n.operator.slice(0, -1), val = op ? `$bin("${op}",${E(L)},${E(n.right)})` : E(n.right);
      if (L.type === 'Identifier') {
        const r = ident(L.name, L); if (r.startsWith('v_')) return `(${r}=${val})`;
        const dot = r.lastIndexOf('.'); return `$setp(${r.slice(0, dot)},"${r.slice(dot + 1)}",${val})`;
      }
      if (L.computed) return `$seti(${E(L.object)},${E(L.property)},${val})`;
      return `$setp(${E(L.object)},"${L.property.name}",${val})`;
    };
    const block = (n) => { scopes.unshift(new Set()); const s = n.body.map(S).join('\n'); scopes.shift(); return `{${s}}`; };
    const decl = (n) => n.declarations.map((d) => {
      const nm = idName(d.id); const init = d.init ? E(d.init) : 'null'; scopes[0].add(nm);
      return `let v_${nm}=${d.id.type === 'BinaryExpression' && d.init ? typed(init, d.id.right, line(d)) : init}`;
    }).join(';');
    const ret = fnNode.returnType && fnNode.returnType.argument;
    const S = (n) => {
      switch (n.type) {
        case 'BlockStatement': return block(n);
        case 'VariableDeclaration': return decl(n) + ';';
        case 'ExpressionStatement': return E(n.expression) + ';';
        case 'ReturnStatement': return n.argument ? `return ${ret ? typed(E(n.argument), ret, line(n) + ' return') : E(n.argument)};` : 'return null;';
        case 'IfStatement': return `if($b(${E(n.test)}))${S(n.consequent)}${n.alternate ? ` else ${S(n.alternate)}` : ''}`;
        case 'ForStatement': {
          scopes.unshift(new Set());
          const i = n.init ? (n.init.type === 'VariableDeclaration' ? decl(n.init) : E(n.init)) : '';
          const s = `for(${i};${n.test ? `$b(${E(n.test)})` : ''};${n.update ? E(n.update) : ''})${S(n.body)}`; scopes.shift(); return s;
        }
        case 'WhileStatement': return `while($b(${E(n.test)}))${S(n.body)}`;
        case 'BreakStatement': return 'break;';
        case 'ContinueStatement': return 'continue;';
        case 'SwitchStatement': return `switch(${E(n.discriminant)}){${n.cases.map((c) => `${c.test ? `case ${E(c.test)}` : 'default'}:{${c.consequent.map(S).join('')}}`).join('\n')}}`;
        case 'TryStatement': {
          const h = n.handler || (n.handlers && n.handlers[0]); const pn = h.param.type === 'BinaryExpression' ? h.param.left.name : h.param.name;
          scopes.unshift(new Set([pn])); const s = `try${block(n.block)}catch(v_${pn}){if(v_${pn}.mcException!==true)throw v_${pn};${S(h.body)}}`; scopes.shift(); return s;
        }
        default: return fail(`${line(n)}: statement ${n.type}`);
      }
    };
    const checks = params.filter((p) => p.spec).map((p) => typed(`v_${p.n}`, p.spec, `${name}(${p.n})`) + ';').join('');
    const body = fnNode.body ? S(fnNode.body) : '{}';
    return `(function(${params.map((p) => `v_${p.n}`).join(',')}){${checks}${body}\nreturn null;})`;
  }

  const api = (p) => p.split('.').slice(1).reduce((o, k) => { used.add(p); return get(o, k); }, toybox);
  const seti = (o, i, v) => (o[at(o, i)] = v);
  const env = {
    $g: globals, $rez: rez, $tb: toybox, $api: api, $F: Flt, $bin: bin, $neg: neg, $call: call, $get: get, $idx: (o, i) => o[at(o, i)], $seti: seti, $setp: setProp,
    $has: has, $b: bool, $is: isA, $sym: (n) => new Sym(n), $key: (k) => (k instanceof Sym ? k.name : k), $method: (o, [s]) => ({ invoke: () => call(o, s.name, []) }), $int: (v) => (isNum(v) ? v : fail('array size must be Number')),
    $t: checkType, $specs: specs,
  };
  const run = (code, extra = {}) => { const e = { ...env, ...extra }; try { return new Function(...Object.keys(e), `"use strict";return ${code}`)(...Object.values(e)); } catch (x) { x.message += `\n--- ${code.slice(0, 400)}`; throw x; } };
  const importsOf = (ast) => Object.fromEntries(ast.body.filter((n) => n.type === 'ImportModule').map((n) => { const p = str(n.id); return [p.split('.').pop(), p]; }));
  const str = (n) => (n.type === 'Identifier' ? n.name : `${str(n.object)}.${n.property.name}`);
  const fnWrap = (n) => ({ type: 'FunctionDeclaration', id: { name: '$init' }, params: [], body: { type: 'BlockStatement', body: [{ type: 'ReturnStatement', argument: n }] } });

  // Classes first (they are only referenced), then modules, whose constants run at once.
  // A base class can be in a later file than its subclass.
  const ordered = [], queue = asts.flatMap(({ file, ast }) => ast.body.filter((x) => x.type === 'ClassDeclaration').map((n) => ({ file, ast, n })));
  const place = (c) => {
    if (ordered.includes(c)) return;
    const base = queue.find((x) => x.n.id.name === superName(c.n)); if (base) place(base);
    ordered.push(c);
  };
  queue.forEach(place);
  for (const { file, ast, n } of ordered) {
    const imports = importsOf(ast);
    {
      const sup = superName(n), Base = sup ? () => (classes[sup] ? globals[sup] : run(compile(file, fnWrap(n.superClass), null, null, imports))()) : () => Object;
      const base = Base();
      Object.defineProperty(n, 'toyboxBase', { value: base, enumerable: false }); // inherited Toybox members
      const fields = [];
      const C = { [n.id.name]: class extends base { constructor(...args) { super(); if (new.target.prototype !== C.prototype) return; this.$fields(); const init = this.initialize; if (init.arity !== args.length) fail(`${n.id.name}() takes ${init.arity} arguments, got ${args.length}`); init.apply(this, args); } } }[n.id.name];
      Object.defineProperty(C.prototype, '$fields', { value() { if (base.prototype.$fields) base.prototype.$fields.call(this); for (const [k, f] of fields) this[k] = f ? f.call(this) : null; } });
      for (const it of items(n)) {
        if (it.type === 'FunctionDeclaration') { const f = run(compile(file, it, n, null, imports), { $super: base }); f.arity = it.params ? it.params.length : 0; C.prototype[it.id.name] = f; }
        else if (it.type === 'VariableDeclaration') for (const d of it.declarations) {
          const spec = d.id.type === 'BinaryExpression' ? d.id.right : null;
          if (it.attrs && it.attrs.access && it.attrs.access.includes('static')) C[idName(d.id)] = d.init ? run(compile(file, fnWrap(d.init), null, null, imports))() : null;
          fields.push([idName(d.id), d.init ? run(compile(file, fnWrap(spec ? { type: 'BinaryExpression', operator: 'as', left: d.init, right: spec } : d.init), n, null, imports)) : null]);
        } else fail(`${file}: class member ${it.type}`);
      }
      globals[n.id.name] = C;
    }
  }
  for (const { file, ast } of asts) for (const n of ast.body.filter((x) => x.type === 'ModuleDeclaration')) {
    const m = (globals[n.id.name] = {}), imports = importsOf(ast);
    for (const it of items(n)) {
      if (it.type === 'FunctionDeclaration') { const f = run(compile(file, it, null, n, imports)); f.arity = it.params ? it.params.length : 0; m[it.id.name] = f; }
      else for (const d of it.declarations) m[idName(d.id)] = d.init ? run(compile(file, fnWrap(d.init), null, n, imports))() : null;
    }
  }
  return { globals, asts, used };
}
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.mc') ? [path.join(dir, e.name)] : [])).sort();
}
module.exports = { load, walk, Flt, typeName, fail };
