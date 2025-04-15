<template>
    <div Home>
        <div class="row jc-sb ai-c">
            <div class="control-btn-left">
                <div class="user-info-item">账号：{{ userInfoStore.account }}</div>
            </div>
            <div class="control-btn-right">
                <div v-if="userInfoStore" class="user-info">
                    
                    <div class="user-info-item">
                        开始时间：{{ formatDate(new Date(userInfoStore.start_date)) }} 结束时间：{{
                            formatDate(new Date(userInfoStore.end_date))
                        }}
                    </div>
                </div>
            </div>
        </div>
        <el-divider/>
        <div class="main row jc-sb">
            <div class="left flex1 fs-0">
                <MITEInteraction></MITEInteraction>
            </div>
            <div class="right flex1 fs-0">
                <Left></Left>
                <Right></Right>
            </div>
        </div>
    </div>
</template>
<script setup lang="ts">
import Left from "./Left.vue";
import Right from "./Right.vue";
import MITEInteraction from './MITEInteraction.vue'
import {
    formatDate
} from "../../utils/index";
import { useSettingsHikeStore } from "../../../renderer/store/settingsHike";
import { useRoute } from "vue-router";
const route = useRoute()
const settingStore = useSettingsHikeStore().getCurrentPathSetting(route);
import { useUserInfoStore } from '../../store/userInfo'
import { provide } from "vue";

const userInfoStore = useUserInfoStore()

provide('parent', {})

</script>

<style scoped lang="less">
div[Home] {
    .user-info {
        margin-top: 5px;
        padding: 5px;
        border: 1px solid #eee;

        .user-info-item {
            line-height: 20px;
        }
    }

    .main {
        .left {
            padding: 0 10px;
            margin-top: 30px;
        }

        .right {
            padding: 0 10px;
        }

        .control-btn-right {
            padding: 0 10px;
        }
    }
}
</style>
