import { defineStore } from "pinia";

/** 单组语音播报配置（弹幕 / 礼物各一份） */
export interface TtsVoiceSettings {
  /** Edge TTS 音色 */
  voice: string;
  /** 语速偏移百分比，8 表示 +8% */
  rate: number;
  /** 音调偏移 Hz，40 表示 +40Hz */
  pitch: number;
  /** 音量偏移百分比，15 表示 +15% */
  volume: number;
}

/** 可选的中文音色列表 */
export const TTS_VOICES = [
  { value: 'zh-CN-XiaoxiaoNeural', label: '晓晓（女）' },
  { value: 'zh-CN-XiaoyiNeural', label: '晓伊（女）' },
  { value: 'zh-CN-YunjianNeural', label: '云健（男）' },
  { value: 'zh-CN-YunxiNeural', label: '云希（男）' },
  { value: 'zh-CN-YunxiaNeural', label: '云夏（男）' },
  { value: 'zh-CN-YunyangNeural', label: '云扬（男）' },
  { value: 'zh-CN-liaoning-XiaobeiNeural', label: '晓北（女·东北话）' },
  { value: 'zh-CN-shaanxi-XiaoniNeural', label: '晓妮（女·陕西话）' },
];

/** 弹幕 / 礼物语音播报默认配置：统一语速 8%、不升调，仅音色不同 */
function createDefaultTtsSettings(): { chat: TtsVoiceSettings; gift: TtsVoiceSettings } {
  return {
    chat: { voice: 'zh-CN-XiaoxiaoNeural', rate: 8, pitch: 0, volume: 0 },
    gift: { voice: 'zh-CN-YunxiNeural', rate: 8, pitch: 0, volume: 15 },
  };
}

export const useBroadcastRoomMessage = defineStore('broadcastRoomMessage', {
    state: () => ({
        /**
         * 累计观看人数
         */
        totalUserCount: 0,
        /**
         * 主播粉丝数
         */
        followCount: 0,
        /**
         * 点赞数
         */
        likeCount: 0,
        /**
         * 在线观众
         */
        memberCount: 0,
        // 连接状态码
        connectCode: 100,
        // 头像
        roomAvatar: '',
        roomTitle: '标题',
        chatList: [] as Mess[],
        giftList: [] as Mess[],
        rankList: [] as RankItem[],
        roomNum: '',
        rnFlag: false,
        isOpenChatListWindow: false,
        /** 弹幕语音朗读开关 */
        chatTtsEnabled: false,
        /** 弹幕 / 礼物语音播报配置 */
        ttsSettings: createDefaultTtsSettings(),
        /** TTS 配置版本，升级时据此重置为新的默认值 */
        ttsSettingsVersion: 0,
    }),
    persist: {
        pick: ['roomNum', 'chatTtsEnabled', 'ttsSettings', 'ttsSettingsVersion'],
        afterHydrate: (context) => {
            const store = context.store as unknown as {
                ttsSettingsVersion?: number;
                ttsSettings: { chat: TtsVoiceSettings; gift: TtsVoiceSettings };
            };
            // 旧数据没有版本号，首次升级写入新默认；之后保留用户自定义
            if ((store.ttsSettingsVersion ?? 0) < 1) {
                store.ttsSettings = createDefaultTtsSettings();
                store.ttsSettingsVersion = 1;
            }
        },
    }
})