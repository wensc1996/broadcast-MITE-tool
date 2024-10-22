import { defineStore } from "pinia";

export const useUserInfoStore = defineStore('userInfoStore', {
    state: () => ({
        "user_id": "",
        "start_date": "",
        "end_date": "",
        "account": "",
        "remark": null,
        "login_token": "",
        "login_token_expired_time": null,
        "request_token": ""
    }),
    persist: {
        pick: ['login_token']
    },
})