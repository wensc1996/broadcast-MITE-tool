import { defineStore } from "pinia";

export const useLivePlayers = defineStore('useLivePlayers', {
    state: () => ({
        currentActivePlayer: {} as any,
        hotMessageList: [] as any[],
        playerList: [] as any[]
    }),
})