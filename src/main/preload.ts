import {contextBridge, ipcRenderer} from 'electron';
contextBridge.exposeInMainWorld('electronAPI', {
  sendMessage: (message: string) => ipcRenderer.send('message', message),
  reload: () => ipcRenderer.send('refresh-window'),
  alwaysTop: (flag: boolean, pathName: string) => ipcRenderer.send('always-top', flag, pathName),
  setOpcity: (opacity: number) => ipcRenderer.send('set-opcity', opacity),
  setIgnoreMouseEvent: (ignore: boolean, options: any, path: string) => ipcRenderer.send('set-ignore-mouse-events', ignore, options, path),
  windowAction: (action: string, pathName: string) => ipcRenderer.send('window-action', action, pathName),
  openChildWindow: (path: string, width?: number, height?: number) =>
    ipcRenderer.send('open-child-window', path, width, height),
  setSize: (size: number[]) => ipcRenderer.send('set-size', size),
  sizeStore: () => ipcRenderer.send('size-store'),
  openDevTool: (routhPath: string) => ipcRenderer.send('open-dev-tool', routhPath),
  openDouyinWindow: (url: string) => ipcRenderer.send('open-douyin-window', url),
  closeDouyinWindow: () => ipcRenderer.send('close-douyin-window'),

  // 抖音取流修复新增的桥接 API
  probeLog: (msg: string | string[]) => ipcRenderer.send('probe-log', msg),
  douyinCookieStatus: () => ipcRenderer.invoke('douyin-cookie-status'),
  openDouyinLogin: () => ipcRenderer.send('open-douyin-login'),
  onTappedFrame: (cb: (base64Frame: string) => void) => {
    ipcRenderer.removeAllListeners('douyin-tapped-frame');
    ipcRenderer.on('douyin-tapped-frame', (_event, data) => cb(data));
  },
  onDouyinWsUrl: (cb: (url: string) => void) => {
    ipcRenderer.removeAllListeners('douyin-ws-url');
    ipcRenderer.on('douyin-ws-url', (_event, url) => cb(url));
  },
  douyinImFetch: (url: string) => ipcRenderer.invoke('douyin-im-fetch', url),
  douyinRoomInfo: (roomNum: string) => ipcRenderer.invoke('douyin-room-info', roomNum),

  // 开发环境：清除抖音 Cookie 以重新验证登录流程
  clearDouyinSession: () => ipcRenderer.invoke('clear-douyin-session'),

  // 子窗口状态同步
  onChildWindowClosed: (cb: (pathName: string) => void) => {
    ipcRenderer.removeAllListeners('child-window-closed');
    ipcRenderer.on('child-window-closed', (_event, pathName) => cb(pathName));
  },
  onChildWindowResized: (cb: (data: { pathName: string; width: number; height: number }) => void) => {
    ipcRenderer.removeAllListeners('child-window-resized');
    ipcRenderer.on('child-window-resized', (_event, data) => cb(data));
  },
})