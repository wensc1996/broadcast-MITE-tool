/**
 * Should match main/preload.ts for typescript support in renderer
 */
export default interface ElectronApi {
  reload: () => void;
  sendMessage: (message: string) => void
  alwaysTop: (flag: boolean) => void;
  setOpcity: (opacity: number) => void;
}

declare global {
  interface Window {
    electronAPI: ElectronApi,
  }
}
