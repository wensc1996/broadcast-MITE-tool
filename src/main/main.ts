import { app, BrowserWindow, ipcMain, session } from "electron";
import { join } from "path";
import * as fs from 'fs';
import { attachDouyinTap, fetchRoomInfo, installDouyinFix, isDouyinLoggedIn, parseRoomPageInfo, probeLog } from "./douyinFix";
import { installMusic } from "./musicPlatforms";
import { synthesizeSpeech } from "./tts";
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
let douyinLoginTimer: ReturnType<typeof setInterval> | null = null;

/** 停止抖音登录窗口的登录态轮询 */
function stopDouyinLoginWatch() {
  if (douyinLoginTimer) {
    clearInterval(douyinLoginTimer);
    douyinLoginTimer = null;
  }
}

/** 登录窗口打开期间轮询登录 Cookie，抓到登录态后自动关窗 */
function startDouyinLoginWatch() {
  stopDouyinLoginWatch();
  douyinLoginTimer = setInterval(async () => {
    const win = douyinWindow;
    if (!win || win.isDestroyed()) {
      stopDouyinLoginWatch();
      return;
    }
    try {
      if (await isDouyinLoggedIn()) {
        stopDouyinLoginWatch();
        if (!win.isDestroyed()) win.close();
      }
    } catch {
      // 读取失败则继续轮询
    }
  }, 1000);
}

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
      webSecurity: false,
      devTools: true,
    },
  });
  douyinWindow.loadURL(url);
  douyinWindow.on('closed', () => {
    douyinWindow = null;
    stopDouyinLoginWatch();
  });
  // 打开 DevTools 会把 Electron 的 CDP debugger detach 掉，页面 WS 抓帧会失效，故不再打开
  // 登录窗口也挂载抓帧：用户登录后浏览到直播间时，页面 WS 可作为第三路取流来源
  attachDouyinTap(douyinWindow);
  // 登录窗口没有房间号：轮询登录 Cookie，抓到登录态后自动关窗
  if (!/live\.douyin\.com\/\d{8,12}/.test(url)) {
    startDouyinLoginWatch();
    return;
  }
  waitForPageReady()
    .then(() => {})
    .catch(async (error) => {
      probeLog(`页面房间信息抓取失败，改用 net.request 兜底：${error}`);
      try {
        const currentUrl = douyinWindow?.webContents.getURL() || url;
        const roomNum = (currentUrl.match(/live\.douyin\.com\/(\d{8,12})/) || [])[1];
        if (!roomNum) return;
        const info = await fetchRoomInfo(roomNum);
        if (info) notifyRoomInfo(info);
      } catch (e) {
        probeLog(`房间信息兜底失败：${e}`);
      }
    });
}

function notifyRoomInfo(info: any): void {
  const res = {
    roomId: info.roomId,
    roomTitle: info.roomTitle,
    roomUserCount: info.roomUserCount,
    uniqueId: info.uniqueId,
    avatar: info.avatar,
  };
  // 用 JSON 字符串传参，房间标题里的反引号/引号/${} 不会再破坏注入的 JS
  const script =
    `if (typeof window.hadnleGottedDouyinHtml === 'function') {` +
    ` window.hadnleGottedDouyinHtml(${JSON.stringify(JSON.stringify(res))}); }`;
  getMainWindow()?.webContents
    .executeJavaScript(script)
    .catch((error) => probeLog(`房间信息注入失败 ${error}`));
  douyinWindow?.close();
}

function matchHtml(html: string): boolean {
  // 登录态下页面结构会变化，旧的固定正则/info[3].state 层级解析会失败，
  // 统一改用 parseRoomPageInfo 的递归查找 + 字段兜底。
  const info = parseRoomPageInfo(html);
  if (!info) return false;
  notifyRoomInfo(info);
  return true;
}

function getMainWindow() {
  // 从缓存中找到主窗口（路径包含 "Main"）
  return childWindowCache.find(e => e.pathName.match('Main'))?.windowInstance;
}

