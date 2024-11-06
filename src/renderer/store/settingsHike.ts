import { defineStore } from "pinia";
import { RouteLocationNormalizedLoadedGeneric } from "vue-router";

export const useSettingsHikeStore = defineStore('settingsHike', {
    state: () => ({
        pathSetting: [{
            pathName: 'Main',
            smaller: false,
            opcity: 10,
            backgroundColor: 'rgba(0,0,0,1)',
            onTop: false,
        }, {
            pathName: 'ChatList',
            smaller: false,
            opcity: 10,
            backgroundColor: 'rgba(0,0,0,1)',
            onTop: false,
        }, {
            pathName: 'GameTriggerWindow',
            smaller: false,
            opcity: 10,
            backgroundColor: 'rgba(0,0,0,1)',
            onTop: false,
        }]
    }),
    getters: {
        getCurrentPathSetting: (state: any) => {
            return (route : RouteLocationNormalizedLoadedGeneric) => state.pathSetting.find((e:any) => route.path.match(e.pathName))
        }
    },
    // persist: {
    //     omit: ['onTop', 'smaller'],
    // },
})