import { app, BrowserWindow, ipcMain, session } from "electron";
import { join } from "path";
let mainWindow: BrowserWindow;
let size: number[] = []
let position: number[] = []
interface ChildWindowCacheItem{
  path: string,
  windowInstance: BrowserWindow
}
let childWindowCache: ChildWindowCacheItem[] = []

function disableMouseNavigation(): void {
  const disableNavigationScript = `
    document.addEventListener('mouseup', (event) => {
      if (event.button === 3 || event.button === 4) {
        event.preventDefault();
        event.stopPropagation();
      }
    });
  `;
 mainWindow.webContents.executeJavaScript(disableNavigationScript);
}

function createChildWindow(path: string){
  let config = {
    width: 1280,
    height: 640,
    useContentSize: true,
    autoHideMenuBar: true,
    icon: __dirname + "./static/icon.jpg", // 图标路径
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      nodeIntegration: true,
      contextIsolation: true,
      webSecurity: false,
    },
    transparent: true,
    frame: false, // 无边框（可选，取决于你的需求）
  };
  let childWindow = new BrowserWindow(config);
  if (process.env.NODE_ENV === "development") {
    const rendererPort = process.argv[2];
    childWindow.loadURL(`http://localhost:${rendererPort}/index.html/#/${path}`);
  } else {
    childWindow.loadFile(join(app.getAppPath(), "renderer", `index.html/#/${path}`));
  }
  if (process.env.NODE_ENV !== "development") {
    childWindow.removeMenu();
  }

  ipcMain.on("window-action", (event, action, path) => {
    // if (action == "minimize") {
    //   childWindow.minimize();
    // } else if (action == "maximize") {
    //   if (childWindow.isMaximized()) {
    //     isMaximized = false;
    //     // mainWindow.restore();
    //     childWindow.setSize(size[0],size[1]);
    //     childWindow.setPosition(position[0], position[1])
    //   } else {
    //     isMaximized = true;
    //     size = childWindow.getSize();
    //     position = childWindow.getPosition()
    //     childWindow.maximize();
    //   }
    // } else 
    if (action == "close") {
      let targetWindowIndex = childWindowCache.findIndex(e  => e.path.match(path));
      if(targetWindowIndex != -1){
        childWindowCache[targetWindowIndex].windowInstance.close();
        childWindowCache.splice(targetWindowIndex, 1);
      }
    }
  });
  childWindow.webContents.on('dom-ready', () => {
    disableMouseNavigation();
  });
  childWindowCache.push({
    path,
    windowInstance: childWindow,
  })
}

function createWindow() {
  let config = {
    width: 1280,
    height: 640,
    useContentSize: true,
    autoHideMenuBar: true,
    icon: __dirname + "./static/icon.jpg", // 图标路径
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      nodeIntegration: true,
      contextIsolation: true,
      webSecurity: false,
    },
    transparent: true,
    // backgroundColor: "#00000000",
    // opacity: 0.8
    frame: false, // 无边框（可选，取决于你的需求）
  };
  // if (process.env.NODE_ENV === "development") {
  //   config.autoHideMenuBar = false;
  //   config.transparent = false;
  //   config.frame = true;
  // }
  mainWindow = new BrowserWindow(config);
  // mainWindow.setBackgroundColor('#00000020')

  if (process.env.NODE_ENV === "development") {
    const rendererPort = process.argv[2];
    mainWindow.loadURL(`http://localhost:${rendererPort}/index.html`);
  } else {
    mainWindow.loadFile(join(app.getAppPath(), "renderer", `index.html`));
  }
  if (process.env.NODE_ENV !== "development") {
    mainWindow.removeMenu();
  }

  let isMaximized = mainWindow?.isMaximized() ?? false
  ipcMain.on("window-action", (event, action, path) => {
    if (action == "minimize") {
      mainWindow.minimize();
    } else if (action == "maximize") {
      if (mainWindow.isMaximized()) {
        isMaximized = false;
        // mainWindow.restore();
        mainWindow.setSize(size[0],size[1]);
        mainWindow.setPosition(position[0], position[1])
      } else {
        isMaximized = true;
        size = mainWindow.getSize();
        position = mainWindow.getPosition()
        mainWindow.maximize();
      }
    } else if (action == "close") {
      mainWindow.close();
    }
  });

  mainWindow.webContents.on('dom-ready', () => {
    disableMouseNavigation();
  });
}

app.whenReady().then(() => {
  createWindow();
  createChildWindow("ChatList")

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        // 'Content-Security-Policy': ['script-src \'self\'']
      },
    });
  });

  app.on("activate", function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", function () {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.on("message", (event, message) => {
  console.log(message);
});

ipcMain.on("message", (event, message) => {
  console.log(message);
});

// let sharedData = { 
  
// };

// 自定义的事件触发刷新
ipcMain.on("refresh-window", () => {
  mainWindow.webContents.reload();
});
ipcMain.on("always-top", (event, flag) => {
  if (flag) {
    mainWindow.setAlwaysOnTop(true);
  } else {
    mainWindow.setAlwaysOnTop(false);
  }
});
ipcMain.on("set-opcity", (event, opacity) => {
  mainWindow.setOpacity(opacity);
});
ipcMain.on("set-ignore-mouse-events", (event, ignore, options) => {
  mainWindow.setIgnoreMouseEvents(ignore, options);
});
ipcMain.on("size-store", (event) => {
  mainWindow.setSize(size[0], size[1]);
  mainWindow.setPosition(position[0], position[1])
});
ipcMain.on("open-dev-tool", (event) => {
  mainWindow.webContents.openDevTools();
});


ipcMain.on("set-size", (event, currentSize: number[]) => {
  size = mainWindow.getSize();
  position = mainWindow.getPosition()
  mainWindow.setSize(currentSize[0], currentSize[1]);
});
