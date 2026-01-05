import { app, BrowserWindow, ipcMain, session } from "electron";
import Main from "electron/main";
import { join } from "path";
let mainWindow: BrowserWindow;
interface ChildWindowCacheItem{
  pathName: string,
  windowInstance: BrowserWindow,
  position: number[],
  size: number[],
  isMax: boolean
}
let childWindowCache: ChildWindowCacheItem[] = []
let douyinWindow: BrowserWindow | null = null;

function createDouyinWindow(url: string){
  if(douyinWindow && !douyinWindow.isDestroyed()){
    douyinWindow.focus();
    return;
  }
  douyinWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false
    },
  });
  douyinWindow.loadURL(url);
  douyinWindow.on('closed', () => {
    douyinWindow = null;
  });
  douyinWindow.webContents.openDevTools();
  waitForPageReady().then((html: any) => {
    let matchRes = html.matchAll(/self\.__pace_f\.push\(\[1,"[a-z]:(\[.*?)\\n"/g);
    let matchArray = Array.from(matchRes);
    let storeStrReg = matchArray[matchArray.length - 1] as any;
    const REGLIST = [
    {
        reg: /\\{1,7}"/g,
        str: '"'
    },
    {
        reg: /"\{/g,
        str: '{'
    },
    {
        reg: /\}"/g,
        str: '}'
    },
    {
        reg: /"\[/g,
        str: '['
    },
    {
        reg: /\]"/g,
        str: ']'
    }
    ];
    // 获取目标信息编码字符串，替换其中的转义字符
    let json: string = (storeStrReg[1]);
    for (const REG of REGLIST) {
      json = json.replace(REG.reg, REG.str);
    }
    let info = JSON.parse(json);
    const state = info[3].state;
    let roomId = state.roomStore.roomInfo.roomId;
    let roomTitle = state.roomStore.roomInfo.room.title;
    let roomUserCount = state.roomStore.roomInfo.room.user_count_str;
    let uniqueId = state.userStore.odin.user_unique_id;
    let avatar = state.roomStore.roomInfo.anchor.avatar_thumb.url_list[0];
    let res = { roomId, roomTitle, roomUserCount, uniqueId, avatar}
    getMainWindow()?.webContents.executeJavaScript(`window.hadnleGottedDouyinHtml(\`${JSON.stringify(res)}\`)`);
    douyinWindow?.close();
  })
}

function getMainWindow() {
  // 从缓存中找到主窗口（路径包含 "Main"）
  return childWindowCache.find(e => e.pathName.match('Main'))?.windowInstance;
}

async function waitForPageReady() {
    return new Promise((resolve, reject) => {
      let attempts = 0;
      const maxAttempts = 30; // 最多等待30次，每次1秒
      
      const checkInterval = setInterval(async () => {
        attempts++;
        
        try {
          const html = await douyinWindow?.webContents.executeJavaScript('document.documentElement.outerHTML');
          
          // 检查是否是验证码页面
          const isCaptchaPage = html.includes('验证') || html.includes('人机验证');
          if (!isCaptchaPage && html.includes('self.__pace_f')) {
            // 页面已通过验证，包含目标数据
            clearInterval(checkInterval);
            resolve(html);
          } else if (attempts >= maxAttempts) {
            // 超时
            clearInterval(checkInterval);
            reject(new Error('等待验证超时'));
          }
        } catch (error) {
          clearInterval(checkInterval);
          reject(error);
        }
      }, 1000); // 每秒检查一次
    });
  }

function closeDouyinWindow(){
  if(douyinWindow && !douyinWindow.isDestroyed()){
    douyinWindow.close();
    douyinWindow = null;
  }
}

function disableMouseNavigation(windowInstace): void {
  const disableNavigationScript = `
    document.addEventListener('mouseup', (event) => {
      if (event.button === 3 || event.button === 4) {
        event.preventDefault();
        event.stopPropagation();
      }
    });
  `;
  windowInstace.webContents.executeJavaScript(disableNavigationScript);
 
}
function createChildWindow(pathName: string = '', width: number = 1280, height: number = 640){
  let config = {
    width: width,
    minWidth: 400,
    height: height,
    useContentSize: true,
    autoHideMenuBar: true,
    icon: __dirname + "./static/icon.jpg", // 图标路径
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      nodeIntegration: true,
      contextIsolation: true,
      webSecurity: false,
      backgroundThrottling: false // 禁用后台节流

    },
    transparent: true,
    frame: false, // 无边框（可选，取决于你的需求）
  };
  let childWindow = new BrowserWindow(config);
  if (process.env.NODE_ENV === "development") {
    const rendererPort = process.argv[2];
    childWindow.loadURL(`http://localhost:${rendererPort}/index.html#${pathName}`);
  } else {
    childWindow.loadFile(join(app.getAppPath(), "renderer", `index.html`), {hash: pathName});
  }
  if (process.env.NODE_ENV !== "development") {
    childWindow.removeMenu();
  }
  childWindow.on('close',(e) => {
    setTimeout(() => {
      childWindowCache.forEach((childWindowItem,  childWindowItemIndex) => {
        if(childWindowItem.pathName.match(pathName)){
          childWindowCache.splice(childWindowItemIndex, 1);
        }
      })
    }, 0);
  })

  childWindow.webContents.on('dom-ready', () => {
    disableMouseNavigation(childWindow);
  });
  childWindowCache.push({
    pathName,
    windowInstance: childWindow,
    position: [],
    size: [],
    isMax: false
  })
}

