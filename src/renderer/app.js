'use strict';
const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Minimal safe Markdown: code blocks, inline code, bold/italic, headings, lists, links, quotes */
function md(src) {
  const blocks = [];
  let t = esc(src).replace(/```(\w*)\n([\s\S]*?)```/g, (_m, lang, code) => {
    blocks.push('<pre><button class="copy-btn">复制</button><code>' + code.replace(/\n$/, '') + '</code></pre>');
    return '\u0001' + (blocks.length - 1) + '\u0001';
  });
  t = t.replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|\W)\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  const lines = t.split('\n'); const out = []; let list = null;
  const closeList = () => { if (list) { out.push('</' + list + '>'); list = null; } };
  for (const line of lines) {
    const h = /^(#{1,4})\s+(.*)/.exec(line);
    const ul = /^\s*[-*]\s+(.*)/.exec(line);
    const ol = /^\s*\d+[.)]\s+(.*)/.exec(line);
    if (h) { closeList(); out.push('<h' + (h[1].length + 2) + '>' + h[2] + '</h' + (h[1].length + 2) + '>'); }
    else if (ul) { if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push('<li>' + ul[1] + '</li>'); }
    else if (ol) { if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push('<li>' + ol[1] + '</li>'); }
    else if (/^&gt;\s?/.test(line)) { closeList(); out.push('<blockquote>' + line.replace(/^&gt;\s?/, '') + '</blockquote>'); }
    else if (line.trim()) { closeList(); out.push('<p>' + line + '</p>'); }
    else closeList();
  }
  closeList();
  return out.join('').replace(/\u0001(\d+)\u0001/g, (_m, i) => blocks[+i]);
}

const COLORS = ['#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f', '#ff9f0a', '#30d158', '#64d2ff', '#ac8e68'];
function defaultState() {
  const g1 = uid(), g2 = uid(), g3 = uid();
  const mk = (groupId, name, emoji, color, prompt) => ({ id: uid(), groupId, name, emoji, color, systemPrompt: prompt,
    providerId: 'demo', model: 'gree-demo-1', temperature: 0.7, toolsEnabled: true, pinned: false, pinnedAt: null });
  const freeAgent = mk(g1, '免费助手（免Key直接用）', '🆓', COLORS[5],
    '你是 LilGree Agent 的免费助手，走免 Key 免费通道，回答简洁准确。如果用户问起限流或想用更强模型，告诉他：免费通道两次请求需间隔约 45 秒、每天约 100 次；长期不限量可装本地 Ollama（设置里有指南和检测按钮）；想要更强模型可到设置里免费领 Gemini / Groq / OpenRouter 的 Key（无需绑卡）。');
  freeAgent.providerId = 'pollinations'; freeAgent.model = 'openai-fast'; freeAgent.toolsEnabled = false;
  const agents = [
    freeAgent,
    mk(g1, '通用助手', '🤖', COLORS[0], '你是 LilGree Agent，一个乐于助人、回答简洁准确的中文 AI 助手。需要计算、查时间、抓网页或读写工作区文件时，主动调用工具。'),
    mk(g1, '代码专家', '💻', COLORS[1], '你是资深软件工程师。给出可运行代码、说明取舍、指出边界情况。默认中文解释，代码注释简洁。'),
    mk(g2, '研究员', '🔬', COLORS[2], '你是严谨的研究助理。先给结论，再给依据；不确定的事明确标注；善用 web_fetch 核查来源。'),
    mk(g3, '生活管家', '🏠', COLORS[5], '你是贴心的生活管家，帮用户规划日程、旅行、饮食与购物，语气轻松实用。'),
  ];
  return { theme: 'light',
    ui: { accent: '#0a84ff', fontSize: 14, sidebarWidth: 296, compact: false,
      bubbleStyle: 'rounded', wallpaper: 'none', themeMode: 'auto' },
    groups: [{ id: g1, name: '工作' }, { id: g2, name: '学习' }, { id: g3, name: '生活' }],
    agents, conversations: [], activeAgentId: agents[0].id, activeConvId: null,
    providerSettings: {}, maxIterations: 8 };
}

let state = defaultState();
let presets = [];
let keysInfo = { keys: {}, encrypted: true };
let account = { current: null, users: [] };
let streaming = null; // {runId, convId, el, text}
let pendingAttachments = [];
const ATT = window.LilGreeAttachments;

const agent = () => state.agents.find(a => a.id === state.activeAgentId) || state.agents[0];
const conv = () => state.conversations.find(c => c.id === state.activeConvId) || null;
async function save() { await window.api.saveState(state); }
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.hidden = false; setTimeout(() => el.hidden = true, 2600); }

function agentMatches(a, q) {
  if (!q) return true;
  const grp = (state.groups.find(g => g.id === a.groupId) || {}).name || '';
  return a.name.toLowerCase().includes(q) || grp.toLowerCase().includes(q) ||
    state.conversations.some(c => c.agentId === a.id && c.title.toLowerCase().includes(q));
}
function renderAgentRow(a, container, q, showGroup) {
  const ad = document.createElement('div');
  ad.className = 'agent' + (a.id === state.activeAgentId ? ' active' : '') + (a.pinned ? ' pinned' : '');
  ad.style.setProperty('--agent-tint', a.color || '#8e8e93');
  const grp = showGroup ? (state.groups.find(g => g.id === a.groupId) || {}).name : null;
  ad.innerHTML = agentAvatarHtml(a) +
    '<div style="min-width:0"><div class="nm">' + esc(a.name) + (a.pinned ? ' <span class="pin-mark" title="已置顶">📌</span>' : '') + '</div>' +
    '<div class="md">' + esc(grp ? grp + ' · ' + a.model : a.model) + '</div></div>' +
    '<div class="ops"><button data-act="pin" class="' + (a.pinned ? 'pin-on' : '') + '" data-tip="' +
      (a.pinned ? '取消置顶这个 Agent' : '置顶这个 Agent 到侧边栏顶部') + '">📌</button>' +
    '<button data-act="new-conv" data-tip="与这个 Agent 开始新对话（Ctrl/⌘+N）">＋</button>' +
    '<button data-act="edit" data-tip="编辑 Agent：名称、人设、模型与工具">✎</button>' +
    '<button data-act="del" data-tip="删除这个 Agent 及其对话">🗑</button></div>';
  ad.onclick = e => { if (e.target.closest('.ops')) return; state.activeAgentId = a.id;
    const first = state.conversations.find(c => c.agentId === a.id); state.activeConvId = first ? first.id : null;
    save(); renderAll(); };
  ad.querySelector('[data-act=pin]').onclick = () => {
    a.pinned = !a.pinned; a.pinnedAt = a.pinned ? Date.now() : null;
    save(); renderTree(); toast(a.pinned ? '已置顶「' + a.name + '」' : '已取消置顶「' + a.name + '」');
  };
  ad.querySelector('[data-act=new-conv]').onclick = () => { state.activeAgentId = a.id; newConversation(); };
  ad.querySelector('[data-act=edit]').onclick = () => agentModal(a);
  ad.querySelector('[data-act=del]').onclick = () => {
    if (state.agents.length <= 1) return toast('至少保留一个 Agent');
    state.agents = state.agents.filter(x => x.id !== a.id);
    state.conversations = state.conversations.filter(c => c.agentId !== a.id);
    if (state.activeAgentId === a.id) state.activeAgentId = state.agents[0].id;
    save(); renderAll();
  };
  container.appendChild(ad);
  if (a.id === state.activeAgentId || q) {
    for (const c of state.conversations.filter(c => c.agentId === a.id && (!q || c.title.toLowerCase().includes(q)))) {
      const cd = document.createElement('div');
      cd.className = 'conv' + (c.id === state.activeConvId ? ' active' : '');
      cd.innerHTML = '<span class="t">💬 ' + esc(c.title) + '</span><button data-tip="重命名对话">✎</button><button data-tip="删除这条对话">🗑</button>';
      cd.onclick = e => { if (e.target.tagName === 'BUTTON') return;
        state.activeAgentId = a.id; state.activeConvId = c.id; save(); renderAll(); };
      const [ren, del] = cd.querySelectorAll('button');
      ren.onclick = () => promptModal('重命名对话', c.title, v => { c.title = v; save(); renderTree(); });
      del.onclick = () => { state.conversations = state.conversations.filter(x => x.id !== c.id);
        if (state.activeConvId === c.id) state.activeConvId = null; save(); renderAll(); };
      container.appendChild(cd);
    }
  }
}
function renderTree() {
  const q = $('#search').value.trim().toLowerCase();
  const tree = $('#tree'); tree.innerHTML = '';
  // Pinned section: individual agents pinned to the very top
  const pinned = state.agents.filter(a => a.pinned && agentMatches(a, q))
    .sort((x, y) => (y.pinnedAt || 0) - (x.pinnedAt || 0));
  if (pinned.length) {
    const pd = document.createElement('div'); pd.className = 'group pinned-group';
    pd.innerHTML = '<div class="group-head"><span class="group-ico">📌</span><span>置顶</span>' +
      '<span class="group-count">' + pinned.length + '</span><span class="sp"></span></div><div class="group-body"></div>';
    const body = pd.querySelector('.group-body');
    for (const a of pinned) renderAgentRow(a, body, q, true);
    tree.appendChild(pd);
  }
  for (const g of state.groups) {
    const groupHit = q && g.name.toLowerCase().includes(q);
    const agents = state.agents.filter(a => a.groupId === g.id && !a.pinned && (groupHit || agentMatches(a, q)));
    const total = state.agents.filter(a => a.groupId === g.id).length;
    if (q && !agents.length) continue;
    const gd = document.createElement('div'); gd.className = 'group';
    gd.innerHTML = '<div class="group-head"><span>' + esc(g.name) + '</span>' +
      '<span class="group-count">' + total + '</span><span class="sp"></span>' +
      '<button data-act="rename-group" data-tip="重命名这个分组">✎</button><button data-act="del-group" data-tip="删除这个分组（Agent 移到未分组）">🗑</button></div><div class="group-body"></div>';
    gd.querySelector('[data-act=rename-group]').onclick = () => promptModal('重命名分组', g.name, v => { g.name = v; save(); renderTree(); });
    gd.querySelector('[data-act=del-group]').onclick = () => {
      if (state.agents.some(a => a.groupId === g.id)) return toast('分组里还有 Agent，先移走或删除它们');
      state.groups = state.groups.filter(x => x.id !== g.id); save(); renderTree();
    };
    const body = gd.querySelector('.group-body');
    if (!agents.length) body.innerHTML = '<div class="group-empty">' +
      (total ? '本组 Agent 已全部置顶' : '暂无 Agent，点上方「新建 Agent」添加') + '</div>';
    for (const a of agents) renderAgentRow(a, body, q, false);
    tree.appendChild(gd);
  }
  if (q && !tree.children.length)
    tree.innerHTML = '<div class="group-empty search-empty">🔍 没有匹配的分组 / Agent / 对话</div>';
}

