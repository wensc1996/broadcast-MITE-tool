import {contextBridge, ipcRenderer} from 'electron';
contextBridge.exposeInMainWorld('electronAPI', {
  sendMessage: (message: string) => ipcRenderer.send('message', message),
  reload: () => ipcRenderer.send('refresh-window'),
  alwaysTop: (flag: boolean) => ipcRenderer.send('always-top', flag),
  setOpcity: (opacity: number) => ipcRenderer.send('set-opcity', opacity),
  setIgnoreMouseEvent: (ignore: boolean, options) => ipcRenderer.send('set-ignore-mouse-events', ignore, options),
  windowAction: (action: string) => ipcRenderer.send('window-action', action),
  setSize: (size: number[]) => ipcRenderer.send('set-size', size),
  sizeStore: () => ipcRenderer.send('size-store'),
  openDevTool: () => ipcRenderer.send('open-dev-tool'),
})