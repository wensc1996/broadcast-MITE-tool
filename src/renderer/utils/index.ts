import { TimeUnit, TriggerType } from "../typings/types";

const triggerActionOptions = [
    {
        value: "addRandomProperties",
        label: "随机增加属性",
    },
    {
        value: "removeRandomProperties",
        label: "随机减少属性",
    }
]
const modActions = [
    {
        value: "random",
        label: "随机盲盒",
    },
    {
        value: "spawn:51",
        label: "骷髅",
    },
    {
        value: "spawn:54",
        label: "僵尸",
    },
    {
        value: "spawn:52",
        label: "蜘蛛",
    },
    {
        value: "spawn:50",
        label: "苦力怕",
    },
    {
        value: "spawn:519",
        label: "地狱苦力怕",
    },
    {
        value: "spawn:523",
        label: "亡灵",
    },
    {
        value: "spawn:531",
        label: "古尸",
    },
    {
        value: "spawn:532",
        label: "古尸守卫",
    },
    {
        value: "spawn:538",
        label: "骷髅领主",
    },
    {
        value: "spawn:539",
        label: "远古骷髅领主",
    },
    {
        value: "spawn:540",
        label: "相位蜘蛛",
    },
    {
        value: "addXp",
        label: "增加经验",
    },
    {
        value: "subXp",
        label: "减少经验",
    },
    {
        value: "addRandomPositivePotion",
        label: "随机增益BUFF",
    },
    {
        value: "addRandomNegativePotion",
        label: "随机负面BUFF",
    },
    {
        value: "killNeighbouringMob",
        label: "清除附近怪物",
    },
]
const triggerTypeOptions = [
    {
      value: "comment",
      label: "评论",
      disabled: true,
    },
    {
      value: "gift",
      label: "礼物",
      disabled: false,
    },
];
const groupTypeOptions = [
    {
      value: TriggerType.GAME,
      label: "游戏",
      disabled: false,
    },
    {
      value: TriggerType.TIME,
      label: "加班",
      disabled: false,
    },
];
const timeUnitOptions = [
    {
      value: TimeUnit.SECONDS,
      label: "秒",
      disabled: false,
    },
    {
      value: TimeUnit.MINUTES,
      label: "分钟",
      disabled: false,
    },
    {
        value: TimeUnit.HOURS,
        label: "小时",
        disabled: false,
    },
];

const gameTypeOptions = [
    {
        value: "MITE-Legend",
        label: "MITE-传说",
        actions: triggerActionOptions.concat(modActions)
    },
    {
        value: "MITE-Extreme-Remaster",
        label: "MITE-极难重置",
        actions: [{
            value: "spawn:214",
            label: "拖曳骷髅",
        },{
            value: "spawn:213",
            label: "集群蜘蛛",
        },{
            value: "spawn:212",
            label: "蛛后",
        },{
            value: "spawn:211",
            label: "国王蜘蛛",
        },{
            value: "spawn:210",
            label: "镜像骷髅",
        }, {
            value: "spawn:208",
            label: "转移骷髅",
        }, {
            value: "spawn:207",
            label: "盗贼僵尸",
        }, {
            value: "spawn:206",
            label: "流浪女巫",
        }, {
            value: "spawn:203",
            label: "振金僵尸",
        }].concat(modActions)
    },
    {
        value: "MITE-Extreme",
        label: "MITE-极难",
        actions: [{
            value: "spawn:210",
            label: "镜像骷髅",
        }, {
            value: "spawn:208",
            label: "转移骷髅",
        }, {
            value: "spawn:207",
            label: "盗贼僵尸",
        }, {
            value: "spawn:206",
            label: "流浪女巫",
        }, {
            value: "spawn:203",
            label: "振金僵尸",
        }].concat(modActions)
    },
    {
        value: "MITE-GA-P14",
        label: "MITE-娱乐P14",
        actions: [{
            value: "spawn:208",
            label: "转移骷髅",
        }, {
            value: "spawn:207",
            label: "盗贼僵尸",
        }, {
            value: "spawn:206",
            label: "流浪女巫",
        }, {
            value: "spawn:203",
            label: "振金僵尸",
        }].concat(modActions)
    },
    {
        value: "MITE-ITE-P14",
        label: "MITE-基础振金",
        actions: [{
            value: "spawn:206",
            label: "流浪女巫",
        }, {
            value: "spawn:203",
            label: "振金僵尸",
        }].concat(modActions)
    },
    {
        value: "MITE",
        label: "MITE-基础",
        actions: modActions
    },
];
const formatDate = (date: Date, format: string = 'yyyy-MM-dd hh:mm:ss')  => {
    const year = date.getFullYear()
    const month = date.getMonth() + 1
    const day = date.getDate()
    const hour = date.getHours()
    const minute = date.getMinutes()
    const second = date.getSeconds()
    return format.replace('yyyy', year.toString())
    .replace('MM', month.toString().padStart(2, '0'))
    .replace('dd', day.toString().padStart(2, '0'))
    .replace('hh', hour.toString().padStart(2, '0'))
    .replace('mm', minute.toString().padStart(2, '0'))
    .replace('ss', second.toString().padStart(2, '0'))
}
// 根据resetTime的时间秒数输出一个格式化的倒计时，输出格式为00:00:00
const formatResetTime = (resetTime: number) => {
    let hour = Math.floor(resetTime / 3600)
    let minute = Math.floor((resetTime - hour * 3600) / 60)
    let second = resetTime - hour * 3600 - minute * 60
    return `${hour < 10 ? '0' + hour : hour}:${minute < 10 ? '0' + minute : minute}:${second < 10 ? '0' + second : second}`
}
enum CONNECT_STATUS{
    CLOSE,
    ERROR,
    INIT,
    LOADING,
    OPEN
}
export{
    triggerActionOptions,
    triggerTypeOptions,
    formatDate,
    gameTypeOptions,
    CONNECT_STATUS,
    groupTypeOptions,
    timeUnitOptions,
    formatResetTime
}