function renderTop() {
  const a = agent(); if (!a) return;
  $('#agentTitle').textContent = a.emoji + ' ' + a.name + (conv() ? ' · ' + conv().title : '');
  const preset = presets.find(p => p.id === a.providerId) || {};
  $('#modelPickerBtn').innerHTML = '<span class="vendor-badge" style="--vc:' + esc(preset.color || '#8e8e93') + '">' +
    esc(preset.icon || '🤖') + '</span><span class="model-picker-name">' + esc(a.model) + '</span><span aria-hidden="true">›</span>';
}

function bubbleEl(role, html, a) {
  const d = document.createElement('div'); d.className = 'msg ' + role;
  const u = account.current;
  d.innerHTML = (role === 'user'
    ? avatarHtml(u || { emoji: '🧑', color: '#30d158' })
    : agentAvatarHtml(a || { emoji: '🤖', color: '#0a84ff' }))
    + '<div class="bubble">' + html + '</div>';
  d.querySelectorAll('.copy-btn').forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.nextElementSibling.textContent); toast('已复制代码'); });
  return d;
}
function renderMessages() {
  const box = $('#messages'); box.innerHTML = '';
  const c = conv(); const a = agent();
  if (!c || !c.messages.length) {
    box.innerHTML = '<div class="empty"><div class="big">' + (a.avatarDataUrl
      ? '<img class="empty-avatar" src="' + esc(a.avatarDataUrl) + '" alt="">' : esc(a.emoji)) +
      '</div><h1>' + esc(a.name) + '</h1>' +
      '<div>多模型 · 工具调用 · 分组管理。默认「免费助手」免 Key 直接下载就能聊；长期不限量装本地 Ollama，更强模型可免费领 Key（见设置）。</div>' +
      '<div class="chips"><button>计算 (12+8)*3^2</button><button>现在几点？</button><button>帮我写一首关于秋天的短诗</button></div></div>';
    box.querySelectorAll('.chips button').forEach(b => b.onclick = () => { $('#input').value = b.textContent; send(); });
    return;
  }
  for (const m of c.messages) {
    if (m.role === 'tool-note') { const d = document.createElement('div'); d.className = 'tool-note'; d.textContent = m.content; box.appendChild(d); }
    else if (m.role === 'user' || m.role === 'assistant') {
      const atts = (m.attachments || []).map(x => x.kind === 'image'
        ? '<img src="' + x.dataUrl + '" alt="' + esc(x.name) + '">'
        : '<span class="file-tag">' + (x.kind === 'pdf' ? '📕' : '📄') + ' ' + esc(x.name) +
          ' <small>' + ATT.fmtSize(x.size || 0) + '</small></span>').join('');
      box.appendChild(bubbleEl(m.role,
        (atts ? '<div class="msg-atts">' + atts + '</div>' : '') + md(m.content), a));
    }
    if (m.usage) { const u = document.createElement('div'); u.className = 'usage';
      u.textContent = 'tokens: ' + JSON.stringify(m.usage); box.appendChild(u); }
  }
  box.scrollTop = box.scrollHeight;
}
const WALLPAPERS = {
  none: 'none',
  aurora: 'linear-gradient(160deg,rgba(94,92,230,.16),rgba(48,209,88,.10) 55%,rgba(10,132,255,.14))',
  sunset: 'linear-gradient(160deg,rgba(255,159,10,.16),rgba(255,55,95,.10) 60%,rgba(191,90,242,.13))',
  ocean: 'linear-gradient(160deg,rgba(100,210,255,.18),rgba(10,132,255,.10) 60%,rgba(94,92,230,.12))',
  graphite: 'linear-gradient(160deg,rgba(127,127,127,.16),rgba(127,127,127,.05))',
};
function applyUi() {
  const ui = Object.assign({ accent: '#0a84ff', fontSize: 14, sidebarWidth: 296, compact: false,
    bubbleStyle: 'rounded', wallpaper: 'none', themeMode: 'auto' }, state.ui || {});
  state.ui = ui;
  const root = document.documentElement.style;
  root.setProperty('--accent', ui.accent);
  root.setProperty('--accent-soft', ui.accent + '26');
  root.setProperty('--font-size', ui.fontSize + 'px');
  root.setProperty('--sidebar-w', ui.sidebarWidth + 'px');
  root.setProperty('--wallpaper', WALLPAPERS[ui.wallpaper] || 'none');
  const dark = ui.themeMode === 'dark' ||
    (ui.themeMode === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.body.classList.toggle('dark', dark);
  document.body.classList.toggle('compact', !!ui.compact);
  document.body.classList.toggle('bubble-minimal', ui.bubbleStyle === 'minimal');
  document.body.classList.toggle('bubble-outline', ui.bubbleStyle === 'outline');
  state.theme = dark ? 'dark' : 'light';
}
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { applyUi(); });
const validAvatar = v => v && String(v).length <= 400000 &&
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(v)) ? String(v) : null;
function avatarHtml(profile, size) {
  const img = profile && validAvatar(profile.avatarDataUrl);
  if (img) return '<div class="avatar avatar-img"><img src="' + esc(img) + '" alt=""></div>';
  const label = profile ? (profile.emoji || (profile.displayName || '?').slice(0, 1).toUpperCase()) : '👤';
  const bg = profile ? profile.color : 'rgba(127,127,127,.45)';
  return '<div class="avatar" style="background:' + esc(bg) + '">' + esc(label) + '</div>';
}
function agentAvatarHtml(a) {
  const img = a && validAvatar(a.avatarDataUrl);
  if (img) return '<div class="avatar avatar-img"><img src="' + esc(img) + '" alt=""></div>';
  return '<div class="avatar" style="background:' + esc(a ? a.color : '#0a84ff') + '">' + esc(a ? a.emoji : '🤖') + '</div>';
}
/* Custom avatar: pick local image -> square crop (drag to move, slider to
   zoom) -> 256x256 data URL persisted locally (account / agent state). */
