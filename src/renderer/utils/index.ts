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
export{
    triggerActionOptions,
    triggerTypeOptions
}