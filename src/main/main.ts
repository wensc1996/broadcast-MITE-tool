import {app, BrowserWindow, ipcMain, session} from 'electron';
import { createProxyMiddleware } from 'http-proxy-middleware';
import {join} from 'path';
let mainWindow;
function createWindow () {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 640,
    useContentSize: true,
    // autoHideMenuBar: true,
    icon: __dirname + './static/icon.jpg', // 图标路径
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      nodeIntegration: true,
      contextIsolation: true,
      webSecurity: false,
    },
    // backgroundColor: "rgba(0,0,0,0.1)",
    // opacity: 0.8
    // frame: false // 无边框（可选，取决于你的需求）
  });
  // mainWindow.setBackgroundColor('#00000020')

  if (process.env.NODE_ENV === 'development') {
    const rendererPort = process.argv[2];
    mainWindow.loadURL(`http://localhost:${rendererPort}`);
  }
  else {
    mainWindow.loadFile(join(app.getAppPath(), 'renderer', 'index.html'));
  }
  if (process.env.NODE_ENV !== 'development') {
    mainWindow.removeMenu()
  }
}

app.whenReady().then(() => {
  createWindow();

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        // 'Content-Security-Policy': ['script-src \'self\'']
      }
    })
  })

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit()
});

ipcMain.on('message', (event, message) => {
  console.log(message);
})
// 自定义的事件触发刷新
ipcMain.on('refresh-window', () => {
  mainWindow.webContents.reload();
});
ipcMain.on('always-top', (event, flag) => {
  if(flag) {
    mainWindow.setAlwaysOnTop(true);
  } else {
    mainWindow.setAlwaysOnTop(false);
  }
});
ipcMain.on('set-opcity', (event, opacity) => {
  mainWindow.setOpacity(opacity)
});
ipcMain.on('set-ignore-mouse-events', (event, ignore, options) => {
  mainWindow.setIgnoreMouseEvents(ignore, options)
})