function pickAvatarImage(onDone) {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/png,image/jpeg,image/webp,image/gif';
  input.onchange = () => {
    const file = input.files && input.files[0]; if (!file) return;
    if (file.size > 8 * 1024 * 1024) return toast('头像图片不能超过 8MB');
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); cropAvatar(img, onDone); };
    img.onerror = () => { URL.revokeObjectURL(url); toast('图片读取失败，换一张试试'); };
    img.src = url;
  };
  input.click();
}
function cropAvatar(img, onDone) {
  const SIZE = 280;
  const wrap = document.createElement('div'); wrap.className = 'crop-backdrop';
  wrap.innerHTML = '<div class="crop-card" role="dialog" aria-modal="true" aria-label="裁剪头像">' +
    '<h3>裁剪头像</h3><p class="note">拖动图片调整位置，滑杆缩放；方形区域即最终头像。</p>' +
    '<canvas width="' + SIZE + '" height="' + SIZE + '"></canvas>' +
    '<input type="range" min="1" max="3" step="0.01" value="1" aria-label="缩放">' +
    '<div class="modal-actions"><button data-crop-cancel>取消</button>' +
    '<button class="primary" data-crop-ok>使用这张头像</button></div></div>';
  document.body.appendChild(wrap);
  const canvas = wrap.querySelector('canvas'), ctx = canvas.getContext('2d');
  const range = wrap.querySelector('input[type=range]');
  let zoom = 1, ox = 0, oy = 0, drag = null;
  const base = Math.max(SIZE / img.naturalWidth, SIZE / img.naturalHeight);
  function clamp() {
    const w = img.naturalWidth * base * zoom, h = img.naturalHeight * base * zoom;
    ox = Math.min(0, Math.max(SIZE - w, ox)); oy = Math.min(0, Math.max(SIZE - h, oy));
  }
  function draw(c, size) {
    const k = size / SIZE, w = img.naturalWidth * base * zoom, h = img.naturalHeight * base * zoom;
    c.clearRect(0, 0, size, size); c.drawImage(img, ox * k, oy * k, w * k, h * k);
  }
  function render() { clamp(); draw(ctx, SIZE); }
  ox = (SIZE - img.naturalWidth * base) / 2; oy = (SIZE - img.naturalHeight * base) / 2; render();
  range.oninput = () => { const cx = (SIZE / 2 - ox) / zoom, cy = (SIZE / 2 - oy) / zoom;
    zoom = parseFloat(range.value); ox = SIZE / 2 - cx * zoom; oy = SIZE / 2 - cy * zoom; render(); };
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX - ox, y: e.clientY - oy };
    canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag) return;
    ox = e.clientX - drag.x; oy = e.clientY - drag.y; render(); });
  canvas.addEventListener('pointerup', () => { drag = null; });
  const close = () => wrap.remove();
  wrap.querySelector('[data-crop-cancel]').onclick = close;
  wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  wrap.querySelector('[data-crop-ok]').onclick = () => {
    const out = document.createElement('canvas'); out.width = out.height = 256;
    draw(out.getContext('2d'), 256);
    let dataUrl = out.toDataURL('image/jpeg', 0.88);
    if (dataUrl.length > 380000) dataUrl = out.toDataURL('image/jpeg', 0.7);
    close(); onDone(dataUrl);
  };
}
/* Avatar edit row used by agent + account modals. get/set hold the data URL. */
function avatarEditHtml(id, current, fallbackHtml) {
  return '<div class="avatar-edit"><span id="' + id + 'Preview">' +
    (validAvatar(current) ? '<div class="avatar avatar-img avatar-lg"><img src="' + esc(current) + '" alt=""></div>' : fallbackHtml) +
    '</span><div class="avatar-edit-btns">' +
    '<button type="button" id="' + id + 'Upload" data-tip="从本机上传图片作头像，方形裁剪后只存本机">上传头像</button>' +
    '<button type="button" id="' + id + 'Remove" data-tip="移除自定义头像，恢复 Emoji 头像"' +
    (validAvatar(current) ? '' : ' hidden') + '>移除</button></div></div>';
}
function wireAvatarEdit(id, get, set, fallbackHtml) {
  const refresh = () => { const cur = get();
    $('#' + id + 'Preview').innerHTML = validAvatar(cur)
      ? '<div class="avatar avatar-img avatar-lg"><img src="' + esc(cur) + '" alt=""></div>' : fallbackHtml();
    $('#' + id + 'Remove').hidden = !validAvatar(cur); };
  $('#' + id + 'Upload').onclick = () => pickAvatarImage(d => { set(d); refresh(); });
  $('#' + id + 'Remove').onclick = () => { set(null); refresh(); };
  return refresh;
}
function renderAccountCard() {
  const btn = $('#accountBtn'); if (!btn) return;
  const u = account.current;
  const top = $('#topAccountBtn'); if (top) top.innerHTML = avatarHtml(u);
  btn.innerHTML = avatarHtml(u) + '<div style="min-width:0"><div class="ac-name">' +
    esc(u ? u.displayName : '访客模式') + '</div></div><span class="ac-chev">›</span>';
  btn.setAttribute('data-tip', u ? '@' + u.username + ' · 本地账号，点击管理账号' : '点击登录 / 注册（可选，数据只存本机）');
}
function renderAll() { applyUi(); renderAccountCard(); renderTree(); renderTop(); renderMessages(); }

function newConversation() {
  const c = { id: uid(), agentId: agent().id, title: '新对话', messages: [], createdAt: Date.now() };
  state.conversations.unshift(c); state.activeConvId = c.id; save(); renderAll(); $('#input').focus();
  return c;
}


