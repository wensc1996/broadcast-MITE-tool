import { IgnoreMouseEventsOptions } from "electron";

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
  openChildWindow: (path: string) => void;
  sizeStore: () => void;
  openDevTool: (routePath: string) => void;
  openDouyinWindow: (url: string) => void;
  closeDouyinWindow: () => void;
}

declare global {
  interface Window {
    electronAPI: ElectronApi,
  }
}
