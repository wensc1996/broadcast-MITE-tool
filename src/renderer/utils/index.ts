const triggerActionOptions = [
    {
        value: "addRandomProperties",
        label: "随机增加属性",
    },
    {
        value: "removeRandomProperties",
        label: "随机减少属性",
    },
    {
        value: "spawnSkeleton",
        label: "生成骷髅",
    },
    {
        value: "spawnZombile",
        label: "生成僵尸",
    },
    {
        value: "spawnSpider",
        label: "生成蜘蛛",
    },
    {
        value: "spawnCreeper",
        label: "生成苦力怕",
    },
    {
        value: "spawnEntityPhaseSpider",
        label: "生成相位蜘蛛",
    },
    {
        value: "spawnEntityRevenant",
        label: "生成亡灵",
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
]
const modActions = [
    {
        value: "spawn:51",
        label: "生成骷髅",
    },
    {
        value: "spawn:54",
        label: "生成僵尸",
    },
    {
        value: "spawn:52",
        label: "生成蜘蛛",
    },
    {
        value: "spawn:50",
        label: "生成苦力怕",
    },
    {
        value: "spawn:519",
        label: "生成地狱苦力怕",
    },
    {
        value: "spawn:540",
        label: "生成相位蜘蛛",
    },
    {
        value: "spawn:524",
        label: "生成亡灵",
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
    }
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
const gameTypeOptions = [
    {
        value: "MITE-Legend",
        label: "MITE-传说",
        actions: triggerActionOptions
    },
    {
        value: "MITE-Extreme-Remaster",
        label: "MITE-极难重置",
        actions: [{
            value: "spawn:214",
            label: "生成拖曳骷髅",
        },{
            value: "spawn:213",
            label: "生成集群蜘蛛",
        },{
            value: "spawn:212",
            label: "生成蛛后",
        },{
            value: "spawn:211",
            label: "生成国王蜘蛛",
        },{
            value: "spawn:210",
            label: "生成镜像骷髅",
        }, {
            value: "spawn:208",
            label: "生成转移骷髅",
        }, {
            value: "spawn:207",
            label: "生成盗贼僵尸",
        }, {
            value: "spawn:206",
            label: "生成流浪女巫",
        }, {
            value: "spawn:203",
            label: "生成振金僵尸",
        }].concat(modActions)
    },
    {
        value: "MITE-Extreme",
        label: "MITE-极难",
        actions: [{
            value: "spawn:210",
            label: "生成镜像骷髅",
        }, {
            value: "spawn:208",
            label: "生成转移骷髅",
        }, {
            value: "spawn:207",
            label: "生成盗贼僵尸",
        }, {
            value: "spawn:206",
            label: "生成流浪女巫",
        }, {
            value: "spawn:203",
            label: "生成振金僵尸",
        }].concat(modActions)
    },
    {
        value: "MITE-GA-P14",
        label: "MITE-娱乐P14",
        actions: [{
            value: "spawn:208",
            label: "生成转移骷髅",
        }, {
            value: "spawn:207",
            label: "生成盗贼僵尸",
        }, {
            value: "spawn:206",
            label: "生成流浪女巫",
        }, {
            value: "spawn:203",
            label: "生成振金僵尸",
        }].concat(modActions)
    },
    {
        value: "MITE-ITE-P14",
        label: "MITE-基础振金",
        actions: [{
            value: "spawn:206",
            label: "生成流浪女巫",
        }, {
            value: "spawn:203",
            label: "生成振金僵尸",
        }].concat(modActions)
    },
    {
        value: "MITE",
        label: "MITE-基础",
        actions: modActions
    },
];
const formatDate = (date: Date)  => {
   const year = date.getFullYear();
   const month = ('0' + (date.getMonth() + 1)).slice(-2);
   const day = ('0' + date.getDate()).slice(-2);
   const hour = ('0' + date.getHours()).slice(-2);
   const minute = ('0' + date.getMinutes()).slice(-2);
   const second = ('0' + date.getSeconds()).slice(-2);
   return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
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
    CONNECT_STATUS
}