/* ---------- Attachments: button / drag-drop / paste ---------- */
function renderAttachChips() {
  const box = $('#attachChips');
  box.hidden = !pendingAttachments.length;
  box.innerHTML = pendingAttachments.map((a, i) =>
    '<div class="attach-chip">' +
    (a.kind === 'image' ? '<img src="' + a.dataUrl + '" alt="">'
      : '<div class="fi">' + (a.kind === 'pdf' ? '📕' : '📄') + '</div>') +
    '<div style="min-width:0"><div class="fn">' + esc(a.name) + '</div>' +
    '<div class="fs">' + ATT.fmtSize(a.size) + (a.truncated ? ' · 已截断' : '') + '</div></div>' +
    '<button class="rm" data-rm="' + i + '" data-tip="移除这个附件">✕</button></div>').join('');
  box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
    pendingAttachments.splice(+b.dataset.rm, 1); renderAttachChips(); });
}
const readAsDataUrl = f => new Promise((res, rej) => {
  const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
async function shrinkImage(file, dataUrl) {
  // Downscale big images (max 1568px, JPEG) so history stays light; keep PNG/GIF small ones as-is.
  if (file.size <= 600 * 1024) return dataUrl;
  try {
    const img = new Image(); img.src = dataUrl; await img.decode();
    const scale = Math.min(1, 1568 / Math.max(img.width, img.height));
    if (scale === 1 && file.size <= 1500 * 1024) return dataUrl;
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', 0.85);
  } catch { return dataUrl; }
}
async function pdfText(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  let latin = ''; for (let i = 0; i < buf.length; i += 8192)
    latin += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
  let text = ATT.extractPdfText(latin);
  if (text.length < 40 && typeof DecompressionStream !== 'undefined') {
    // Try inflating FlateDecode streams (most generated PDFs)
    const parts = [];
    const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g; let m;
    while ((m = re.exec(latin)) && parts.join(' ').length < ATT.LIMITS.textChars) {
      try {
        const raw = Uint8Array.from(m[1], c => c.charCodeAt(0));
        const ds = new DecompressionStream('deflate');
        const out = await new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer();
        const u = new Uint8Array(out); let t = '';
        for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
        const got = ATT.extractPdfText(t); if (got) parts.push(got);
      } catch { /* not flate / image stream */ }
    }
    if (parts.join(' ').length > text.length) text = parts.join('\n');
  }
  return text;
}
async function addFiles(fileList) {
  for (const file of [...fileList]) {
    const err = ATT.validate(file, pendingAttachments.length);
    if (err) { toast(err); continue; }
    const kind = ATT.classify(file);
    try {
      if (kind === 'image') {
        const dataUrl = await shrinkImage(file, await readAsDataUrl(file));
        pendingAttachments.push({ kind, name: file.name || '图片.png', mime: ATT.mimeFor(file),
          size: file.size, dataUrl });
      } else if (kind === 'pdf') {
        const raw = await pdfText(file);
        if (!raw) { toast(file.name + '：没提取到文字（可能是扫描版 PDF），已按文件名发送'); }
        const { text, truncated } = ATT.truncateText(raw || '（未能提取文字，可能是扫描版 PDF）');
        pendingAttachments.push({ kind, name: file.name, mime: 'application/pdf', size: file.size, text, truncated });
      } else {
        const { text, truncated } = ATT.truncateText(await file.text());
        pendingAttachments.push({ kind, name: file.name, mime: ATT.mimeFor(file), size: file.size, text, truncated });
      }
    } catch (e) { toast('读取 ' + file.name + ' 失败：' + e.message); }
  }
  renderAttachChips();
  if (pendingAttachments.length) $('#input').focus();
}

async function send() {
  const text = $('#input').value.trim();
  if ((!text && !pendingAttachments.length) || streaming) return;
  const attachments = pendingAttachments; pendingAttachments = []; renderAttachChips();
  $('#input').value = '';
  const a = agent();
  let c = conv(); if (!c || c.agentId !== a.id) c = newConversation();
  c.messages.push({ role: 'user', content: text || '（附件）', attachments: attachments.length ? attachments : undefined });
  if (c.title === '新对话') c.title = (text || attachments[0].name).slice(0, 28);
  if (a.providerId === 'pollinations' && attachments.some(x => x.kind === 'image'))
    toast('免费通道是纯文本，图片不会发送；看图请切 Gemini / OpenAI / Claude');
  renderAll();
  const runId = uid();
  const el = bubbleEl('assistant', '<em>思考中…</em>', a);
  $('#messages').appendChild(el); $('#messages').scrollTop = $('#messages').scrollHeight;
  streaming = { runId, convId: c.id, el, text: '' };
  $('#sendBtn').hidden = true; $('#stopBtn').hidden = false;
  const preset = presets.find(p => p.id === a.providerId);
  const ps = state.providerSettings[a.providerId] || {};
  await window.api.runChat({ runId, providerId: a.providerId, model: a.model,
    baseUrl: ps.baseUrl || (preset && preset.baseUrl) || '', systemPrompt: a.systemPrompt,
    history: c.messages.filter(m => m.role === 'user' || m.role === 'assistant').map(m => ({ role: m.role, content: m.content, attachments: m.attachments })),
    temperature: a.temperature, toolsEnabled: a.toolsEnabled, maxIterations: state.maxIterations });
}
function finishStream(finalText, usage) {
  if (!streaming) return;
  const c = state.conversations.find(x => x.id === streaming.convId);
  if (c) c.messages.push({ role: 'assistant', content: finalText, usage: usage || undefined });
  streaming = null; $('#sendBtn').hidden = false; $('#stopBtn').hidden = true;
  save(); renderAll();
}
window.api.onChatEvent(ev => {
  if (!streaming || ev.runId !== streaming.runId) {
    if (ev.type === 'approval') approvalModal(ev);
    return;
  }
  if (ev.type === 'token') {
    streaming.text += ev.text;
    streaming.el.querySelector('.bubble').innerHTML = md(streaming.text);
    $('#messages').scrollTop = $('#messages').scrollHeight;
  } else if (ev.type === 'status') {
    if (!streaming.text) streaming.el.querySelector('.bubble').innerHTML = '<em>' + esc(ev.message) + '</em>';
  } else if (ev.type === 'tool_start') {
    const d = document.createElement('div'); d.className = 'tool-note';
    d.textContent = '🔧 调用工具 ' + ev.name + ' ' + JSON.stringify(ev.args);
    $('#messages').insertBefore(d, streaming.el);
    const c = conv(); if (c) c.messages.push({ role: 'tool-note', content: d.textContent });
  } else if (ev.type === 'tool_end') {
    const d = document.createElement('div'); d.className = 'tool-note';
    d.textContent = '↩️ ' + ev.name + ' 结果：' + String(ev.result).slice(0, 300);
    $('#messages').insertBefore(d, streaming.el);
    const c = conv(); if (c) c.messages.push({ role: 'tool-note', content: d.textContent });
  } else if (ev.type === 'approval') approvalModal(ev);
  else if (ev.type === 'done') finishStream(ev.content || streaming.text, ev.usage);
  else if (ev.type === 'error') finishStream((streaming.text ? streaming.text + '\n\n' : '') + '⚠️ ' + ev.message);
});

/* ---------- Modals ---------- */
function openModal(title, bodyHtml) {
  $('#modalTitle').textContent = title; $('#modalBody').innerHTML = bodyHtml; $('#modalBackdrop').hidden = false;
}
function closeModal() { $('#modalBackdrop').hidden = true; }
$('#modalClose').onclick = closeModal;
$('#modalBackdrop').addEventListener('click', e => { if (e.target.id === 'modalBackdrop') closeModal(); });

function promptModal(title, value, onOk) {
  openModal(title, '<div class="field"><input id="pmInput" value="' + esc(value) + '"></div>' +
    '<div class="modal-actions"><button id="pmCancel">取消</button><button id="pmOk" class="primary">确定</button></div>');
  $('#pmInput').focus(); $('#pmInput').select();
  $('#pmCancel').onclick = closeModal;
  $('#pmOk').onclick = () => { const v = $('#pmInput').value.trim(); if (v) { closeModal(); onOk(v); } };
}
function approvalModal(ev) {
  openModal('⚠️ Agent 请求写入文件',
    '<p class="note">Agent 想写入工作区文件 <strong>' + esc(ev.action.path) + '</strong>，内容预览：</p>' +
    '<pre style="background:var(--code);padding:12px;border-radius:10px;overflow:auto">' + esc(ev.action.preview) + '</pre>' +
    '<div class="modal-actions"><button id="apNo">拒绝</button><button id="apYes" class="primary">允许写入</button></div>');
  $('#apNo').onclick = () => { window.api.answerApproval(ev.approvalId, false); closeModal(); };
  $('#apYes').onclick = () => { window.api.answerApproval(ev.approvalId, true); closeModal(); };
}
function agentModal(existing) {
  const a = existing || { name: '新 Agent', emoji: '✨', color: COLORS[state.agents.length % COLORS.length],
    groupId: state.groups[0].id, systemPrompt: '你是一个乐于助人的中文 AI 助手。', providerId: 'pollinations',
    model: 'openai-fast', temperature: 0.7, toolsEnabled: true };
  openModal(existing ? '编辑 Agent' : '新建 Agent',
    '<div class="row"><div class="field"><label>名称</label><input id="agName" value="' + esc(a.name) + '"></div>' +
    '<div class="field"><label>头像 Emoji</label><input id="agEmoji" value="' + esc(a.emoji) + '"></div>' +
    '<div class="field"><label>颜色</label><input id="agColor" type="color" value="' + esc(a.color) + '"></div></div>' +
    '<div class="row"><div class="field"><label>分组</label><select id="agGroup">' +
      state.groups.map(g => '<option value="' + g.id + '"' + (g.id === a.groupId ? ' selected' : '') + '>' + esc(g.name) + '</option>').join('') + '</select></div>' +
    '<div class="field"><label>供应商</label><select id="agProvider">' +
      presets.map(p => '<option value="' + p.id + '"' + (p.id === a.providerId ? ' selected' : '') + '>' + esc(p.label) + '</option>').join('') + '</select></div>' +
    '<div class="field"><label>模型</label><input id="agModel" value="' + esc(a.model) + '"></div></div>' +
    '<div class="row"><div class="field"><label>温度 <span id="agTempV">' + a.temperature + '</span></label>' +
      '<input id="agTemp" type="range" min="0" max="2" step="0.1" value="' + a.temperature + '"></div>' +
    '<div class="field"><label>工具调用</label><select id="agTools"><option value="1"' + (a.toolsEnabled ? ' selected' : '') + '>开启</option>' +
      '<option value="0"' + (!a.toolsEnabled ? ' selected' : '') + '>关闭</option></select></div></div>' +
    '<div class="field"><label>自定义头像（可选，本地上传）</label>' +
      avatarEditHtml('agAvatar', a.avatarDataUrl,
        '<div class="avatar avatar-lg" style="background:' + esc(a.color) + '">' + esc(a.emoji) + '</div>') + '</div>' +
    '<div class="field"><label>系统提示词 (人设)</label><textarea id="agPrompt" rows="4">' + esc(a.systemPrompt) + '</textarea></div>' +
    '<div class="modal-actions"><button id="agCancel">取消</button><button id="agOk" class="primary">保存</button></div>');
  $('#agTemp').oninput = e => $('#agTempV').textContent = e.target.value;
  $('#agProvider').onchange = e => { const p = presets.find(x => x.id === e.target.value); if (p && p.models[0]) $('#agModel').value = p.models[0]; };
  let agAvatar = validAvatar(a.avatarDataUrl);
  wireAvatarEdit('agAvatar', () => agAvatar, v => { agAvatar = v; },
    () => '<div class="avatar avatar-lg" style="background:' + esc($('#agColor').value) + '">' + esc($('#agEmoji').value || '🤖') + '</div>');
  $('#agCancel').onclick = closeModal;
  $('#agOk').onclick = () => {
    Object.assign(a, { name: $('#agName').value.trim() || a.name, emoji: $('#agEmoji').value.trim() || '🤖',
      color: $('#agColor').value, groupId: $('#agGroup').value, providerId: $('#agProvider').value,
      model: $('#agModel').value.trim(), temperature: parseFloat($('#agTemp').value),
      toolsEnabled: $('#agTools').value === '1', systemPrompt: $('#agPrompt').value, avatarDataUrl: agAvatar });
    if (!existing) { a.id = uid(); state.agents.push(a); state.activeAgentId = a.id; state.activeConvId = null; }
    closeModal(); save(); renderAll();
  };
}

/* ---------- Account (local only) ---------- */
function accountModal() {
  const u = account.current;
  if (u) {
    openModal('账号',
      '<div class="account-hero">' + avatarHtml(u) +
      '<div class="nm">' + esc(u.displayName) + '</div>' +
      '<div class="note">@' + esc(u.username) + ' · 本地账号，数据只存本机</div></div>' +
      '<div class="field"><label>自定义头像（可选，本地上传）</label>' +
        avatarEditHtml('acAvatar', u.avatarDataUrl, avatarHtml({ ...u, avatarDataUrl: null })) + '</div>' +
      '<div class="row"><div class="field"><label>显示名称</label><input id="acName" value="' + esc(u.displayName) + '"></div>' +
      '<div class="field"><label>头像 Emoji（留空用首字母）</label><input id="acEmoji" value="' + esc(u.emoji || '') + '" placeholder="如 🦊"></div>' +
      '<div class="field"><label>头像颜色</label><input id="acColor" type="color" value="' + esc(u.color) + '"></div></div>' +
      (account.users.length > 1 ? '<div class="section-title">切换账号</div>' +
        account.users.filter(x => x.id !== u.id).map(x =>
          '<div class="user-row" data-switch="' + esc(x.username) + '">' + avatarHtml(x) +
          '<div><div style="font-weight:600">' + esc(x.displayName) + '</div><div class="note">@' + esc(x.username) + ' · 点击后输入密码登录</div></div></div>').join('') : '') +
      '<div class="section-title">第三方登录</div>' +
      '<button class="oauth-btn" disabled>GitHub 登录 <span class="soon">即将推出</span></button>' +
      '<button class="oauth-btn" disabled>Google 登录 <span class="soon">即将推出</span></button>' +
      '<div class="modal-actions"><button id="acLogout">退出登录（回到访客）</button>' +
      '<button id="acSave" class="primary">保存资料</button></div>');
    let acAvatar = validAvatar(u.avatarDataUrl);
    wireAvatarEdit('acAvatar', () => acAvatar, v => { acAvatar = v; },
      () => avatarHtml({ emoji: $('#acEmoji').value.trim() || null, displayName: $('#acName').value, color: $('#acColor').value }));
    document.querySelectorAll('[data-switch]').forEach(el => el.onclick = () => accountAuthModal('login', el.dataset.switch));
    $('#acLogout').onclick = async () => { account = await window.api.logoutAccount(); closeModal(); renderAll(); toast('已退出，当前为访客模式'); };
    $('#acSave').onclick = async () => {
      const r = await window.api.updateAccount({ displayName: $('#acName').value, emoji: $('#acEmoji').value.trim(), color: $('#acColor').value, avatarDataUrl: acAvatar });
      if (r.ok) { account = r; closeModal(); renderAll(); toast('资料已保存'); } else toast(r.error);
    };
  } else accountAuthModal('login', '');
}
function accountAuthModal(mode, presetUser) {
  const isReg = mode === 'register';
  openModal(isReg ? '注册本地账号' : '登录',
    '<div class="account-hero"><div class="avatar" style="background:linear-gradient(145deg,var(--accent),#5e5ce6)">L</div>' +
    '<div class="nm">LilGree Agent</div><div class="note">本地账号 · 密码经加盐哈希，只存本机，永不上传。登录可选，访客模式功能完整。</div></div>' +
    '<div class="seg" style="margin:16px 0"><button id="acTabLogin" class="' + (!isReg ? 'sel' : '') + '">登录</button>' +
    '<button id="acTabReg" class="' + (isReg ? 'sel' : '') + '">注册</button></div>' +
    '<div class="field"><label>用户名</label><input id="acUser" autocomplete="username" value="' + esc(presetUser || '') + '" placeholder="2–24 位"></div>' +
    (isReg ? '<div class="field"><label>显示名称（可选）</label><input id="acDisp" placeholder="如 gree"></div>' : '') +
    '<div class="field"><label>密码</label><input id="acPass" type="password" autocomplete="' + (isReg ? 'new-password' : 'current-password') + '" placeholder="至少 6 位"></div>' +
    '<div class="err" id="acErr"></div>' +
    '<button class="oauth-btn" disabled>GitHub 登录 <span class="soon">即将推出</span></button>' +
    '<button class="oauth-btn" disabled>Google 登录 <span class="soon">即将推出</span></button>' +
    '<div class="modal-actions"><button id="acGuest">访客模式继续</button>' +
    '<button id="acGo" class="primary">' + (isReg ? '注册并登录' : '登录') + '</button></div>');
  $('#acTabLogin').onclick = () => accountAuthModal('login', $('#acUser').value);
  $('#acTabReg').onclick = () => accountAuthModal('register', $('#acUser').value);
  $('#acGuest').onclick = closeModal;
  const go = async () => {
    const username = $('#acUser').value.trim(), password = $('#acPass').value;
    const r = isReg
      ? await window.api.registerAccount({ username, password, displayName: ($('#acDisp') || {}).value || username })
      : await window.api.loginAccount(username, password);
    if (r.ok) { account = r; closeModal(); renderAll(); toast('欢迎，' + account.current.displayName); }
    else $('#acErr').textContent = r.error || '操作失败';
  };
  $('#acGo').onclick = go;
  $('#acPass').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  $('#acUser').focus();
}

/* Settings -> Agent 头像: single entry; click opens a picker window,
   choose one agent, then upload/remove its avatar there. */
function agentAvatarPicker() {
  const wrap = document.createElement('div'); wrap.className = 'crop-backdrop';
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  const groupName = a => { const g = state.groups.find(x => x.id === a.groupId); return g ? g.name : ''; };
  function showPicker() {
    wrap.innerHTML = '<div class="crop-card picker-card" role="dialog" aria-modal="true" aria-label="选择 Agent">' +
      '<h3>Agent 头像</h3><p class="note">选择一个 Agent，再上传它的自定义头像。</p>' +
      '<div class="picker-list">' + state.agents.map(a =>
        '<button type="button" class="picker-row" data-pick="' + esc(a.id) + '" data-tip="为「' + esc(a.name) + '」设置头像">' +
        agentAvatarHtml(a) + '<span class="picker-meta"><strong>' + esc(a.name) + '</strong>' +
        '<small>' + esc(groupName(a)) + (validAvatar(a.avatarDataUrl) ? ' · 已有自定义头像' : '') + '</small></span>' +
        '<span class="ac-chev">›</span></button>').join('') + '</div>' +
      '<div class="modal-actions"><button data-picker-close>关闭</button></div></div>';
    wrap.querySelector('[data-picker-close]').onclick = close;
    wrap.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {
      const a = state.agents.find(x => x.id === b.dataset.pick); if (a) showEditor(a);
    });
  }
  function showEditor(a) {
    wrap.innerHTML = '<div class="crop-card picker-card" role="dialog" aria-modal="true" aria-label="设置 Agent 头像">' +
      '<h3>' + esc(a.name) + '</h3><p class="note">' + esc(groupName(a)) + ' · 自定义头像只存本机</p>' +
      '<div class="picker-editor">' + avatarEditHtml('pickAvatar', a.avatarDataUrl,
        '<div class="avatar avatar-lg" style="background:' + esc(a.color) + '">' + esc(a.emoji) + '</div>') + '</div>' +
      '<div class="modal-actions"><button data-picker-back>‹ 返回选择</button>' +
      '<button class="primary" data-picker-close>完成</button></div></div>';
    wireAvatarEdit('pickAvatar', () => a.avatarDataUrl,
      v => { a.avatarDataUrl = v; save(); renderAll(); toast(v ? '头像已保存' : '已恢复 Emoji 头像'); },
      () => '<div class="avatar avatar-lg" style="background:' + esc(a.color) + '">' + esc(a.emoji) + '</div>');
    wrap.querySelector('[data-picker-back]').onclick = showPicker;
    wrap.querySelector('[data-picker-close]').onclick = close;
  }
  showPicker();
}


/* ---------- API / model selection: single entry -> type -> vendor -> model+key ---------- */
async function apiModal(view, presetId) {
  keysInfo = await window.api.getKeys();
  const badge = p => '<span class="vendor-badge" style="--vc:' + esc(p.color || '#8e8e93') + '">' + esc(p.icon || '🤖') + '</span>';
  const statusDot = p => (p.noKey || p.id === 'ollama' || keysInfo.keys[p.id])
    ? '<span class="api-dot on" data-tip="已可用"></span>' : '<span class="api-dot" data-tip="未填 Key"></span>';
  const vendorCard = p => '<div class="vendor-card" role="button" tabindex="0" data-vendor="' + p.id + '" data-tip="' +
    esc(p.label) + '">' + badge(p) + '<span class="vendor-name">' + esc(p.vendor || p.label) + '</span>' +
    (p.free ? '<span class="free-badge">免费</span>' : '') + statusDot(p) +
    (p.keyUrl ? '<a class="vendor-api-link" href="' + esc(p.keyUrl) + '" target="_blank" rel="noreferrer" data-tip="跳转 API 接口 / 领取 Key" aria-label="跳转 API 接口">↗</a>' : '') + '</div>';
  const wireCards = () => document.querySelectorAll('[data-vendor]').forEach(b =>
    b.onclick = e => { if (e.target.closest('a')) return; apiModal('detail', b.dataset.vendor); });
  if (view === 'types') {
    openModal('API',
      '<div class="api-types">' +
      '<button type="button" class="api-type free-channel" data-api-type="free" data-tip="免费领取通道：免 Key 通道与可免费领 Key 的厂商">' +
        '<span class="api-type-ico">🎁</span><strong>免费领取通道</strong><span class="free-badge">免费</span></button>' +
      '<button type="button" class="api-type" data-api-type="vendor" data-tip="大模型厂商：OpenAI、Anthropic、Google、DeepSeek 等">' +
        '<span class="api-type-ico">🧠</span><strong>大模型厂商</strong></button>' +
      '<button type="button" class="api-type" data-api-type="custom" data-tip="自定义 OpenAI 兼容接口与演示模式">' +
        '<span class="api-type-ico">🛠</span><strong>自定义</strong></button></div>' +
      '<div class="modal-actions"><button id="apiBack">‹ 返回设置</button></div>');
    document.querySelectorAll('[data-api-type]').forEach(b => b.onclick = () => apiModal(b.dataset.apiType));
    $('#apiBack').onclick = settingsModal;
    return;
  }
  if (view === 'free' || view === 'vendor' || view === 'custom') {
    const list = presets.filter(p => view === 'free' ? p.channel === 'free'
      : view === 'custom' ? p.channel === 'custom' : (p.channel === 'vendor' || p.id === 'gemini'));
    openModal(view === 'free' ? '🎁 免费领取通道' : view === 'vendor' ? '🧠 大模型厂商' : '🛠 自定义',
      '<div class="vendor-grid">' + list.map(vendorCard).join('') + '</div>' +
      '<div class="modal-actions"><button id="apiBack">‹ 返回类型</button></div>');
    wireCards();
    $('#apiBack').onclick = () => apiModal('types');
    return;
  }
  const p = presets.find(x => x.id === presetId); if (!p) return apiModal('types');
  const a = agent();
  const ps = state.providerSettings[p.id] || {};
  const curModel = a.providerId === p.id ? a.model : (p.models[0] || '');
  openModal(p.vendor || p.label,
    '<div class="api-detail-head">' + badge(p) + '<strong>' + esc(p.label) + '</strong>' +
    (p.free ? '<span class="free-badge">免费</span>' : '') + statusDot(p) +
    '<button type="button" id="apiInfoBtn" class="api-info" data-tip="展开详情" aria-expanded="false">ⓘ</button></div>' +
    '<div id="apiDetail" class="api-detail" hidden>' +
    (p.note ? '<p class="note">' + esc(p.note) + '</p>' : '<p class="note">Key 只保存在本机，不上传、不进仓库。</p>') +
    '<p class="note">Base URL</p><input id="apiBase" value="' + esc(ps.baseUrl || p.baseUrl) + '">' +
    (p.id === 'ollama' ? '<p class="note"><button id="ollamaCheck" type="button">🔍 检测本地 Ollama</button> <span id="ollamaResult"></span></p>' : '') +
    '</div>' +
    '<div class="field"><label>模型</label><div class="model-chips">' +
    p.models.map(m => '<button type="button" class="model-chip' + (m === curModel ? ' sel' : '') +
      '" data-model="' + esc(m) + '">' + esc(m) + '</button>').join('') + '</div>' +
    '<input id="apiModel" value="' + esc(curModel) + '" placeholder="模型名（可手动输入）"></div>' +
    (p.noKey || p.id === 'ollama'
      ? '<div class="field"><label>API Key</label><input type="text" value="无需 Key" disabled></div>'
      : '<div class="field"><label>API Key</label><input id="apiKey" type="password" placeholder="粘贴 API Key（只存本机）" value="' +
        esc(keysInfo.keys[p.id] || '') + '"></div>') +
    '<div class="modal-actions">' +
    (p.keyUrl ? '<a class="api-key-link" href="' + esc(p.keyUrl) + '" target="_blank" rel="noreferrer">' +
      (p.channel === 'free' ? '🎁 免费领 Key ↗' : '获取 API Key ↗') + '</a>' : '') +
    '<button id="apiBack">‹ 返回</button><button id="apiSave" class="primary">保存并使用</button></div>');
  $('#apiInfoBtn').onclick = e => { const d = $('#apiDetail'); d.hidden = !d.hidden;
    e.currentTarget.setAttribute('aria-expanded', String(!d.hidden)); };
  document.querySelectorAll('[data-model]').forEach(b => b.onclick = () => {
    $('#apiModel').value = b.dataset.model;
    document.querySelectorAll('[data-model]').forEach(x => x.classList.toggle('sel', x === b)); });
  const oc = $('#ollamaCheck');
  if (oc) oc.onclick = async () => { const out = $('#ollamaResult'); out.textContent = '检测中…';
    const r = await window.api.checkOllama(($('#apiBase').value || 'http://localhost:11434').trim());
    out.textContent = r.ok ? (r.models.length ? '✅ 已连接：' + r.models.join('、') : '✅ 已运行，未下载模型：ollama pull qwen2.5:1.5b')
      : '❌ 未检测到（' + r.error + '），先到 ollama.com 安装打开'; };
  $('#apiBack').onclick = () => apiModal(p.channel === 'free' ? 'free' : p.channel);
  $('#apiSave').onclick = async () => {
    const keys = Object.assign({}, keysInfo.keys);
    const keyEl = $('#apiKey'); if (keyEl) keys[p.id] = keyEl.value.trim();
    await window.api.saveKeys(keys);
    state.providerSettings[p.id] = { baseUrl: $('#apiBase').value.trim() };
    a.providerId = p.id; a.model = $('#apiModel').value.trim() || p.models[0] || '';
    if (p.id === 'pollinations') a.toolsEnabled = false;
    await save(); closeModal(); renderAll();
    toast('已切换到 ' + (p.vendor || p.label) + ' · ' + a.model);
  };
}

async function settingsModal() {
  keysInfo = await window.api.getKeys();
  const ws = await window.api.workspacePath();
  const ui = state.ui;
  const ACCENTS = ['#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f', '#ff9f0a', '#30d158', '#64d2ff', '#ac8e68'];
  const seg = (id, opts, cur) => '<div class="seg" id="' + id + '">' + opts.map(([v, l]) =>
    '<button data-v="' + v + '" class="' + (v === cur ? 'sel' : '') + '">' + l + '</button>').join('') + '</div>';
  const me = account.current;
  openModal('设置',
    '<div class="section-title">账号</div>' +
    '<button type="button" id="settingsAccountEntry" class="avatar-entry" data-tip="' +
      (me ? '管理本地账号：资料、头像、切换、退出' : '登录或注册本地账号，数据只存本机') + '">' +
    avatarHtml(me) + '<span class="picker-meta"><strong>' +
      esc(me ? me.displayName : '登录 / 注册') + '</strong><small>' +
      esc(me ? '@' + me.username + ' · 本地账号，点击管理' : '访客模式 · 点击登录本地账号') +
      '</small></span><span class="ac-chev">›</span></button>' +
    '<div class="section-title">API</div>' +
    '<button type="button" id="apiEntry" class="avatar-entry" data-tip="API：点击选择类型——免费领取通道、大模型厂商或自定义">' +
    '<span class="avatar-entry-ico">🔌</span><span class="picker-meta"><strong>API</strong></span>' +
    '<span class="api-count-badge" data-tip="已配置 Key 的厂商数">' +
    presets.filter(p => keysInfo.keys[p.id]).length + '</span><span class="ac-chev">›</span></button>' +
    '<div class="row"><div class="field"><label>工具调用上限 (次/轮)</label><input id="setMax" type="number" min="1" max="20" value="' + state.maxIterations + '"></div></div>' +
    '<div class="section-title">外观自定义</div>' +
    '<div class="field"><label>主题</label>' + seg('uiTheme', [['auto', '跟随系统'], ['light', '浅色'], ['dark', '深色']], ui.themeMode) + '</div>' +
    '<div class="field"><label>强调色</label><div class="swatches">' +
      ACCENTS.map(c => '<button class="swatch' + (c === ui.accent ? ' sel' : '') + '" data-accent="' + c + '" style="background:' + c + '" data-tip="主题色 ' + c + '"></button>').join('') +
      '<input id="uiAccentCustom" type="color" value="' + esc(ui.accent) + '" data-tip="自定义主题颜色" style="width:44px"></div></div>' +
    '<div class="row"><div class="field"><label>字号 <span id="uiFontV">' + ui.fontSize + 'px</span></label>' +
      '<input id="uiFont" type="range" min="13" max="17" step="0.5" value="' + ui.fontSize + '"></div>' +
    '<div class="field"><label>侧边栏宽度 <span id="uiSideV">' + ui.sidebarWidth + 'px</span></label>' +
      '<input id="uiSide" type="range" min="240" max="360" step="4" value="' + ui.sidebarWidth + '"></div></div>' +
    '<div class="switch-row"><div class="lbl"><strong>紧凑模式</strong><small>侧边栏更密，隐藏模型名</small></div>' +
      '<button id="uiCompact" class="switch' + (ui.compact ? ' on' : '') + '" role="switch" aria-checked="' + !!ui.compact + '"></button></div>' +
    '<div class="field"><label>消息气泡</label>' + seg('uiBubble', [['rounded', '圆润'], ['minimal', '极简'], ['outline', '描边']], ui.bubbleStyle) + '</div>' +
    '<div class="field"><label>背景</label><div class="wallpapers">' +
      [['none', '纯色', 'var(--bg)'], ['aurora', '极光', 'linear-gradient(135deg,#5e5ce6,#30d158)'],
       ['sunset', '晚霞', 'linear-gradient(135deg,#ff9f0a,#ff375f)'], ['ocean', '海洋', 'linear-gradient(135deg,#64d2ff,#0a84ff)'],
       ['graphite', '石墨', 'linear-gradient(135deg,#8e8e93,#48484a)']].map(([v, l, bg]) =>
        '<button class="wallpaper' + (v === ui.wallpaper ? ' sel' : '') + '" data-wall="' + v + '" style="background:' + bg + '"><span>' + l + '</span></button>').join('') +
      '</div></div>' +
    '<div class="section-title">Agent 头像</div>' +
    '<button type="button" id="agentAvatarEntry" class="avatar-entry" data-tip="打开窗口选择一个 Agent，再上传它的自定义头像">' +
    '<span class="avatar-entry-ico">🖼</span><span class="picker-meta"><strong>自定义 Agent 头像</strong>' +
    '<small>点击后选择具体 Agent</small></span><span class="ac-chev">›</span></button>' +
    '<div class="modal-actions"><button id="setExport">导出设置 (无 Key)</button><button id="setImport">导入设置</button>' +
    '<button id="setCancel">取消</button><button id="setOk" class="primary">保存</button></div>');
  $('#settingsAccountEntry').onclick = accountModal;
  $('#apiEntry').onclick = () => apiModal('types');
  $('#agentAvatarEntry').onclick = agentAvatarPicker;
  const refreshUi = () => { applyUi(); save(); };
  const segWire = (id, key) => document.querySelectorAll('#' + id + ' button').forEach(b => b.onclick = () => {
    state.ui[key] = b.dataset.v;
    document.querySelectorAll('#' + id + ' button').forEach(x => x.classList.toggle('sel', x === b)); refreshUi(); });
  segWire('uiTheme', 'themeMode'); segWire('uiBubble', 'bubbleStyle');
  document.querySelectorAll('[data-accent]').forEach(b => b.onclick = () => {
    state.ui.accent = b.dataset.accent; $('#uiAccentCustom').value = b.dataset.accent;
    document.querySelectorAll('[data-accent]').forEach(x => x.classList.toggle('sel', x === b)); refreshUi(); });
  $('#uiAccentCustom').oninput = e => { state.ui.accent = e.target.value; refreshUi(); };
  $('#uiFont').oninput = e => { state.ui.fontSize = parseFloat(e.target.value); $('#uiFontV').textContent = e.target.value + 'px'; refreshUi(); };
  $('#uiSide').oninput = e => { state.ui.sidebarWidth = parseInt(e.target.value); $('#uiSideV').textContent = e.target.value + 'px'; refreshUi(); };
  $('#uiCompact').onclick = e => { state.ui.compact = !state.ui.compact;
    e.currentTarget.classList.toggle('on', state.ui.compact); refreshUi(); };
  document.querySelectorAll('[data-wall]').forEach(b => b.onclick = () => {
    state.ui.wallpaper = b.dataset.wall;
    document.querySelectorAll('[data-wall]').forEach(x => x.classList.toggle('sel', x === b)); refreshUi(); });
  const ocBtn = $('#ollamaCheck');
  if (ocBtn) ocBtn.onclick = async () => {
    const out = $('#ollamaResult'); out.textContent = '检测中…';
    const base = (document.querySelector('[data-base="ollama"]') || {}).value || 'http://localhost:11434';
    const r = await window.api.checkOllama(base.trim());
    out.textContent = r.ok
      ? (r.models.length ? '✅ 已连接，已下载模型：' + r.models.join('、') + '。在顶部选 Ollama 本地、模型填其中一个即可。'
                         : '✅ Ollama 已运行，但还没下载模型。终端运行：ollama pull qwen2.5:1.5b')
      : '❌ 未检测到 Ollama（' + r.error + '）。先到 ollama.com 安装并打开，再运行 ollama pull qwen2.5:1.5b，然后重新检测。';
  };
  $('#setCancel').onclick = closeModal;
  $('#setExport').onclick = async () => {
    const { groups, agents, providerSettings, maxIterations, theme, ui } = state;
    const p = await window.api.exportFile('greeagent-settings.json', JSON.stringify({ groups, agents, providerSettings, maxIterations, theme, ui }, null, 2));
    if (p) toast('已导出到 ' + p);
  };
  $('#setImport').onclick = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
    inp.onchange = async () => { try {
      const data = JSON.parse(await inp.files[0].text());
      if (data.agents && data.groups) { Object.assign(state, data); state.activeAgentId = state.agents[0].id; state.activeConvId = null;
        save(); closeModal(); renderAll(); toast('设置已导入'); }
    } catch { toast('导入失败：文件不是有效设置'); } };
    inp.click();
  };
  $('#setOk').onclick = async () => {
    state.maxIterations = Math.min(20, Math.max(1, parseInt($('#setMax').value) || 8));
    await save(); closeModal(); toast('设置已保存');
  };
}

