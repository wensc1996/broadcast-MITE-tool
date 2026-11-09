interface Entry {
  key: string;
  value: string;
}

export interface DecodedResponse {
  messages: proto.Message[];
  cursor: string;
  fetchInterval: number;
  needAck: boolean;
  internalExt: string;
  now: number;
}

export interface DecodedFrame extends DecodedResponse {
  logId: number;
  payloadType: string;
}

function toBytes(raw: ArrayBuffer | Uint8Array | string): Uint8Array {
  if (raw instanceof Uint8Array) return raw;
  if (typeof raw === 'string') return Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
  return new Uint8Array(raw);
}

function inflate(payload: Uint8Array): Uint8Array {
  try {
    return pako.inflate(payload);
  } catch (e) {
    return pako.ungzip(payload);
  }
}

function stringToBytes(value: string): Uint8Array {
  const bytes: number[] = [];
  for (const char of value) {
    const code = char.charCodeAt(0);
    code < 128
      ? bytes.push(code)
      : code < 2048
      ? (bytes.push(192 + (code >> 6)), bytes.push(128 + (63 & code)))
      : code < 65536 &&
        (bytes.push(224 + (code >> 12)), bytes.push(128 + ((code >> 6) & 63)), bytes.push(128 + (63 & code)));
  }
  return Uint8Array.from(bytes);
}

/** 解析 im/fetch 返回的 Response 二进制（响应体可能是 gzip） */
export function decodeResponse(raw: ArrayBuffer | Uint8Array): DecodedResponse | null {
  try {
    let bytes = toBytes(raw);
    if (bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      bytes = pako.ungzip(bytes);
    }
    const res: proto.Response = proto.Response.deserializeBinary(bytes);
    return {
      messages: res.getMessagesList() || [],
      cursor: res.getCursor() || '',
      fetchInterval: Number(res.getFetchinterval()) || 0,
      needAck: !!res.getNeedack(),
      internalExt: res.getInternalext() || '',
      now: Number(res.getNow()) || 0,
    };
  } catch (e) {
    return null;
  }
}

/** 解析页面 WS / 工具 WS / CDP 抓帧的 PushFrame 二进制 */
export function decodeFrame(raw: ArrayBuffer | Uint8Array): DecodedFrame | null {
  try {
    const frame: proto.PushFrame = proto.PushFrame.deserializeBinary(toBytes(raw));
    const headers = frame.getHeaderslistMap().map_;
    let gzipFlag = false;
    for (const t of Object.values<Entry>(headers)) {
      if ('compress_type' === t.key && 'gzip' === t?.value) gzipFlag = true;
    }
    const payload: Uint8Array = gzipFlag ? inflate(frame.getPayload()) : frame.getPayload_asU8();
    const res = decodeResponse(payload);
    return {
      messages: res?.messages ?? [],
      cursor: res?.cursor ?? '',
      fetchInterval: res?.fetchInterval ?? 0,
      needAck: res?.needAck ?? false,
      internalExt: res?.internalExt ?? '',
      now: res?.now ?? 0,
      logId: frame.getLogid(),
      payloadType: frame.getPayloadtype() || '',
    };
  } catch (e) {
    return null;
  }
}

/**
 * 封装WebSocket客户端
 */
class Client {
  private socket;

  constructor(wsUrl: string) {
    'undefined' != typeof WebSocket && ((this.socket = new WebSocket(wsUrl)), (this.socket.binaryType = 'arraybuffer'));
  }
  onError(cb: (e: Event) => void) {
    this.socket?.addEventListener('error', cb);
  }
  onMessage(cb: (e: MessageEvent) => void) {
    this.socket?.addEventListener('message', cb);
  }
  onOpen(cb: () => void) {
    this.socket?.addEventListener('open', cb);
  }
  onClose(cb: (e: CloseEvent) => void) {
    this.socket?.addEventListener('close', cb);
  }
  /**
   * 向服务端发送消息
   * @param data 数据
   */
  send(data: any) {
    this.socket?.send(data);
  }
  ready() {
    return this.socket?.readyState;
  }
  close() {
    try {
      this.socket?.close();
    } catch (e) {
      // 已关闭
    }
  }
}

/**
 * 抖音弹幕客户端
 */
export class DyClient {
  private client: Client | undefined;
  private wsUrl: string;
  private pingStarted: boolean = !1;
  private pingTimer: ReturnType<typeof setTimeout> | undefined;

  public heartbeatDuration: number = 0;

  public onOpen: (() => void) | undefined;
  public onClose: ((e: CloseEvent) => void) | undefined;
  public onError: ((e: Event) => void) | undefined;
  public onMessage: ((e: MessageEvent) => void) | undefined;

