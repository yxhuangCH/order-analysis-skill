#!/usr/bin/env node

/**
 * CDP Eval Simple - agent-browser eval命令的简化实现
 * 使用Node.js原生http模块连接Chrome Debug Protocol
 * 相比完整版，使用更简单但依赖chrome-remote-interface
 * 
 * 如果企业环境允许使用npm包，这是更简单的方案
 */

const http = require('http');
const { execSync } = require('child_process');

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m'
};

function log(level, message) {
  const prefix = {
    info: '[INFO]',
    warn: '[WARN]',
    error: '[ERROR]',
    success: '[SUCCESS]'
  }[level] || '[INFO]';
  
  const color = colors[level === 'success' ? 'green' : level === 'error' ? 'red' : level === 'warn' ? 'yellow' : 'reset'] || colors.reset;
  console.log(`${color}${prefix}${colors.reset} ${message}`);
}

/**
 * 检查并安装依赖
 */
function checkAndInstallDependencies() {
  try {
    require.resolve('chrome-remote-interface');
    return true;
  } catch (e) {
    log('warn', '未找到chrome-remote-interface，尝试安装...');
    try {
      execSync('npm install chrome-remote-interface --save-dev', {
        cwd: __dirname,
        stdio: 'inherit'
      });
      log('success', '依赖安装成功');
      return true;
    } catch (installErr) {
      log('error', '依赖安装失败，请手动运行: npm install chrome-remote-interface --save-dev');
      return false;
    }
  }
}

/**
 * 主函数
 */
async function main() {
  const args = process.argv.slice(2);
  
  // 解析参数
  let port = 9222;
  let host = 'localhost';
  let script = null;
  let scriptFile = null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    
    if (arg === '--port' || arg === '-p') {
      port = parseInt(args[++i], 10);
    } else if (arg === '--host' || arg === '-h') {
      host = args[++i];
    } else if (arg === '--file' || arg === '-f') {
      scriptFile = args[++i];
    } else if (!script && !arg.startsWith('-')) {
      script = arg;
    }
  }

  // 从文件读取脚本
  if (scriptFile) {
    const fs = require('fs');
    script = fs.readFileSync(scriptFile, 'utf8');
  }

  // 检查脚本
  if (!script) {
    console.error(`
用法: node cdp-eval-simple.js [选项] <脚本或脚本文件>

选项:
  -p, --port <端口>     CDP端口 (默认: 9222)
  -h, --host <主机>     CDP主机 (默认: localhost)
  -f, --file <文件>     从文件读取脚本

示例:
  node cdp-eval-simple.js "1 + 1"
  node cdp-eval-simple.js -p 9222 -f script.js
`);
    process.exit(1);
  }

  // 检查依赖
  if (!checkAndInstallDependencies()) {
    process.exit(1);
  }

  // 动态加载依赖（安装后需要重新加载）
  const CDP = require('chrome-remote-interface');

  try {
    log('info', `正在连接到 ${host}:${port}...`);
    
    const client = await CDP({
      port: port,
      host: host
    });

    const { Runtime } = client;

    log('info', '连接成功，执行脚本...');

    // 执行脚本
    const result = await Runtime.evaluate({
      expression: script,
      awaitPromise: true,
      returnByValue: true,
      timeout: 60000
    });

    // 处理结果
    if (result.exceptionDetails) {
      const error = result.exceptionDetails.exception;
      throw new Error(`脚本执行错误: ${error.description || error.value}`);
    }

    const value = result.result?.value;
    
    // 输出结果
    if (value !== undefined) {
      if (typeof value === 'object') {
        console.log(JSON.stringify(value, null, 2));
      } else {
        console.log(value);
      }
    }

    await client.close();
    process.exit(0);

  } catch (err) {
    log('error', err.message);
    process.exit(1);
  }
}

main().catch(err => {
  log('error', `未捕获的错误: ${err.message}`);
  process.exit(1);
});