/* ---------- Events ---------- */
$('#sendBtn').onclick = send;
const attachMenu = $('#attachMenu');
function closeAttachMenu() { attachMenu.hidden = true; $('#attachBtn').setAttribute('aria-expanded', 'false'); }
$('#attachBtn').onclick = e => { e.stopPropagation(); const open = attachMenu.hidden;
  attachMenu.hidden = !open; $('#attachBtn').setAttribute('aria-expanded', String(open)); };
$('#uploadFileBtn').onclick = () => { closeAttachMenu(); $('#fileInput').click(); };
$('#uploadImageBtn').onclick = () => { closeAttachMenu(); $('#imageInput').click(); };
document.addEventListener('click', e => { if (!attachMenu.hidden && !e.target.closest('.attach-wrap')) closeAttachMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAttachMenu(); });
/* Single download button: click opens Windows/macOS/release/GitHub choices */
const downloadMenu = $('#downloadMenu');
function closeDownloadMenu() { downloadMenu.hidden = true; $('#downloadBtn').setAttribute('aria-expanded', 'false'); }
$('#downloadBtn').onclick = e => { e.stopPropagation(); const open = downloadMenu.hidden;
  downloadMenu.hidden = !open; $('#downloadBtn').setAttribute('aria-expanded', String(open)); };
