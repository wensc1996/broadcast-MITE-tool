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
  setIgnoreMouseEvent: (ignore: boolean, options?: IgnoreMouseEventsOptions) => void;
  setSize: (size: number[]) => void;
  sizeStore: () => void;
  openDevTool: () => void;
}

declare global {
  interface Window {
    electronAPI: ElectronApi,
  }
}
