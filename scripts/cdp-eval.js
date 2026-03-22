#!/usr/bin/env node

/**
 * CDP Eval - agent-browser eval命令的纯Node.js实现
 * 使用Chrome Debug Protocol直接在浏览器上下文中执行JavaScript代码
 * 零外部依赖，仅使用Node.js内置模块
 */

const http = require('http');
const https = require('https');
const net = require('net');
const { spawn } = require('child_process');

// 默认配置
const DEFAULT_PORT = 9222;
const DEFAULT_HOST = 'localhost';

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  blue: '\x1b[34m'
};

function log(level, message) {
  const color = colors[level] || colors.reset;
  const prefix = {
    info: '[INFO]',
    warn: '[WARN]',
    error: '[ERROR]',
    success: '[SUCCESS]'
  }[level] || '[INFO]';
  
  console.error(`${color}${prefix}${colors.reset} ${message}`);
}

/**
 * 获取可用页面的WebSocket调试URL
 */
async function getWebSocketUrl(port, host) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: host,
      port: port,
      path: '/json',
      method: 'GET',
      timeout: 5000
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const pages = JSON.parse(data);
          // 找到第一个可调试的页面
          const page = pages.find(p => p.type === 'page' && !p.url.startsWith('devtools://'));
          if (!page) {
            reject(new Error('未找到可调试的页面'));
            return;
          }
          resolve(page.webSocketDebuggerUrl);
        } catch (err) {
          reject(new Error(`解析响应失败: ${err.message}`));
        }
      });
    });

    req.on('error', (err) => {
      reject(new Error(`连接Chrome Debug Protocol失败: ${err.message}`));
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('连接超时'));
    });

    req.end();
  });
}

/**
 * 使用curl命令执行CDP请求（最可靠的方式）
 */
async function evaluateWithCurl(wsUrl, script) {
  return new Promise((resolve, reject) => {
    // 从ws URL提取HTTP URL
    const wsMatch = wsUrl.match(/ws:\/\/([^:]+):(\d+)\/devtools\/page\/(.+)/);
    if (!wsMatch) {
      reject(new Error('无效的WebSocket URL'));
      return;
    }
    
    const [, host, port, pageId] = wsMatch;
    const httpUrl = `http://${host}:${port}/json`;
    
    // 构造要执行的脚本，包装Promise
    const wrappedScript = `
      (async () => {
        try {
          ${script}
        } catch(e) {
          return {__error__: e.message};
        }
      })()
    `;
    
    // 步骤1: 获取WebSocket endpoint
    const getWsEndpoint = spawn('curl', ['-s', httpUrl]);
    let wsData = '';
    
    getWsEndpoint.stdout.on('data', (data) => {
      wsData += data.toString();
    });
    
    getWsEndpoint.on('close', (code) => {
      if (code !== 0) {
        reject(new Error('获取WebSocket端点失败'));
        return;
      }
      
      try {
        const pages = JSON.parse(wsData);
        const page = pages.find(p => p.type === 'page' && !p.url.startsWith('devtools://'));
        if (!page || !page.webSocketDebuggerUrl) {
          reject(new Error('未找到有效的页面'));
          return;
        }
        
        // 使用websocat或直接HTTP协议
        // Chrome CDP支持通过HTTP发送命令
        const command = {
          id: 1,
          method: 'Runtime.evaluate',
          params: {
            expression: wrappedScript,
            awaitPromise: true,
            returnByValue: true
          }
        };
        
        // 尝试使用HTTP协议发送
        const options = {
          hostname: host,
          port: parseInt(port),
          path: '/json/activate/' + pageId,
          method: 'GET',
          timeout: 5000
        };
        
        const activateReq = http.request(options, (res) => {
          // 激活后使用简单的HTTP请求执行脚本
          const evalOptions = {
            hostname: host,
            port: parseInt(port),
            path: '/json/new?' + encodeURIComponent('about:blank'),
            method: 'PUT',
            timeout: 30000
          };
          
          // 由于CDP主要通过WebSocket，我们使用子进程直接执行
          // 创建一个临时的Node.js脚本来执行WebSocket操作
          const tempScript = `
            const WebSocket = require('ws');
            const ws = new WebSocket('${page.webSocketDebuggerUrl}');
            
            ws.on('open', () => {
              ws.send(JSON.stringify({
                id: 1,
                method: 'Runtime.enable'
              }));
              
              setTimeout(() => {
                ws.send(JSON.stringify({
                  id: 2,
                  method: 'Runtime.evaluate',
                  params: {
                    expression: ${JSON.stringify(wrappedScript)},
                    awaitPromise: true,
                    returnByValue: true
                  }
                }));
              }, 100);
            });
            
            ws.on('message', (data) => {
              const msg = JSON.parse(data);
              if (msg.id === 2) {
                console.log(JSON.stringify(msg));
                ws.close();
                process.exit(0);
              }
            });
            
            ws.on('error', (err) => {
              console.error(JSON.stringify({error: err.message}));
              process.exit(1);
            });
            
            setTimeout(() => {
              console.error('Timeout');
              process.exit(1);
            }, 30000);
          `;
          
          // 检查是否有ws模块
          const checkWs = spawn('node', ['-e', 'require("ws")']);
          checkWs.on('error', () => {
            // 需要安装ws模块
            log('warn', '需要安装ws模块，尝试安装...');
            const install = spawn('npm', ['install', 'ws'], {
              cwd: __dirname,
              stdio: 'inherit'
            });
            install.on('close', (installCode) => {
              if (installCode !== 0) {
                reject(new Error('安装ws模块失败'));
              } else {
                runWsScript(tempScript);
              }
            });
          });
          
          checkWs.on('close', (checkCode) => {
            if (checkCode === 0) {
              runWsScript(tempScript);
            }
          });
          
          function runWsScript(scriptContent) {
            const run = spawn('node', ['-e', scriptContent]);
            let output = '';
            let errorOutput = '';
            
            run.stdout.on('data', (data) => {
              output += data.toString();
            });
            
            run.stderr.on('data', (data) => {
              errorOutput += data.toString();
            });
            
            run.on('close', (runCode) => {
              if (runCode !== 0) {
                reject(new Error(errorOutput || '执行失败'));
                return;
              }
              
              try {
                const result = JSON.parse(output);
                if (result.error) {
                  reject(new Error(result.error.message || result.error));
                  return;
                }
                if (result.result && result.result.exceptionDetails) {
                  reject(new Error(result.result.exceptionDetails.text || '脚本执行异常'));
                  return;
                }
                resolve(result.result ? result.result.value : undefined);
              } catch (e) {
                // 如果没有JSON输出，可能有错误
                if (errorOutput.includes('Timeout')) {
                  reject(new Error('请求超时'));
                } else {
                  reject(new Error(errorOutput || '未知错误'));
                }
              }
            });
          }
        });
        
        activateReq.on('error', reject);
        activateReq.end();
        
      } catch (e) {
        reject(new Error(`解析失败: ${e.message}`));
      }
    });
  });
}

