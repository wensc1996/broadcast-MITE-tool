import { defineStore } from "pinia";

export const useSettingStore = defineStore('setting', {
    state: () => ({
        smaller: false,
        opcity: 10,
        backgroundColor: 'rgba(0,0,0,1)',
        onTop: false,
    }),
    persist: {
        omit: ['onTop', 'smaller'],
    },
})