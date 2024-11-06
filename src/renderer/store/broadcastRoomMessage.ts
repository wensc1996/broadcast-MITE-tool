import { defineStore } from "pinia";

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
        isOpenChatListWindow: false
    }),
    persist: {
        pick: ['roomNum']
    }
})