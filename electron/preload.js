const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('jarvisDesktop', {
  getAppInfo: () => ipcRenderer.invoke('system:get-app-info'),
});
