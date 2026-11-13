import { defineStore } from "pinia";
import { CONNECT_STATUS, gameTypeOptions } from "../utils";
import { TimeUnit, TriggerType } from "../typings/types";

export const useMITEInteractionStore = defineStore('miteInteraction', {
    state: () => ({
        pushWSSocket: undefined as WebSocket | undefined,
        pushWS: 'ws://127.0.0.1:8081',
        pushWSStatus: CONNECT_STATUS.INIT,
        isPushMessageToGame: true,
        playerName: "",
        playerNameConfirm: "",
        currentGameType: gameTypeOptions[0].value,
        giftOptions: [] as Array<any>,
        isOpenTriggerWindow: false,
        isOpenOvertimeWindow: false,
        resetTime: 0,
        workTimeMessageList: [] as Array<any>,
        gameWithActions: gameTypeOptions.map(e => {
            return {
                gameType: e.value,
                actions: [
                    {
                        type: TriggerType.GAME,
                        key: Date.now() + String(Math.round(Math.random() * 10000)),
                        sourceType: "gift",
                        keywords: "",
                        action: "",
                        playerNameTemp: '',
                        playerName: '',
                        timeValue: 0,
                        timeIsRandom: false,
                        timeRandomMin: 0,
                        timeRandomMax: 0,
                        timeForceRandom: true,
                        timeUnit: TimeUnit.SECONDS,
                        count: 1,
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
        omit: ['pushWSStatus', 'pushWSSocket', 'isOpenTriggerWindow', 'isOpenOvertimeWindow', 'workTimeMessageList'],
    },
})