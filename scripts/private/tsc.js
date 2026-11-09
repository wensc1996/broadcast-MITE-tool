const Path = require('path');
const ChildProcess = require('child_process');
const Chalk = require('chalk');

function compile(directory) {
  return new Promise((resolve, reject) => {
    // 直接执行 node scripts/build.js 时 PATH 里没有 node_modules/.bin，
    // 用 node + 本地 typescript 入口，保证主进程（含抖音修复）一定被编译出来。
    const tscBin = Path.join(__dirname, '..', '..', 'node_modules', 'typescript', 'bin', 'tsc');
    const command = `"${process.execPath}" "${tscBin}"`;
    const tscProcess = ChildProcess.exec(command, {
      cwd: directory,
    });

    tscProcess.stdout.on('data', data =>
        process.stdout.write(Chalk.yellowBright(`[tsc] `) + Chalk.white(data.toString()))
    );
    tscProcess.stderr.on('data', data =>
        process.stderr.write(Chalk.yellowBright(`[tsc] `) + Chalk.white(data.toString()))
    );

    tscProcess.on('exit', exitCode => {
      if (exitCode > 0) {
        reject(new Error(`tsc exited with code ${exitCode}`));
      } else {
        resolve();
      }
    });
  });
}

module.exports = compile;
