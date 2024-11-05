import {contextBridge, ipcRenderer} from 'electron';
contextBridge.exposeInMainWorld('electronAPI', {
  sendMessage: (message: string) => ipcRenderer.send('message', message),
  reload: () => ipcRenderer.send('refresh-window'),
  alwaysTop: (flag: boolean, pathName: string) => ipcRenderer.send('always-top', flag, pathName),
  setOpcity: (opacity: number) => ipcRenderer.send('set-opcity', opacity),
  setIgnoreMouseEvent: (ignore: boolean, options) => ipcRenderer.send('set-ignore-mouse-events', ignore, options),
  windowAction: (action: string, pathName: string) => ipcRenderer.send('window-action', action, pathName),
  setSize: (size: number[]) => ipcRenderer.send('set-size', size),
  sizeStore: () => ipcRenderer.send('size-store'),
  openDevTool: () => ipcRenderer.send('open-dev-tool'),
})