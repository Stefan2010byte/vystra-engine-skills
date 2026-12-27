const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('visionBridge', {
  sendReady: () => ipcRenderer.send('renderer-ready'),
  onInspectRequest: (cb) => {
    ipcRenderer.removeAllListeners('inspect-request');
    ipcRenderer.on('inspect-request', (_event, payload) => cb(payload));
  },
  sendInspectResponse: (requestId, payload) => {
    ipcRenderer.send('inspect-response', { requestId, ...payload });
  },
  openFileDialog: () => ipcRenderer.invoke('open-file-dialog'),
  getVystraStatus: () => ipcRenderer.invoke('vystra-status'),
  onVystraStatus: (cb) => {
    ipcRenderer.removeAllListeners('vystra-status-update');
    ipcRenderer.on('vystra-status-update', (_event, status) => cb(status));
  }
});
