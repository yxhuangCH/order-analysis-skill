#!/usr/bin/env node

/**
 * Demo脚本 - 演示cdp-eval.js的使用方法
 */

const http = require('http');

console.log('==============================================');
console.log('CDP Eval 演示脚本');
console.log('==============================================\n');

// 测试1: 简单的JavaScript执行
console.log('示例1: 简单计算');
console.log('代码: 2 + 2');
console.log('预期输出: 4');
console.log('\n命令:');
console.log('  node scripts/cdp-eval.js "2 + 2"\n');

// 测试2: 获取页面信息
console.log('示例2: 获取页面标题');
console.log('代码: document.title');
console.log('预期输出: 当前页面标题');
console.log('\n命令:');
console.log('  node scripts/cdp-eval.js "document.title"\n');

// 测试3: 执行fetch请求
console.log('示例3: 执行fetch请求');
console.log('代码: fetch("/api/orders").then(r => r.json())');
console.log('预期输出: API返回的JSON数据');
console.log('\n命令:');
console.log('  node scripts/cdp-eval.js "fetch(\"/api/orders\").then(r => r.json())"\n');

// 测试4: 从文件执行
console.log('示例4: 从文件执行复杂脚本');
console.log('文件: scripts/order-analysis.js');
console.log('预期输出: 工单数据JSON');
console.log('\n命令:');
console.log('  node scripts/cdp-eval.js -f scripts/order-analysis.js\n');

// 检查Chrome是否运行
console.log('==============================================');
console.log('检查Chrome Debug模式状态...');
console.log('==============================================\n');

const options = {
  hostname: 'localhost',
  port: 9222,
  path: '/json/version',
  method: 'GET',
  timeout: 2000
};

const req = http.request(options, (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    try {
      const version = JSON.parse(data);
      console.log('✅ Chrome Debug模式正在运行');
      console.log(`   浏览器: ${version.Browser}`);
      console.log(`   版本: ${version.Browser.split('/')[1]}`);
      console.log(`   协议版本: ${version['Protocol-Version']}`);
      console.log('\n您可以开始测试上述命令了！\n');
    } catch (e) {
      console.log('❌ Chrome Debug模式未运行');
      console.log('\n请先运行以下命令启动Chrome Debug模式：\n');
      console.log('  sh scripts/check-cdp.sh\n');
    }
  });
});

req.on('error', () => {
  console.log('❌ Chrome Debug模式未运行');
  console.log('\n请先运行以下命令启动Chrome Debug模式：\n');
  console.log('  sh scripts/check-cdp.sh\n');
});

req.on('timeout', () => {
  req.destroy();
  console.log('❌ 连接超时');
  console.log('\n请先运行以下命令启动Chrome Debug模式：\n');
  console.log('  sh scripts/check-cdp.sh\n');
});

req.end();
