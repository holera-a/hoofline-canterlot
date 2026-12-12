// Desktop shell for the Windows build: a frameless-free Electron window that serves the
// production web build (dist/) through a private app:// protocol, so ES modules, fonts and
// Web Audio behave exactly like on a web server (file:// would block module scripts).
const { app, BrowserWindow, protocol, net, Menu } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, 'web');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#0a0610',
    title: 'Hoofline Canterlot: Lucky Streak',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  win.loadURL('app://game/index.html');
  // F11 toggles full screen (the game itself also asks for pointer focus on click)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url);
    const file = path.normalize(path.join(ROOT, decodeURIComponent(pathname)));
    if (!file.startsWith(ROOT)) return new Response('Not found', { status: 404 });
    // pass the request headers on: the music streams with HTTP Range requests (seeking and looping)
    return net.fetch(pathToFileURL(file).toString(), { headers: request.headers });
  });
  createWindow();
});

app.on('window-all-closed', () => app.quit());
