const { ipcMain, app } = require('electron');
const os = require('os');

function registerSystemIpc() {
  ipcMain.handle('system:get-app-info', () => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform,
    arch: os.arch(),
  }));
}

module.exports = { registerSystemIpc };
