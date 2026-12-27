const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vision2dBridge', {
  sendReady: () => ipcRenderer.send('renderer-ready'),
  onInspectRequest: (cb) => {
    ipcRenderer.removeAllListeners('inspect-request');
    ipcRenderer.on('inspect-request', (_ev, payload) => cb(payload));
  },
  sendInspectResponse: (requestId, payload) => {
    ipcRenderer.send('inspect-response', { requestId, ...payload });
  },
  openFileDialog: () => ipcRenderer.invoke('open-file-dialog')
});