async function waitForPageReady() {
    return new Promise((resolve, reject) => {
      let attempts = 0;
      const maxAttempts = 30; // 最多等待30次，每次3秒
      const checkInterval = setInterval(async () => {
        attempts++;
        // 超时判断必须放在最前面：旧实现只在"疑似验证码页"分支里判断超时，
        // 解析失败时轮询会永远跑下去，工具就一直停在"连接中"。
        if (attempts >= maxAttempts) {
          clearInterval(checkInterval);
          reject(new Error('等待房间信息超时'));
          return;
        }
        try {
          if (!douyinWindow || douyinWindow.isDestroyed()) {
            clearInterval(checkInterval);
            reject(new Error('抖音窗口已关闭'));
            return;
          }
          const html: string = (await douyinWindow.webContents.executeJavaScript(
            'document.documentElement.outerHTML'
          )) || '';
          // 页面里普遍含"验证"字样，旧判断会把正常页面也当成验证码页而跳过解析
          if (html.includes('self.__pace_f') && matchHtml(html)) {
            clearInterval(checkInterval);
            resolve(html);
          }
        } catch (error) {
          clearInterval(checkInterval);
          reject(error);
        }
      }, 3000);
    });
  }

  function writeFile(filePath: string, content: string, event: any){
    try {
      // 确保目录存在
      const dir = join(process.cwd(), filePath);
      const fileDir = dir.substring(0, dir.lastIndexOf('\\'));
      
      if (!fs.existsSync(fileDir)) {
        fs.mkdirSync(fileDir, { recursive: true });
      }
      
      fs.writeFileSync(dir, content, 'utf-8');
    } catch (error: any) {
    }
  }

function closeDouyinWindow(){
  if(douyinWindow && !douyinWindow.isDestroyed()){
    douyinWindow.close();
    douyinWindow = null;
  }
}

function disableMouseNavigation(windowInstace: any): void {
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
    minWidth: 300,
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
    // 无边框窗口在 Windows 上需要显式开启，才能拖拽边缘调整宽高
    resizable: true,
    thickFrame: true,
    minHeight: 240,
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
    // 子窗口自己点关闭时，通知主窗口把「开启/关闭独立窗口」按钮状态同步回来
    getMainWindow()?.webContents.send('child-window-closed', pathName);
    setTimeout(() => {
      childWindowCache.forEach((childWindowItem,  childWindowItemIndex) => {
        if(childWindowItem.pathName.match(pathName)){
          childWindowCache.splice(childWindowItemIndex, 1);
        }
      })
    }, 0);
  })

  // 'resized' 只在 macOS 触发，Windows 必须用 'resize'；加防抖避免拖拽期间狂写 store
  let resizeTimer: NodeJS.Timeout | null = null;
  childWindow.on('resize', () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (childWindow.isDestroyed()) return;
      const [width, height] = childWindow.getSize();
      const payload = { pathName, width, height };
      BrowserWindow.getAllWindows().forEach(win => {
        if (!win.isDestroyed()) win.webContents.send('child-window-resized', payload);
      });
    }, 300);
  });
  childWindow.on('closed', () => {
    if (resizeTimer) clearTimeout(resizeTimer);
  });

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
  installDouyinFix({
    getMainWindow,
    openDouyinWindow: (url: string) => createDouyinWindow(url),
  });
  installMusic();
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

// 弹幕 TTS：主进程合成 mp3，字节交回渲染层播放
ipcMain.handle("tts-speak", async (_event, text: string, style?: { voice?: string; rate?: string; pitch?: string; volume?: string }) => {
  const audio = await synthesizeSpeech(String(text || ''), style);
  return audio ? Array.from(audio) : null;
});

ipcMain.on("open-child-window", (event, path, width, height) => {
  createChildWindow(path, width || 400, height || 800)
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
