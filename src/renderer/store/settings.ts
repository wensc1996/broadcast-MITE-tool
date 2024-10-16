import { defineStore } from "pinia";

export const useSettingStore = defineStore('setting', {
    state: () => ({
        smaller: false,
    }),
})