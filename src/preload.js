'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  getState: () => ipcRenderer.invoke('state:get'),
  saveState: s => ipcRenderer.invoke('state:save', s),
  presets: () => ipcRenderer.invoke('presets'),
  getKeys: () => ipcRenderer.invoke('keys:get'),
  saveKeys: k => ipcRenderer.invoke('keys:save', k),
  workspacePath: () => ipcRenderer.invoke('workspace:path'),
  getAccount: () => ipcRenderer.invoke('account:get'),
  registerAccount: input => ipcRenderer.invoke('account:register', input),
  loginAccount: (username, password) => ipcRenderer.invoke('account:login', { username, password }),
  logoutAccount: () => ipcRenderer.invoke('account:logout'),
  updateAccount: patch => ipcRenderer.invoke('account:update', patch),
  checkOllama: baseUrl => ipcRenderer.invoke('ollama:check', baseUrl),
  exportFile: (name, content) => ipcRenderer.invoke('export:file', { name, content }),
  runChat: req => ipcRenderer.invoke('chat:run', req),
  stopChat: runId => ipcRenderer.send('chat:stop', runId),
  answerApproval: (id, ok) => ipcRenderer.send('approval:answer', { id, ok }),
  onChatEvent: fn => ipcRenderer.on('chat:event', (_e, ev) => fn(ev)),
});
