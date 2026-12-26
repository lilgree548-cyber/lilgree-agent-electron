'use strict';
/** Attachment helpers shared by Electron renderer, web build and tests (UMD). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LilGreeAttachments = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const LIMITS = { maxFiles: 5, imageBytes: 8 * 1024 * 1024, textBytes: 1024 * 1024,
    pdfBytes: 10 * 1024 * 1024, textChars: 100000 };
  const IMAGE_MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  const TEXT_EXT = ['txt','md','markdown','csv','tsv','json','jsonl','xml','html','htm','css','js','mjs','cjs','ts','tsx','jsx','py','java','c','h','cpp','hpp','cs','go','rs','rb','php','sh','bash','yml','yaml','toml','ini','log','sql','vue','svelte'];
  const extOf = name => { const m = /\.([a-z0-9]+)$/i.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; };
  function classify(file) {
    const mime = String(file.type || file.mime || '').toLowerCase();
    const ext = extOf(file.name);
    if (IMAGE_MIME.includes(mime) || ['png','jpg','jpeg','webp','gif'].includes(ext)) return 'image';
    if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
    if (mime.startsWith('text/') || ['application/json','application/xml','application/javascript'].includes(mime) || TEXT_EXT.includes(ext)) return 'text';
    return null;
  }
  function validate(file, existingCount) {
    if (existingCount >= LIMITS.maxFiles) return '一次最多添加 ' + LIMITS.maxFiles + ' 个附件';
    const kind = classify(file);
    if (!kind) return '不支持的文件类型：' + file.name + '（支持图片、PDF、文本/代码/CSV/JSON/Markdown）';
    const cap = kind === 'image' ? LIMITS.imageBytes : kind === 'pdf' ? LIMITS.pdfBytes : LIMITS.textBytes;
    if (file.size > cap) return file.name + ' 太大（上限 ' + Math.round(cap / 1024 / 1024) + ' MB）';
    return null;
  }
  function mimeFor(file) {
    if (file.type) return file.type;
    const ext = extOf(file.name);
    return { png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', gif:'image/gif', pdf:'application/pdf', json:'application/json', csv:'text/csv', md:'text/markdown' }[ext] || 'text/plain';
  }
  function truncateText(text) {
    const s = String(text || '');
    return s.length > LIMITS.textChars
      ? { text: s.slice(0, LIMITS.textChars), truncated: true }
      : { text: s, truncated: false };
  }
  /** Text sent to model for a message: user text + extracted file contents. */
  function messageText(m) {
    let out = String(m.content || '');
    for (const a of m.attachments || []) {
      if (a.kind === 'text' || a.kind === 'pdf') {
        out += '\n\n[附件文件：' + a.name + (a.truncated ? '，内容过长已截断' : '') + ']\n```\n' + (a.text || '') + '\n```';
      } else if (a.kind === 'image') {
        out += '\n\n[附件图片：' + a.name + ']';
      }
    }
    return out.trim();
  }
  function imagesOf(m) { return (m.attachments || []).filter(a => a.kind === 'image' && a.dataUrl); }
  function dataUrlParts(dataUrl) {
    const m = /^data:([^;,]+);base64,(.*)$/s.exec(String(dataUrl || ''));
    return m ? { mime: m[1], base64: m[2] } : null;
  }
  function fmtSize(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(1) + ' MB';
  }
  /** Best-effort PDF text extraction (uncompressed Tj/TJ strings). Scanned PDFs yield ''. */
  function extractPdfText(latin1) {
    const out = [];
    const re = /\((?:\\.|[^\\)])*\)\s*(?:Tj|'|")|\[(?:[^\]]*)\]\s*TJ/g;
    let m;
    while ((m = re.exec(latin1)) && out.join(' ').length < LIMITS.textChars) {
      const strs = m[0].match(/\((?:\\.|[^\\)])*\)/g) || [];
      for (const s of strs) {
        out.push(s.slice(1, -1).replace(/\\([()\\])/g, '$1')
          .replace(/\\n/g, '\n').replace(/\\r/g, '').replace(/\\(\d{1,3})/g,
            (_x, o) => String.fromCharCode(parseInt(o, 8))));
      }
      out.push('\n');
    }
    return out.join('').replace(/[ \t]+\n/g, '\n').trim();
  }
  return { LIMITS, classify, validate, mimeFor, truncateText, messageText, imagesOf, dataUrlParts, fmtSize, extractPdfText };
});
