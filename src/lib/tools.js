'use strict';
const fs = require('fs');
const path = require('path');

/* Safe arithmetic evaluator (recursive descent, no eval). */
function calculate(expr) {
  const s = String(expr).replace(/\s+/g, '');
  if (!/^[0-9.+\-*/%^(),a-zA-Z]+$/.test(s)) throw new Error('表达式包含不支持的字符');
  let i = 0;
  const peek = () => s[i];
  function parseExpr() { let v = parseTerm(); while (peek() === '+' || peek() === '-') { const op = s[i++]; const r = parseTerm(); v = op === '+' ? v + r : v - r; } return v; }
  function parseTerm() { let v = parseFactor(); while (peek() === '*' || peek() === '/' || peek() === '%') { const op = s[i++]; const r = parseFactor(); v = op === '*' ? v * r : op === '/' ? v / r : v % r; } return v; }
  function parseFactor() { let v = parseUnary(); while (peek() === '^') { i++; v = Math.pow(v, parseUnary()); } return v; }
  function parseUnary() { if (peek() === '-') { i++; return -parseUnary(); } if (peek() === '+') { i++; return parseUnary(); } return parseAtom(); }
  function parseAtom() {
    if (peek() === '(') { i++; const v = parseExpr(); if (s[i++] !== ')') throw new Error('括号不匹配'); return v; }
    const m = /^[0-9]*\.?[0-9]+/.exec(s.slice(i));
    if (m) { i += m[0].length; return parseFloat(m[0]); }
    const f = /^[a-zA-Z]+/.exec(s.slice(i));
    if (f) {
      const name = f[0]; i += name.length;
      const consts = { pi: Math.PI, e: Math.E };
      if (name in consts) return consts[name];
      const fns = { sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan, log: Math.log10, ln: Math.log, exp: Math.exp, floor: Math.floor, ceil: Math.ceil, round: Math.round };
      if (!(name in fns)) throw new Error('未知函数: ' + name);
      if (s[i++] !== '(') throw new Error(name + ' 后需要 (');
      const v = parseExpr(); if (s[i++] !== ')') throw new Error('括号不匹配');
      return fns[name](v);
    }
    throw new Error('无法解析: ' + s.slice(i));
  }
  const v = parseExpr();
  if (i !== s.length) throw new Error('表达式尾部无法解析: ' + s.slice(i));
  if (!Number.isFinite(v)) throw new Error('结果不是有限数');
  return v;
}

function stripHtml(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
}

/**
 * Built-in tools. ctx: { workspaceDir, approve(action)->Promise<boolean>, fetchImpl }
 * File tools are scoped to workspaceDir; writes require approval.
 */
function createTools(ctx) {
  const root = path.resolve(ctx.workspaceDir);
  const scoped = (p) => {
    const abs = path.resolve(root, String(p || '.'));
    if (abs !== root && !abs.startsWith(root + path.sep)) throw new Error('路径超出工作区范围: ' + p);
    return abs;
  };
  return [
    {
      name: 'calculator', description: 'Evaluate an arithmetic expression, e.g. (12+8)*3^2, sqrt(144), pi*2',
      parameters: { type: 'object', properties: { expression: { type: 'string' } }, required: ['expression'] },
      run: async ({ expression }) => String(calculate(expression)),
    },
    {
      name: 'current_time', description: 'Get the current local date and time',
      parameters: { type: 'object', properties: {} },
      run: async () => new Date().toLocaleString('zh-CN', { hour12: false }) + ' (' + Intl.DateTimeFormat().resolvedOptions().timeZone + ')',
    },
    {
      name: 'web_fetch', description: 'Fetch a public http(s) URL and return its readable text (truncated)',
      parameters: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] },
      run: async ({ url }) => {
        const u = new URL(url);
        if (!/^https?:$/.test(u.protocol)) throw new Error('只支持 http/https');
        const res = await (ctx.fetchImpl || fetch)(u.href, { headers: { 'user-agent': 'LilGree-Agent/0.1' }, redirect: 'follow' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = stripHtml(await res.text());
        return text.slice(0, 8000) + (text.length > 8000 ? '\n…[已截断]' : '');
      },
    },
    {
      name: 'file_list', description: 'List files in the agent workspace directory (relative path)',
      parameters: { type: 'object', properties: { dir: { type: 'string' } } },
      run: async ({ dir }) => {
        const abs = scoped(dir || '.');
        return fs.readdirSync(abs, { withFileTypes: true }).map(e => (e.isDirectory() ? '[dir] ' : '') + e.name).join('\n') || '(空)';
      },
    },
    {
      name: 'file_read', description: 'Read a text file from the agent workspace (relative path, truncated)',
      parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
      run: async ({ path: p }) => fs.readFileSync(scoped(p), 'utf8').slice(0, 12000),
    },
    {
      name: 'file_write', description: 'Write a text file in the agent workspace. Requires user approval in the UI.',
      parameters: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] },
      run: async ({ path: p, content }) => {
        const abs = scoped(p);
        const ok = ctx.approve ? await ctx.approve({ type: 'file_write', path: p, preview: String(content).slice(0, 500) }) : false;
        if (!ok) throw new Error('用户拒绝了写入');
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, String(content), 'utf8');
        return '已写入 ' + p + ' (' + Buffer.byteLength(String(content)) + ' bytes)';
      },
    },
  ];
}
module.exports = { calculate, stripHtml, createTools };
