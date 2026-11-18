<template>
    <nav class="side-nav" aria-label="主功能导航">
        <div class="side-nav__label">功能区</div>
        <el-menu class="side-menu" :default-active="active" @select="onSelect">
            <el-menu-item index="/Main/Home">
                <el-icon><HomeFilled /></el-icon>
                <span>首页</span>
            </el-menu-item>
            <el-menu-item index="/Main/Trigger">
                <el-icon><Aim /></el-icon>
                <span>游戏触发</span>
            </el-menu-item>
            <el-menu-item index="/Main/Overtime">
                <el-icon><Timer /></el-icon>
                <span>加班</span>
            </el-menu-item>
            <el-menu-item index="/Main/SongRequest">
                <el-icon><Music /></el-icon>
                <span>点歌</span>
            </el-menu-item>
        </el-menu>
        <div class="side-nav__footer">MITE 直播互动工具</div>
    </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();
const active = computed(() => route.path);
const onSelect = (index: string) => {
    if (index !== route.path) router.push(index);
};
</script>

<style scoped lang="less">
.side-nav {
    width: 152px;
    min-width: 152px;
    flex-shrink: 0;
    align-self: flex-start;
    display: flex;
    flex-direction: column;
    background: var(--ui-surface);
    border: 1px solid var(--ui-border);
    border-radius: var(--ui-radius);
    box-shadow: var(--ui-shadow-sm);
    overflow: hidden;
}

.side-nav__label {
    padding: var(--ui-space-3) var(--ui-space-4) var(--ui-space-2);
    font-size: var(--ui-font-xs);
    letter-spacing: 1px;
    color: var(--ui-text-muted);
}

.side-nav__footer {
    padding: var(--ui-space-3) var(--ui-space-4);
    border-top: 1px solid var(--ui-border);
    font-size: var(--ui-font-xs);
    color: var(--ui-text-muted);
    white-space: nowrap;
}

.side-menu {
    flex: 1;
    border-right: none !important;
    background-color: transparent !important;

    :deep(.el-menu-item) {
        height: 44px;
        line-height: 44px;
        margin: 0 var(--ui-space-2) var(--ui-space-1);
        border-radius: var(--ui-radius-sm);
        color: var(--ui-text-secondary);
        transition: background-color var(--ui-transition), color var(--ui-transition);

        .el-icon { margin-right: var(--ui-space-2); }

        &:hover {
            background-color: var(--ui-surface-hover) !important;
            color: var(--ui-text);
        }

        &.is-active {
            background-color: var(--ui-primary-soft) !important;
            color: var(--ui-primary);
            font-weight: 600;
        }
    }
}

@media (max-width: 768px) {
    .side-nav {
        width: 56px;
        min-width: 56px;
    }
    .side-nav__label,
    .side-nav__footer,
    .side-menu :deep(.el-menu-item) span { display: none; }
    .side-menu :deep(.el-menu-item) { justify-content: center; margin: 0 var(--ui-space-1); }
}
</style>
