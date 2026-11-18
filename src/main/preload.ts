import {contextBridge, ipcRenderer} from 'electron';

/** 统一处理音乐 IPC 错误，便于在界面定位是哪个调用失败 */
function invokeMusic(label: string, channel: string, ...args: any[]): Promise<any> {
  console.log(`[music ipc] call ${label}`, ...args.map((arg) => (typeof arg === 'object' ? JSON.stringify(arg) : arg)));
  return ipcRenderer.invoke(channel, ...args)
    .then((result) => {
      console.log(`[music ipc] done ${label}`, result);
      return result;
    })
    .catch((error: any) => {
      const message = error && error.message ? error.message : String(error);
      console.error(`[music ipc] ${label} 失败:`, error);
      throw new Error(`[${label}] ${message}`);
    });
}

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

  // 在线点歌：三个音乐平台共用，同一时间只有当前选中的平台生效
  openMusicLogin: (platform: string) => ipcRenderer.send('open-music-login', platform),
  musicCookieStatus: (platform: string) => invokeMusic('music-cookie-status', 'music-cookie-status', platform),
  musicImportCookie: (platform: string, cookie: string) =>
    invokeMusic('music-import-cookie', 'music-import-cookie', platform, cookie),
  musicClearSession: (platform: string) => invokeMusic('music-clear-session', 'music-clear-session', platform),
  musicPlaylists: (platform: string) => invokeMusic('music-playlists', 'music-playlists', platform),
  musicPlaylistSongs: (platform: string, id: string) =>
    invokeMusic('music-playlist-songs', 'music-playlist-songs', platform, id),
  musicSearch: (platform: string, keyword: string) => invokeMusic('music-search', 'music-search', platform, keyword),
  musicPlayUrl: (platform: string, song: any) =>
    invokeMusic(
      'music-play-url',
      'music-play-url',
      platform,
      song ? JSON.parse(JSON.stringify(song)) : song
    ),
  musicLyric: (platform: string, song: any) =>
    invokeMusic('music-lyric', 'music-lyric', platform, song ? JSON.parse(JSON.stringify(song)) : song),
  onMusicLoginChanged: (cb: (platform: string) => void) => {
    ipcRenderer.removeAllListeners('music-login-changed');
    ipcRenderer.on('music-login-changed', (_event, platform) => cb(platform));
  },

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