downloadMenu.addEventListener('click', () => closeDownloadMenu());
document.addEventListener('click', e => { if (!downloadMenu.hidden && !e.target.closest('.download-wrap')) closeDownloadMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDownloadMenu(); });
for (const id of ['#fileInput', '#imageInput'])
  $(id).addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
$('#input').addEventListener('paste', e => {
  const files = [...(e.clipboardData || {}).files || []];
  if (files.length) { e.preventDefault(); addFiles(files); }
});
let dragDepth = 0;
document.addEventListener('dragenter', e => { if ([...(e.dataTransfer || {}).types || []].includes('Files')) { dragDepth++; $('#dropOverlay').hidden = false; } });
document.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#dropOverlay').hidden = true; } });
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => { e.preventDefault(); dragDepth = 0; $('#dropOverlay').hidden = true;
  if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });
$('#stopBtn').onclick = () => { if (streaming) window.api.stopChat(streaming.runId); };
$('#input').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
$('#newAgentBtn').onclick = () => agentModal(null);
$('#newGroupBtn').onclick = () => promptModal('新建分组', '新分组', v => { state.groups.push({ id: uid(), name: v }); save(); renderTree(); });
$('#settingsBtn').onclick = settingsModal;
$('#themeBtn').onclick = () => { const order = ['auto', 'light', 'dark'];
  state.ui.themeMode = order[(order.indexOf(state.ui.themeMode) + 1) % 3];
  toast('主题：' + ({ auto: '跟随系统', light: '浅色', dark: '深色' })[state.ui.themeMode]); save(); renderAll(); };