app.whenReady().then(() => {
  createChildWindow("/Main/Login");
  // createChildWindow("Child/ChatList", 420, 600)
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
      createChildWindow("/Main/Login");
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

ipcMain.on("open-child-window", (event, path) => {
  createChildWindow(path, 400, 800)
});

ipcMain.on("window-action", (event, action, pathName) => {
  let targetWindow = childWindowCache.find(e => e.pathName.match(pathName) || pathName.match('Main'));
  if(targetWindow){
    if (action == "minimize") {
      targetWindow.windowInstance.minimize();
    } else if (action == "maximize") {
      if (targetWindow.windowInstance.isMaximized()) {
        targetWindow.isMax = false;
        // mainWindow.restore();
        targetWindow.windowInstance.setSize(targetWindow.size[0],  targetWindow.size[1]);
        targetWindow.windowInstance.setPosition(targetWindow.position[0], targetWindow.position[1])
      } else {
        targetWindow.isMax = true;
        targetWindow.size = targetWindow.windowInstance.getSize();
        targetWindow.position = targetWindow.windowInstance.getPosition()
        targetWindow.windowInstance.maximize();
      }
    } else  if (action == "close") {
      if(pathName.match('Main')) {
        if (process.platform !== "darwin") app.quit();
      } else {
        childWindowCache.forEach((childWindowItem,  childWindowItemIndex) => {
          if(childWindowItem.pathName.match(pathName)){
            childWindowItem.windowInstance.close();
          }
        })
      }
    }
  }
});
// let sharedData = { 
  
// };

// 自定义的事件触发刷新
ipcMain.on("refresh-window", (event, pathName) => {
  // console.log(childWindowCache.length)
  let targetWindow = childWindowCache.find(e => e.pathName.match(pathName))?.windowInstance;
  childWindowCache.forEach((childWindowItem,  childWindowItemIndex) => {
    
    if(!childWindowItem.pathName.match("Main")){
      childWindowItem.windowInstance.close()
      // childWindowCache.splice(childWindowItemIndex, 1);
    }
  })
  // childWindowCache = childWindowCache.filter(childWindowItem => childWindowItem.pathName.match("Main"))
  targetWindow?.webContents.reload();
});
ipcMain.on("always-top", (event, flag, pathName) => {
  let targetWindow = childWindowCache.find(e => e.pathName.match(pathName))?.windowInstance;
  if (flag) {
    targetWindow?.setAlwaysOnTop(true);
  } else {
    targetWindow?.setAlwaysOnTop(false);
  }
});
ipcMain.on("set-opcity", (event, opacity, pathName) => {
  let targetWindow = childWindowCache.find(e => e.pathName.match(pathName))?.windowInstance;
  targetWindow?.setOpacity(opacity);
});
ipcMain.on("set-ignore-mouse-events", (event, ignore, options, pathName) => {
  let targetWindow = childWindowCache.find(e => e.pathName.match(pathName))?.windowInstance;
  targetWindow?.setIgnoreMouseEvents(ignore, options);
});
ipcMain.on("size-store", (event, pathName) => {
  let targetWindow = childWindowCache.find(e => e.pathName.match(pathName));
  targetWindow?.windowInstance.setSize(targetWindow.size[0], targetWindow.size[1]);
  targetWindow?.windowInstance.setPosition(targetWindow.position[0], targetWindow.position[1])
});
ipcMain.on("open-dev-tool", (event, pathName) => {
  if(pathName.match('Main')){
    getMainWindow()?.webContents.openDevTools();
  } else {
    let targetWindow = childWindowCache.find(e => e.pathName.match(pathName))?.windowInstance;
    targetWindow?.webContents.openDevTools();
  }
});


ipcMain.on("set-size", (event, currentSize: number[], pathName) => {
  let targetWindow = childWindowCache.find(e => e.pathName.match(pathName));
  if(targetWindow){
    targetWindow.size = targetWindow?.windowInstance.getSize();
    targetWindow.position = targetWindow?.windowInstance.getPosition()
    targetWindow?.windowInstance.setSize(currentSize[0], currentSize[1]);
  }
});

ipcMain.on("open-douyin-window", (event, url) => {
  createDouyinWindow(url);
});

ipcMain.on("close-douyin-window", () => {
  closeDouyinWindow();
});
