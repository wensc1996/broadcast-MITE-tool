const { spawnSync } = require('child_process');
const Path = require('path');

const defaultProxy = 'http://127.0.0.1:10808';
const proxy = process.env.MITE_BUILD_PROXY === undefined
    ? defaultProxy
    : process.env.MITE_BUILD_PROXY;

const env = { ...process.env };
if (proxy && proxy !== '0') {
    for (const key of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']) {
        if (!env[key]) env[key] = proxy;
    }
}

const cli = Path.join(__dirname, '..', 'node_modules', 'electron-builder', 'cli.js');
const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], {
    stdio: 'inherit',
    env,
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
