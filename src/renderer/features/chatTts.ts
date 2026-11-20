import { useBroadcastRoomMessage } from '../store/broadcastRoomMessage';
import type { TtsVoiceSettings } from '../store/broadcastRoomMessage';
import type { LiveFeature } from '../services/liveBus';

/**
 * 弹幕/礼物语音朗读（TTS）。
 * 优先用主进程的 Edge TTS（微软神经语音，自然），失败自动回退浏览器 speechSynthesis。
 * 由 store 里的开关控制；音色/语速/音调/音量按弹幕、礼物分别配置，每次播放前读取最新值。
 */

type SpeakStyle = 'chat' | 'gift';
interface SpeakItem {
  text: string;
  style: SpeakStyle;
}

const MAX_QUEUE = 8;
let queue: SpeakItem[] = [];
let running = false;
let currentAudio: HTMLAudioElement | null = null;
let currentObjectUrl: string | null = null;

/** 数字偏移转成 Edge TTS 参数，如 8 -> "+8%"、40 -> "+40Hz" */
const toEdgeRate = (v: number) => `${v >= 0 ? '+' : ''}${v}%`;
const toEdgePitch = (v: number) => `${v >= 0 ? '+' : ''}${v}Hz`;
const toEdgeVolume = (v: number) => `${v >= 0 ? '+' : ''}${v}%`;

/** 浏览器兜底语音（Edge TTS 失败时用） */
let zhVoice: SpeechSynthesisVoice | undefined;
function pickChineseVoice(): SpeechSynthesisVoice | undefined {
  if (typeof speechSynthesis === 'undefined') return undefined;
  if (zhVoice) return zhVoice;
  const voices = speechSynthesis.getVoices();
  zhVoice =
    voices.find((v) => /zh[-_]?CN/i.test(v.lang)) ||
    voices.find((v) => /^zh/i.test(v.lang)) ||
    voices.find((v) => /中文|Chinese|Huihui|Yaoyao|Kangkang/i.test(v.name));
  return zhVoice;
}

function fallbackSpeak(text: string, cfg: TtsVoiceSettings): Promise<void> {
  return new Promise((resolve) => {
    if (typeof speechSynthesis === 'undefined') return resolve();
    const utter = new SpeechSynthesisUtterance(text);
    const voice = pickChineseVoice();
    if (voice) utter.voice = voice;
    utter.lang = voice?.lang || 'zh-CN';
    utter.rate = Math.min(2, Math.max(0.1, 1 + cfg.rate / 100));
    utter.pitch = Math.min(2, Math.max(0, 1 + cfg.pitch / 100));
    utter.volume = Math.min(1, Math.max(0, (100 + cfg.volume) / 100));
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    speechSynthesis.speak(utter);
  });
}

/** 播放一段 mp3 字节，播放完成或出错时 resolve */
function playAudio(bytes: number[]): Promise<void> {
  return new Promise((resolve) => {
    try {
      const blob = new Blob([new Uint8Array(bytes)], { type: 'audio/mp3' });
      currentObjectUrl = URL.createObjectURL(blob);
      const audio = new Audio(currentObjectUrl);
      currentAudio = audio;
      const done = () => {
        audio.onended = null;
        audio.onerror = null;
        if (currentObjectUrl) {
          URL.revokeObjectURL(currentObjectUrl);
          currentObjectUrl = null;
        }
        currentAudio = null;
        resolve();
      };
      audio.onended = done;
      audio.onerror = done;
      audio.play().catch(done);
    } catch {
      resolve();
    }
  });
}

function stopAll(): void {
  queue = [];
  if (currentAudio) {
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio.pause();
    currentAudio = null;
  }
  if (currentObjectUrl) {
    URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = null;
  }
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

/** 串行消费队列；关闭开关后 running 会在下一轮退出 */
async function drain(): Promise<void> {
  if (running) return;
  running = true;
  while (queue.length) {
    const store = useBroadcastRoomMessage();
    if (!store.chatTtsEnabled) break;
    const item = queue.shift()!;
    // 每次播放前读取配置，设置层调整后下一条立即生效
    const cfg = store.ttsSettings[item.style];
    const style = {
      voice: cfg.voice,
      rate: toEdgeRate(cfg.rate),
      pitch: toEdgePitch(cfg.pitch),
      volume: toEdgeVolume(cfg.volume),
    };
    try {
      const bytes = await window.electronAPI.ttsSpeak(item.text, style);
      if (bytes && bytes.length) {
        await playAudio(bytes);
      } else {
        await fallbackSpeak(item.text, cfg);
      }
    } catch {
      await fallbackSpeak(item.text, cfg);
    }
  }
  running = false;
}

function enqueue(text: string, style: SpeakStyle): void {
  queue.push({ text, style });
  if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
  void drain();
}

const feature: LiveFeature = {
  name: 'chatTts',
  priority: 20,
  handle(_msg, ctx) {
    const store = useBroadcastRoomMessage();
    if (!store.chatTtsEnabled) return;

    if (ctx.type === 'chat') {
      const content = ctx.content?.trim();
      if (!content) return;
      const nickname = ctx.nickname?.trim();
      enqueue(nickname ? `${nickname}说：${content}` : content, 'chat');
      return;
    }

    if (ctx.type === 'gift') {
      // repeatEnd=1 是连击结束消息，只用于清连击计数，不播报
      if (ctx.repeatEnd) return;
      const nickname = ctx.nickname?.trim() || '有观众';
      const giftName = ctx.giftName?.trim();
      if (!giftName) return;
      const count = ctx.giftCount > 1 ? ` ${ctx.giftCount} 个` : '';
      enqueue(`${nickname}送出了${giftName}${count}`, 'gift');
    }
  },
  install(pinia) {
    const store = useBroadcastRoomMessage(pinia);
    if (typeof speechSynthesis !== 'undefined') {
      speechSynthesis.getVoices();
      speechSynthesis.onvoiceschanged = () => {
        zhVoice = undefined;
        pickChineseVoice();
      };
    }
    // 关闭开关时立即停止当前朗读并清空队列
    const stopWatch = store.$subscribe((_mutation: unknown, state: { chatTtsEnabled: boolean }) => {
      if (!state.chatTtsEnabled) stopAll();
    });
    return () => {
      stopWatch();
      stopAll();
    };
  },
};

export default feature;
