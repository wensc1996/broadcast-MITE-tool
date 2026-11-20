import { EdgeTTS } from '@andresaya/edge-tts';

/** 中文女声（晓晓），自然度好；如换音色改这里即可 */
const TTS_VOICE = 'zh-CN-XiaoxiaoNeural';

let tts: EdgeTTS | null = null;
/** Edge TTS 同一个实例不能并发合成，用队列串行 */
let chain: Promise<Uint8Array | null> = Promise.resolve(null);

function getTts(): EdgeTTS {
  if (!tts) tts = new EdgeTTS({ timeout: 10000 });
  return tts;
}

export interface SpeechStyle {
  voice?: string;
  rate?: string;
  pitch?: string;
  volume?: string;
}

/** 弹幕：正常语速；礼物：更欢快（语速快、音调高） */
export const SPEECH_STYLES: Record<'chat' | 'gift', SpeechStyle> = {
  chat: { rate: '+8%', pitch: '+0Hz', volume: '+0%' },
  gift: { rate: '+8%', pitch: '+40Hz', volume: '+15%' },
};

/**
 * 合成文本为 mp3 字节。失败返回 null（渲染层可回退到浏览器 TTS）。
 * 内部串行执行，避免多条弹幕同时打爆 WebSocket。
 */
export function synthesizeSpeech(text: string, style?: SpeechStyle): Promise<Uint8Array | null> {
  const task = chain.then(async () => {
    if (!text.trim()) return null;
    try {
      const result = await getTts().generate(text, style?.voice || TTS_VOICE, {
        rate: style?.rate ?? SPEECH_STYLES.chat.rate,
        pitch: style?.pitch ?? SPEECH_STYLES.chat.pitch,
        volume: style?.volume ?? SPEECH_STYLES.chat.volume,
      });
      return result.audio;
    } catch (error) {
      console.error('[tts] 合成失败', error);
      return null;
    }
  });
  // 无论成功失败都让队列继续往下走
  chain = task.catch(() => null);
  return task;
}

/** 关闭时释放 */
export function disposeTts(): void {
  tts = null;
  chain = Promise.resolve(null);
}
