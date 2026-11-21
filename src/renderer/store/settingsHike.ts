import { defineStore } from "pinia";
import type { RouteLocationNormalizedLoadedGeneric } from "vue-router";

interface PathSetting {
    pathName: string;
    smaller: boolean;
    opcity: number;
    backgroundColor: string;
    onTop: boolean;
    /** 独立窗口初始宽高；用户拖拽后的值会覆盖这里并随 pathSetting 一起持久化 */
    size?: [number, number];
    /** 子窗口内容字体大小倍率（点歌/游戏触发/加班子窗口用） */
    fontScale?: number;
}

/** 所有窗口配置的唯一默认值来源，改初始宽高只需动这里 */
const DEFAULT_PATH_SETTINGS: PathSetting[] = [{
    pathName: 'Main',
    smaller: false,
    opcity: 10,
    backgroundColor: 'rgba(0,0,0,1)',
    onTop: false,
}, {
    pathName: 'ChatList',
    smaller: false,
    opcity: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    onTop: false,
    size: [400, 600],
}, {
    pathName: 'GameTriggerWindow',
    smaller: false,
    opcity: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    onTop: false,
    size: [400, 500],
    fontScale: 1,
}, {
    pathName: 'OvertimeWindow',
    smaller: false,
    opcity: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    onTop: false,
    size: [400, 500],
    fontScale: 1,
}, {
    pathName: 'SongRequestWindow',
    smaller: false,
    opcity: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    onTop: false,
    size: [360, 200],
    fontScale: 1,
}];

const cloneDefaults = (): PathSetting[] =>
    DEFAULT_PATH_SETTINGS.map((item) => ({
        ...item,
        ...(item.size ? { size: [...item.size] as [number, number] } : {}),
    }));

export const useSettingsHikeStore = defineStore('settingsHike', {
    state: () => ({
        pathSetting: cloneDefaults(),
    }),
    getters: {
        getCurrentPathSetting: (state: any) => {
            return (route: RouteLocationNormalizedLoadedGeneric) =>
                state.pathSetting.find((e: any) => route.path.match(e.pathName));
        },
        getChildWindowSize: (state: any) => {
            return (pathName: string): [number, number] | undefined =>
                state.pathSetting.find((e: any) => pathName.match(e.pathName))?.size;
        },
    },
    actions: {
        setChildWindowSize(pathName: string, width: number, height: number) {
            const item = this.pathSetting.find((e) => pathName.match(e.pathName));
            if (item) item.size = [Math.round(width), Math.round(height)];
        },
    },
    persist: {
        omit: ['onTop', 'smaller'],
        // 老缓存里的 pathSetting 没有 size 字段。hydrate 后按 pathName 用默认配置补齐：
        // 新增字段始终带 DEFAULT_PATH_SETTINGS 里声明的初始值，用户拖拽后的尺寸保留。
        afterHydrate: ({ store }: any) => {
            const saved = store.pathSetting as PathSetting[];
            store.pathSetting = cloneDefaults().map((defaults) => {
                const hit = Array.isArray(saved)
                    ? saved.find((e) => e.pathName === defaults.pathName)
                    : undefined;
                return hit ? { ...defaults, ...hit } : defaults;
            });
        },
    },
});
