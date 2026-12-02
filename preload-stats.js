const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('statsBridge', {
  get: (opts) => ipcRenderer.invoke('stats:get', opts || {}),
  card: (data) => ipcRenderer.invoke('stats:card', data),
  heroes: () => ipcRenderer.invoke('stats:heroes'),
  onProgress: (cb) => ipcRenderer.on('stats:progress', (_e, v) => cb(v)),
  onShare: (cb) => ipcRenderer.on('stats:share', (_e, v) => cb(v)),
});
