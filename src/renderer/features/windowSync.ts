import { useBroadcastRoomMessage } from '../store/broadcastRoomMessage';
import { useMITEInteractionStore } from '../store/miteInteraction';
import { useLivePlayers } from '../store/livePlayers';
import { useMusicStore } from '../store/music';
import type { LiveFeature } from '../services/liveBus';

/** 把主窗口的 store 变化广播给两个独立子窗口；常驻安装，不随菜单切换停止 */
const feature: LiveFeature = {
  name: 'windowSync',
  priority: 0,
  install() {
    // 双保险：子窗口只接收、不广播，避免 BroadcastChannel 自收自发形成回环
    if (/^#\/Child\//.test(location.hash)) return;
    const channel = new BroadcastChannel('windowSync');
    const room = useBroadcastRoomMessage();
    const mite = useMITEInteractionStore();
    const players = useLivePlayers();
    const music = useMusicStore();
    const stops = [
      room.$subscribe(
        (_mutation, state) =>
          channel.postMessage({
            type: 'update-room-message',
            data: { state: JSON.stringify(state) },
          }),
        { detached: true }
      ),
      mite.$subscribe(
        (_mutation, state) =>
          channel.postMessage({
            type: 'update-trigger-message',
            data: { state: JSON.stringify(state) },
          }),
        { detached: true }
      ),
      players.$subscribe(
        (_mutation, state) =>
          channel.postMessage({
            type: 'update-live-players',
            data: { state: JSON.stringify(state) },
          }),
        { detached: true }
      ),
      music.$subscribe(
        (_mutation, state) =>
          channel.postMessage({
            type: 'update-music',
            data: { state: JSON.stringify(state) },
          }),
        { detached: true }
      ),
    ];
    return () => {
      stops.forEach((stop) => stop());
      channel.close();
    };
  },
};

export default feature;
