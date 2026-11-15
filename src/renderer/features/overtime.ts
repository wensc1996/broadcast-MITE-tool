import { useMITEInteractionStore } from '../store/miteInteraction';
import { formatDate, formatResetTime } from '../utils';
import { TimeUnit, TriggerType } from '../typings/types';
import type { LiveFeature } from '../services/liveBus';

function getRandomInt(min: number, max: number): number {
  min = Math.ceil(min);
  max = Math.floor(max);
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** 加班：命中时间类触发器时把礼物增量换算成秒数 */
const feature: LiveFeature = {
  name: 'overtime',
  priority: 30,
  handle(_msg, ctx) {
    if (ctx.type !== 'gift' || ctx.giftCount <= 0) return;
    const store = useMITEInteractionStore();
    const target = store.getCurrentGameActions()?.actions.find(
      (e) => e.sourceType == 'gift' && e.keywords == ctx.giftName
    );
    if (!target || target.type != TriggerType.TIME) return;

    let timeTotal = 0;
    if (target.timeIsRandom) {
      if (target.timeForceRandom) {
        timeTotal = getRandomInt(target.timeRandomMin, target.timeRandomMax) * ctx.giftCount;
      } else {
        for (let i = 0; i < ctx.giftCount; i++) {
          timeTotal += getRandomInt(target.timeRandomMin, target.timeRandomMax);
        }
      }
    } else {
      const unit =
        target.timeUnit == TimeUnit.SECONDS
          ? target.timeValue
          : target.timeUnit == TimeUnit.MINUTES
          ? target.timeValue * 60
          : target.timeValue * 60 * 60;
      timeTotal = unit * ctx.giftCount;
    }
    store.resetTime += timeTotal;
    store.workTimeMessageList.unshift({
      time: formatDate(new Date(), 'hh:mm:ss'),
      nickname: ctx.base.nickname,
      giftName: ctx.giftName,
      giftCount: ctx.giftCount,
      positive: timeTotal > 0,
      changeText: timeTotal > 0
        ? '增加了' + formatResetTime(timeTotal)
        : '减少了' + formatResetTime(-timeTotal),
    });
    if (store.resetTime < 0) store.resetTime = 0;
  },
};

export default feature;
