import type { Pinia } from 'pinia';

/**
 * 直播间消息总线。
 * 生产端（liveService）只负责 emit 一条归一化后的消息，业务以 feature 形式订阅。
 * 新增业务 = 在 src/renderer/features/ 下新增一个文件，中心代码零改动。
 */

export interface LiveContext {
  type: string;
  /** 已清洗括号的昵称 */
  nickname: string;
  /** 已清洗括号的内容 */
  content: string;
  giftName: string;
  /** 连击增量：repeatEnd=1 或解析不到时为 0 */
  giftCount: number;
  repeatEnd: number;
  sendParams: {
    login_token: string;
    account: string;
    request_token: string;
  };
  /** 发给游戏的基础报文，feature 只需覆盖 action / playerName */
  base: {
    playerName: string;
    type: string | undefined;
    nickname: string;
    content: string;
    action: string;
    plaftform: string;
    count: number;
  };
}

export interface LiveFeature {
  name: string;
  priority: number;
  /** 每条消息到达时调用 */
  handle?: (msg: Mess, ctx: LiveContext) => void;
  /** 常驻安装一次（如 store 订阅），可返回清理函数 */
  install?: (pinia: Pinia) => void | (() => void);
}

let features: LiveFeature[] = [];
let disposers: Array<() => void> = [];
let installed = false;

export function emit(msg: Mess, ctx: LiveContext): void {
  for (const feature of features) {
    if (!feature.handle) continue;
    try {
      feature.handle(msg, ctx);
    } catch (e) {
      // 单个业务失败不能影响其它订阅者
      console.warn(`[liveBus] ${feature.name} 处理失败`, e);
    }
  }
}

export function installFeatures(pinia: Pinia): void {
  if (installed) return;
  installed = true;
  const modules = import.meta.glob('../features/*.ts', { eager: true }) as Record<
    string,
    { default?: LiveFeature }
  >;
  for (const path of Object.keys(modules)) {
    const feature = modules[path]?.default;
    if (!feature || !feature.name) continue;
    features.push(feature);
    if (feature.install) {
      const dispose = feature.install(pinia);
      if (typeof dispose === 'function') disposers.push(dispose);
    }
  }
  features.sort((a, b) => a.priority - b.priority);
  console.log(`[liveBus] 已加载 features: ${features.map((f) => f.name).join(', ') || '(无)'}`);
}

export function disposeFeatures(): void {
  disposers.forEach((fn) => {
    try {
      fn();
    } catch (e) {
      // ignore
    }
  });
  disposers = [];
  features = [];
  installed = false;
}
