import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { initDb } from './lib/db';
import { registerIpc } from './lib/ipc';
import { startSyncScheduler } from './lib/sync';

let mainWindow: BrowserWindow | null = null;

async function createWindow() {
  const preloadJs = path.join(__dirname, '../preload/index.js');
  const preloadMjs = path.join(__dirname, '../preload/index.mjs');
  const preloadPath = fs.existsSync(preloadJs) ? preloadJs : preloadMjs;

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devUrl) {
    try {
      await mainWindow.loadURL(devUrl);
    } catch (e) {
      console.error('Failed to load dev URL', devUrl, e);
    }
    mainWindow.webContents.once('did-fail-load', async (_e, errorCode, errorDesc) => {
      console.warn('Renderer failed to load dev server:', errorCode, errorDesc);
      const html = `<!doctype html><html><body>
        <h3>Renderer dev server not reachable.</h3>
        <p>Preload status: <span id="preload">unknown</span></p>
        <script>document.getElementById('preload').textContent = (typeof window.api === 'object') ? 'OK' : 'MISSING';</script>
      </body></html>`;
      await mainWindow!.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    });
  } else {
    await mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(async () => {
  try {
    await initDb();
  } catch (e) {
    console.error('Failed to init DB', e);
  }
  registerIpc(ipcMain);
  await createWindow();
  startSyncScheduler();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
