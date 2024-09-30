const Path = require('path');
const vuePlugin = require('@vitejs/plugin-vue')

const { defineConfig } = require('vite');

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
    plugins: [vuePlugin()],
    server: {
        // host: '0.0.0.0',
        port: 6678,
        proxy: {
            '/dy': {
                target: 'https://live.douyin.com',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/dy/, '')
            }
        }
    }
});

module.exports = config;
