import { useMITEInteractionStore } from '../store/miteInteraction';
import { encrypt } from '../utils/crypto';
import { gameTypeOptions } from '../utils';
import { TriggerType } from '../typings/types';
import type { LiveFeature, LiveContext } from '../services/liveBus';

type MiteStore = ReturnType<typeof useMITEInteractionStore>;

function getGiftAction(store: MiteStore, type: string, keywords: string): string {
  const target = store.getCurrentGameActions()?.actions.find(
    (e) => e.sourceType == type && e.keywords == keywords
  );
  if (!target) return 'comment';
  if (target.type != TriggerType.GAME) return 'comment';
  if (target.action != 'random') return target.action;
  const targetGame = gameTypeOptions.find((g) => store.currentGameType == g.value);
  if (!targetGame) return 'comment';
  const choices = targetGame.actions.filter((e) => e.value != 'random');
  return choices[Math.floor(Math.random() * choices.length)].value;
}

function getGiftPlayerName(store: MiteStore, type: string, keywords: string): string {
  const target = store.getCurrentGameActions()?.actions.find(
    (e) => e.sourceType == type && e.keywords == keywords
  );
  return target ? target.playerName : store.playerNameConfirm ?? '@a';
}

function relay(store: MiteStore, payload: any, ctx: LiveContext): void {
  const text = JSON.stringify({
    login_token: ctx.sendParams.login_token,
    account: ctx.sendParams.account,
    encryptMessage: encrypt(JSON.stringify(payload), ctx.sendParams.request_token),
  });
  try {
    store.pushWSSocket?.send(text);
  } catch (e) {
    console.warn('[gameTrigger] 转发失败', e);
  }
}

/** 游戏触发：按实时配置把弹幕 / 礼物转换成游戏指令 */
const feature: LiveFeature = {
  name: 'gameTrigger',
  priority: 20,
  handle(_msg, ctx) {
    const store = useMITEInteractionStore();
    if (ctx.type === 'chat') {
      if (!store.isPushMessageToGame) return;
      relay(store, { ...ctx.base, action: getGiftAction(store, 'comment', ctx.content) }, ctx);
      return;
    }
    if (ctx.type === 'gift' && ctx.giftCount > 0) {
      // 一次礼物只发一条 gift 指令
      relay(
        store,
        {
          ...ctx.base,
          action: getGiftAction(store, 'gift', ctx.giftName),
          playerName: getGiftPlayerName(store, 'gift', ctx.giftName),
        },
        ctx
      );
    }
  },
};

export default feature;
