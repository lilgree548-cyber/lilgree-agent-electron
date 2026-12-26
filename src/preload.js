'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  getState: () => ipcRenderer.invoke('state:get'),
  saveState: s => ipcRenderer.invoke('state:save', s),
  presets: () => ipcRenderer.invoke('presets'),
  getKeys: () => ipcRenderer.invoke('keys:get'),
  saveKeys: k => ipcRenderer.invoke('keys:save', k),
  workspacePath: () => ipcRenderer.invoke('workspace:path'),
  checkOllama: baseUrl => ipcRenderer.invoke('ollama:check', baseUrl),
  exportFile: (name, content) => ipcRenderer.invoke('export:file', { name, content }),
  runChat: req => ipcRenderer.invoke('chat:run', req),
  stopChat: runId => ipcRenderer.send('chat:stop', runId),
  answerApproval: (id, ok) => ipcRenderer.send('approval:answer', { id, ok }),
  onChatEvent: fn => ipcRenderer.on('chat:event', (_e, ev) => fn(ev)),
});