  public accept: ((message: proto.Message) => void) | undefined;
  public onOff: ((flag: boolean, detail?: string) => void) | undefined;

  constructor() {
    this.client = undefined;
    this.wsUrl = '';
  }

  init(wsUrl: string) {
    if (!window.WebSocket) {
      console.log('您的浏览器不支持WebSocket');
      return;
    }
    this.wsUrl = wsUrl;
    this.client = new Client(wsUrl);
    this.client.onOpen(
      this.onOpen
        ? this.onOpen
        : () => {
            this.pingStarted = !0;
            this.ping();
            this.onOff && this.onOff(true);
          }
    );
    this.client.onClose(
      this.onClose
        ? this.onClose
        : (e: CloseEvent) => {
            this.pingStarted && (console.log('socket close ......', e.type), (this.pingStarted = !1));
            this.onOff && this.onOff(
              false,
              `close code=${e.code} reason=${e.reason || ''} wasClean=${e.wasClean}`
            );
          }
    );
    this.client.onError(
      this.onError
        ? this.onError
        : (e: Event) => {
            this.pingStarted = !1;
            console.error('[socket error]: ', e);
            this.onOff && this.onOff(false, `error type=${e.type}`);
          }
    );
    this.client.onMessage(
      this.onMessage
        ? this.onMessage
        : (e: MessageEvent) => {
            if (!this.client) return;
            const decoded = decodeFrame(e.data);
            if (!decoded) return;
            if (decoded.needAck) {
              const sf = new proto.PushFrame();
              sf.setPayloadtype('ack');
              sf.setPayload(stringToBytes(decoded.internalExt));
              sf.setLogid(decoded.logId);
              this.client.send(sf.serializeBinary());
            }
            decoded.messages.forEach((message: proto.Message) => {
              this.accept && this.accept(message);
            });
          }
    );
  }

  /** 关闭连接并停止心跳，避免重连后残留多个 WebSocket */
  close() {
    this.pingStarted = false;
    // 主动关闭（例如切换到新的房间连接）不能再触发 onOff(false) 的断线重连
    this.onOff = undefined;
    if (this.pingTimer) {
      clearTimeout(this.pingTimer);
      this.pingTimer = undefined;
    }
    this.client?.close();
    this.client = undefined;
  }

  ping() {
    const t = Math.max(1e4, Number(this.heartbeatDuration));
    if (this.client && this.client.ready() === 1) {
      const frame = new proto.PushFrame();
      frame.setPayloadtype('hb');
      this.client.send(frame.serializeBinary());
    }
    this.pingTimer = setTimeout(() => {
      this.pingStarted && this.ping();
    }, t);
  }
}

interface Mess {
  id: number;
  type: string | undefined;
  content: string;
  nickname: string;
  /**
   * 在线观众
   */
  memberCount: number;
  /**
   * 点赞数
   */
  likeCount: number;
  /**
   * 主播粉丝数
   */
  followCount: number;
  /**
   * 累计观看人数
   */
  totalUserCount: number;
  rank: RankItem[];
  gift: Gift;
}

interface Gift {
  name: string;
  // 礼物数量
  count: number;
  url: string;
  desc: string;
  // 单个价值-抖音币
  diamondCount?: number;
  // 可能为重复参数，大于0时为连击结束消息
  repeatEnd: number;
  giftId: string;
}

/**
 * 送礼点赞榜
 */
interface RankItem {
  nickname: string;
  avatar: string;
  rank: number;
}

/**
 * 单个字段读取失败不能让整条消息被丢弃。
 * 旧礼物分支里 data.getGift().getImage().getUrllistList()[0] 在礼物没有图片时
 * 会抛 TypeError，导致 handleMessage 整体失败、礼物列表和游戏转发全都收不到。
 */
function safe<T>(fn: () => T | undefined | null, fallback: T, label: string): T {
  try {
    const value = fn();
    return value === undefined || value === null ? fallback : value;
  } catch (e) {
    return fallback;
  }
}

/** 兼容 model.js 全小写 getter 与可能的驼峰命名 */
function anyGetter(obj: any, lower: string, camel: string, fallback: any = 0): any {
  return safe(() => (typeof obj?.[lower] === 'function' ? obj[lower]() : obj?.[camel]?.()), fallback, `${lower}`);
}

/**
 * 处理消息
 * @param message
 */