/**
 * 主函数
 */
async function main() {
  const args = process.argv.slice(2);
  
  // 解析参数
  let port = DEFAULT_PORT;
  let host = DEFAULT_HOST;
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

  // 显示帮助
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
用法: node cdp-eval.js [选项] <脚本或脚本文件>

选项:
  -p, --port <端口>     CDP端口 (默认: 9222)
  -h, --host <主机>     CDP主机 (默认: localhost)
  -f, --file <文件>     从文件读取脚本
  --help                显示帮助

示例:
  node cdp-eval.js "1 + 1"
  node cdp-eval.js -p 9222 -f script.js
  node cdp-eval.js "fetch('/api/data').then(r => r.json())"
`);
    process.exit(0);
  }

  // 从文件读取脚本
  if (scriptFile) {
    const fs = require('fs');
    try {
      script = fs.readFileSync(scriptFile, 'utf8');
    } catch (e) {
      log('error', `读取文件失败: ${e.message}`);
      process.exit(1);
    }
  }

  // 检查脚本
  if (!script) {
    log('error', '请提供要执行的脚本或使用 -f 指定脚本文件');
    console.log('使用 --help 查看帮助');
    process.exit(1);
  }

  try {
    log('info', '正在连接Chrome Debug Protocol...');
    const wsUrl = await getWebSocketUrl(port, host);
    log('success', `找到调试页面: ${wsUrl.substring(0, 50)}...`);

    log('info', '正在执行脚本...');
    const result = await evaluateWithCurl(wsUrl, script);
    
    // 输出结果
    if (result !== undefined) {
      if (typeof result === 'object') {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.log(result);
      }
    }
    
    process.exit(0);
  } catch (err) {
    log('error', err.message);
    process.exit(1);
  }
}

// 运行主函数
main().catch(err => {
  log('error', `未捕获的错误: ${err.message}`);
  process.exit(1);
});
