import { useBroadcastRoomMessage } from '../store/broadcastRoomMessage';
import { useLivePlayers } from '../store/livePlayers';
import type { LiveFeature } from '../services/liveBus';

/** 首页展示：弹幕 / 礼物 / 观众 / 房间统计 */
const feature: LiveFeature = {
  name: 'display',
  priority: 10,
  handle(msg, ctx) {
    const room = useBroadcastRoomMessage();
    const players = useLivePlayers();
    switch (ctx.type) {
      case 'chat':
        room.chatList.unshift(msg);
        if (room.chatList.length == 20) room.chatList.pop();
        break;
      case 'member':
        players.hotMessageList.push(msg);
        room.memberCount = msg.memberCount;
        break;
      case 'like':
        players.hotMessageList.push(msg);
        room.likeCount = msg.likeCount;
        break;
      case 'gift':
        // repeatEnd=1 是连击结束消息，只用于清连击计数，不进列表
        if (!ctx.repeatEnd) room.giftList.unshift(msg);
        break;
      case 'social':
        players.hotMessageList.push(msg);
        room.followCount = msg.followCount;
        break;
      case 'room':
        room.memberCount = msg.memberCount;
        room.totalUserCount = msg.totalUserCount;
        room.rankList.length = 0;
        room.rankList.push(...msg.rank);
        break;
    }
  },
};

export default feature;
