const Path = require('path');
const vuePlugin = require('@vitejs/plugin-vue')

const { defineConfig } = require('vite');
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'

/**
 * https://vitejs.dev/config
 */
const config = defineConfig({
    root: Path.join(__dirname, 'src', 'renderer'),
    publicDir: 'public',
    open: true,
    build: {
        outDir: Path.join(__dirname, 'build', 'renderer'),
        emptyOutDir: true,
    },
    plugins: [
        vuePlugin(),
        AutoImport({
            resolvers: [ElementPlusResolver()],
        }),
        Components({
            resolvers: [ElementPlusResolver()],
        }),
    ],
    server: {
        // host: '0.0.0.0',
        port: 6678,
        proxy: {
            '/dy': {
                target: 'https://live.douyin.com',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/dy/, '')
            },
            '/mite-broadcast':{
                target: 'https://wensc.cn:7004',
                changeOrigin: true,
            },
        }
    }
});

module.exports = config;
