import { IgnoreMouseEventsOptions } from "electron";

export interface DouyinCookieStatus {
  count: number;
  names: string[];
  loggedIn: boolean;
  reason?: string;
}

export interface DouyinRoomInfoResult {
  ok: boolean;
  roomId?: string;
  uniqueId?: string;
  roomTitle?: string;
  roomUserCount?: string;
  avatar?: string;
  reason?: string;
}

export interface DouyinImFetchResult {
  ok: boolean;
  status: number;
  base64: string;
  bytes: number;
  reason?: string;
}

/**
 * Should match main/preload.ts for typescript support in renderer
 */
export default interface ElectronApi {
  windowAction(action: string, pathName: string): void;
  reload: () => void;
  sendMessage: (message: string) => void
  alwaysTop: (flag: boolean, pathName: string) => void;
  setOpcity: (opacity: number) => void;
  setIgnoreMouseEvent: (ignore: boolean, options: IgnoreMouseEventsOptions, path: string) => void;
  setSize: (size: number[]) => void;
  openChildWindow: (path: string, width?: number, height?: number) => void;
  sizeStore: () => void;
  openDevTool: (routePath: string) => void;
  openDouyinWindow: (url: string) => void;
  closeDouyinWindow: () => void;

  probeLog: (message: string | string[]) => void;
  douyinCookieStatus: () => Promise<DouyinCookieStatus>;
  openDouyinLogin: () => void;
  onTappedFrame: (cb: (base64Frame: string) => void) => void;
  onDouyinWsUrl: (cb: (url: string) => void) => void;
  douyinImFetch: (url: string) => Promise<DouyinImFetchResult>;
  douyinRoomInfo: (roomNum: string) => Promise<DouyinRoomInfoResult>;
  clearDouyinSession: () => Promise<{
    ok: boolean;
    removed: number;
    remaining: number;
    reason?: string;
  }>;
  onChildWindowClosed: (cb: (pathName: string) => void) => void;
  onChildWindowResized: (
    cb: (data: { pathName: string; width: number; height: number }) => void
  ) => void;
}

declare global {
  interface Window {
    electronAPI: ElectronApi,
  }
}
