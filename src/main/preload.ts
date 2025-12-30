import {contextBridge, ipcRenderer} from 'electron';
contextBridge.exposeInMainWorld('electronAPI', {
  sendMessage: (message: string) => ipcRenderer.send('message', message),
  reload: () => ipcRenderer.send('refresh-window'),
  alwaysTop: (flag: boolean, pathName: string) => ipcRenderer.send('always-top', flag, pathName),
  setOpcity: (opacity: number) => ipcRenderer.send('set-opcity', opacity),
  setIgnoreMouseEvent: (ignore: boolean, options, path) => ipcRenderer.send('set-ignore-mouse-events', ignore, options, path),
  windowAction: (action: string, pathName: string) => ipcRenderer.send('window-action', action, pathName),
  openChildWindow: (path: string) => ipcRenderer.send('open-child-window', path),
  setSize: (size: number[]) => ipcRenderer.send('set-size', size),
  sizeStore: () => ipcRenderer.send('size-store'),
  openDevTool: (routhPath: string) => ipcRenderer.send('open-dev-tool', routhPath),
  openDouyinWindow: (url: string) => ipcRenderer.send('open-douyin-window', url),
  closeDouyinWindow: () => ipcRenderer.send('close-douyin-window'),
})