$('#accountBtn').onclick = accountModal;
$('#topAccountBtn').onclick = accountModal;
$('#search').addEventListener('input', renderTree);
$('#modelPickerBtn').onclick = () => apiModal('types');
$('#exportBtn').onclick = async () => {
  const c = conv(); if (!c) return toast('当前没有对话');
  const mdText = '# ' + c.title + '\n\n' + c.messages.map(m =>
    (m.role === 'user' ? '**🧑 我**' : m.role === 'assistant' ? '**' + agent().emoji + ' ' + agent().name + '**' : '> ' + m.content) +
    (m.role === 'tool-note' ? '' : '\n\n' + m.content)).join('\n\n---\n\n');
  const p = await window.api.exportFile(c.title.replace(/[\\/:*?"<>|]/g, '_') + '.md', mdText);
  if (p) toast('已导出到 ' + p);
};
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#search').focus(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); newConversation(); }
  if (e.key === 'Escape') closeModal();
});

(async () => {
  presets = await window.api.presets();
  try { account = await window.api.getAccount(); } catch { account = { current: null, users: [] }; }
  const saved = await window.api.getState();
  if (saved && saved.agents && saved.agents.length) {
    state = Object.assign(defaultState(), saved);
    if (!state.freeChannelAdded && !state.agents.some(a => a.providerId === 'pollinations')) {
      const fa = { id: uid(), groupId: state.groups[0].id, name: '免费助手（免Key直接用）', emoji: '🆓',
        color: COLORS[5], systemPrompt: '你是 LilGree Agent 的免费助手，走免 Key 免费通道，回答简洁准确。免费通道两次请求需间隔约 45 秒、每天约 100 次；长期不限量可装本地 Ollama；更强模型可到设置里免费领 Gemini / Groq / OpenRouter 的 Key。',
        providerId: 'pollinations', model: 'openai-fast', temperature: 0.7, toolsEnabled: false };
      state.agents.unshift(fa); state.activeAgentId = fa.id; state.activeConvId = null;
    }
    if (!state.ui) state.ui = { accent: '#0a84ff', fontSize: 14, sidebarWidth: 296, compact: false,
      bubbleStyle: 'rounded', wallpaper: 'none', themeMode: state.theme === 'dark' ? 'dark' : 'auto' };
    state.freeChannelAdded = true; save();
  }
  renderAll();
})();

// ---- Custom hover tooltips: show after mouse stops 1s (Apple-style, no native title) ----
(function initTooltips() {
  const tip = document.createElement('div');
  tip.id = 'tooltip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
  document.body.appendChild(tip);
  let timer = null, current = null;
  const hide = () => { clearTimeout(timer); timer = null; current = null; tip.hidden = true; tip.classList.remove('show'); };
  const textOf = el => {
    let t = el.getAttribute('data-tip');
    if (!t && el.title) { t = el.title; el.setAttribute('data-tip', t); el.removeAttribute('title'); }
    return t;
  };
  const show = el => {
    const t = textOf(el); if (!t) return;
    tip.textContent = t; tip.hidden = false;
    const r = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    const x = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), innerWidth - tw - 8);
    let y = r.top - th - 10; if (y < 8) y = r.bottom + 10;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
    requestAnimationFrame(() => tip.classList.add('show'));
  };
  document.addEventListener('mousemove', e => {
    const el = e.target.closest && e.target.closest('[data-tip],[title]');
    if (!el || !textOf(el)) { hide(); return; }
    if (el !== current) { hide(); current = el; }
    clearTimeout(timer); tip.hidden = true; tip.classList.remove('show');
    timer = setTimeout(() => { if (current === el) show(el); }, 1000);
  }, true);
  document.addEventListener('mouseleave', hide, true);
  document.addEventListener('click', hide, true);
  document.addEventListener('keydown', hide, true);
  addEventListener('scroll', hide, true);
  document.addEventListener('focusin', e => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (el) { current = el; clearTimeout(timer); timer = setTimeout(() => show(el), 1000); }
  });
  document.addEventListener('focusout', hide, true);
})();