export const handleMessage = function (message: proto.Message) {
  const method = message.getMethod();
  const payload = message.getPayload();
  let data: any;
  let chat: Mess = {
    id: 0,
    type: undefined,
    nickname: '',
    content: '',
    memberCount: 0,
    likeCount: 0,
    followCount: 0,
    totalUserCount: 0,
    rank: [],
    gift: {
      name: '',
      count: 0,
      url: '',
      desc: '',
      repeatEnd: 0,
      giftId: ''
    }
  };
  switch (method) {
    // 进入
    case 'WebcastMemberMessage':
      data = proto.MemberMessage.deserializeBinary(payload);
      chat.type = 'member';
      chat.nickname = safe(() => data.getUser()?.getNickname?.(), '', 'member.nickname');
      chat.content = '来了';
      chat.memberCount = anyGetter(data, 'getMembercount', 'getMemberCount', 0);
      break;
    // 关注
    case 'WebcastSocialMessage':
      data = proto.SocialMessage.deserializeBinary(payload);
      chat.type = 'social';
      chat.nickname = safe(() => data.getUser()?.getNickname?.(), '', 'social.nickname');
      chat.content = '关注了主播';
      chat.followCount = anyGetter(data, 'getFollowcount', 'getFollowCount', 0);
      break;
    // 聊天
    case 'WebcastChatMessage':
      data = proto.ChatMessage.deserializeBinary(payload);
      chat.type = 'chat';
      chat.nickname = safe(() => data.getUser()?.getNickname?.(), '', 'chat.nickname');
      chat.content = safe(() => data.getContent?.(), '', 'chat.content');
      break;
    // 点赞
    case 'WebcastLikeMessage':
      data = proto.LikeMessage.deserializeBinary(payload);
      chat.type = 'like';
      chat.nickname = safe(() => data.getUser()?.getNickname?.(), '', 'like.nickname');
      chat.content = '为主播点赞了';
      chat.likeCount = safe(() => data.getTotal?.(), 0, 'like.count');
      break;
    // 礼物
    case 'WebcastGiftMessage': {
      data = proto.GiftMessage.deserializeBinary(payload);
      chat.type = 'gift';
      const gift = safe(() => data.getGift?.(), null, 'gift');
      chat.nickname = safe(() => data.getUser?.()?.getNickname?.(), '', 'gift.nickname');
      chat.content = safe(() => data.getCommon?.()?.getDescribe?.(), '', 'gift.describe');
      chat.gift.name = safe(() => gift?.getName?.(), '', 'gift.name');
      chat.gift.desc = safe(() => gift?.getDescribe?.(), '', 'gift.desc');
      chat.gift.count = anyGetter(data, 'getRepeatcount', 'getRepeatCount', 1);
      chat.gift.diamondCount = safe(
        () => gift?.getDiamondcount?.() ?? gift?.getDiamondCount?.(),
        0,
        'gift.diamond'
      );
      chat.gift.url = safe(() => {
        const urls = gift?.getImage?.()?.getUrllistList?.();
        return Array.isArray(urls) && urls.length ? urls[0] : '';
      }, '', 'gift.url');
      chat.gift.repeatEnd = anyGetter(data, 'getRepeatend', 'getRepeatEnd', 0);
      chat.gift.giftId = String(anyGetter(data, 'getGiftid', 'getGiftId', 0));
      break;
    }
    // 直播间统计
    case 'WebcastRoomUserSeqMessage':
      data = proto.RoomUserSeqMessage.deserializeBinary(payload);
      chat.type = 'room';
      chat.content = '';
      chat.memberCount = safe(() => data.getTotal?.(), 0, 'room.total');
      chat.totalUserCount = safe(() => data.getTotaluser?.(), 0, 'room.totalUser');
      const rank = safe(() => data.getRanksList?.(), [] as any[], 'room.ranks');
      for (const item of rank) {
        chat.rank.push({
          nickname: safe(() => item.getUser?.()?.getNickname?.(), '', 'rank.nickname'),
          avatar: safe(() => item.getUser?.()?.getAvatarthumb?.()?.getUrllistList?.()?.[0], '', 'rank.avatar'),
          rank: safe(() => item.getRank?.(), 0, 'rank.rank')
        });
      }
      break;
  }
  chat.id = safe(() => data?.getCommon?.()?.getMsgid?.(), 0, 'id');

  return chat;
};

function pickField(obj: any, ...names: string[]): any {
  for (const name of names) {
    if (obj && obj[name] !== undefined && obj[name] !== null) return obj[name];
  }
  return undefined;
}

/**
 * im/fetch 返回的是 JSON：{"data":[{common:{method,...},...}],"extra":{cursor,fetch_interval}}，
 * 不是 protobuf Response。按 JSON 结构映射成业务层使用的 Mess。
 */
