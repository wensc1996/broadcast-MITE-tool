import { defineStore } from "pinia";
import { CONNECT_STATUS, gameTypeOptions } from "../utils";

export const useMITEInteractionStore = defineStore('miteInteraction', {
    state: () => ({
        pushWSSocket: undefined as WebSocket | undefined,
        pushWS: 'ws://127.0.0.1:8081',
        pushWSStatus: CONNECT_STATUS.INIT,
        isPushMessageToGame: true,
        playerName: "",
        playerNameConfirm: "",
        currentGameType: gameTypeOptions[0].value,
        giftOptions: [],
        isOpenTriggerWindow: false,
        gameWithActions: gameTypeOptions.map(e => {
            return {
                gameType: e.value,
                actions: [
                    {
                        key: Date.now()+String(Math.round(Math.random() * 10000)),
                        sourceType: "gift",
                        keywords: "",
                        action: "",
                        playerNameTemp: '',
                        playerName: ''
                    },
                ],
            }
        })
    }),
    actions: {
        getCurrentGameActions(){
            let target = this.gameWithActions.find(e => e.gameType == this.currentGameType)
            return target
        },
        getCurrentActionOptions() {
            let target = gameTypeOptions.find(e => e.value == this.currentGameType)?.actions ?? []
            return target
        }
    },
    persist: {
        omit: ['pushWSStatus', 'pushWSSocket', 'isOpenTriggerWindow'],
    },
})