export function handleJsonMessage(item: any): Mess | null {
  const common = item?.common;
  if (!common) return null;
  const method = String(common.method || '');
  const user = item.user || {};
  const gift = item.gift || {};
  const chat: Mess = {
    id: Number(pickField(common, 'msg_id', 'msgId') ?? 0) || 0,
    type: undefined,
    nickname: String(pickField(user, 'nickname', 'nickName') ?? ''),
    content: String(pickField(common, 'describe') ?? ''),
    memberCount: 0,
    likeCount: 0,
    followCount: 0,
    totalUserCount: 0,
    rank: [],
    gift: { name: '', count: 0, url: '', desc: '', repeatEnd: 0, giftId: '' },
  };

  switch (method) {
    case 'WebcastChatMessage':
      chat.type = 'chat';
      chat.content = String(pickField(item, 'content') ?? chat.content);
      break;
    case 'WebcastGiftMessage': {
      chat.type = 'gift';
      chat.gift.name = String(pickField(gift, 'name', 'gift_name') ?? '');
      chat.gift.desc = String(pickField(gift, 'describe', 'desc') ?? '');
      chat.gift.count =
        Number(pickField(item, 'repeat_count', 'repeatCount', 'combo_count', 'group_count') ?? 1) || 1;
      chat.gift.repeatEnd = Number(pickField(item, 'repeat_end', 'repeatEnd') ?? 0) || 0;
      chat.gift.diamondCount = Number(pickField(gift, 'diamond_count', 'diamondCount') ?? 0) || 0;
      chat.gift.giftId = String(pickField(item, 'gift_id', 'giftId') ?? '');
      const image = pickField(gift, 'image', 'icon');
      const urls = image?.url_list || image?.urllistList || image?.urlList;
      chat.gift.url = Array.isArray(urls) && urls.length ? String(urls[0]) : '';
      break;
    }
    case 'WebcastMemberMessage':
      chat.type = 'member';
      chat.content = '来了';
      chat.memberCount = Number(pickField(item, 'member_count', 'memberCount') ?? 0) || 0;
      break;
    case 'WebcastSocialMessage':
      chat.type = 'social';
      chat.content = '关注了主播';
      chat.followCount = Number(pickField(item, 'follow_count', 'followCount') ?? 0) || 0;
      break;
    case 'WebcastLikeMessage':
      chat.type = 'like';
      chat.content = '为主播点赞了';
      chat.likeCount = Number(pickField(item, 'total', 'count') ?? 0) || 0;
      break;
    case 'WebcastRoomUserSeqMessage':
      chat.type = 'room';
      chat.content = '';
      chat.memberCount = Number(pickField(item, 'total') ?? 0) || 0;
      chat.totalUserCount = Number(pickField(item, 'total_user', 'totalUser') ?? 0) || 0;
      break;
    default:
      return null;
  }
  return chat;
}

export interface MessageMeta {
  method: string;
  /** 毫秒时间戳，解析不到时为 0 */
  createTime: number;
  /** 仅礼物消息有效：1 表示连击结束消息 */
  repeatEnd: number;
}

/** 读取消息的时间戳与连击标记，供转发层做历史消息过滤/去重 */
export function readMessageMeta(message: proto.Message): MessageMeta {
  const method = message.getMethod();
  const meta: MessageMeta = { method, createTime: 0, repeatEnd: 0 };
  try {
    const payload = message.getPayload();
    let data: any;
    switch (method) {
      case 'WebcastMemberMessage':
        data = proto.MemberMessage.deserializeBinary(payload);
        break;
      case 'WebcastSocialMessage':
        data = proto.SocialMessage.deserializeBinary(payload);
        break;
      case 'WebcastChatMessage':
        data = proto.ChatMessage.deserializeBinary(payload);
        break;
      case 'WebcastLikeMessage':
        data = proto.LikeMessage.deserializeBinary(payload);
        break;
      case 'WebcastGiftMessage':
        data = proto.GiftMessage.deserializeBinary(payload);
        meta.repeatEnd = Number(data.getRepeatend?.() ?? data.getRepeatEnd?.() ?? 0);
        break;
      case 'WebcastRoomUserSeqMessage':
        data = proto.RoomUserSeqMessage.deserializeBinary(payload);
        break;
      default:
        return meta;
    }
    const common = data?.getCommon?.();
    if (common) {
      const raw = Number(common.getCreateTime?.() ?? common.getCreatetime?.() ?? 0);
      if (raw > 0) meta.createTime = raw > 1e12 ? raw : raw * 1000;
    }
  } catch (e) {
    // 解析不到就不过滤，避免误杀实时消息
  }
  return meta;
}
