# 快速使用指南

## 替代方案速查表

| 需求 | 推荐方案 | 命令 |
|------|----------|------|
| **企业环境（无npm权限）** | cdp-eval.js | `node scripts/cdp-eval.js -f scripts/order-analysis.js` |
| 允许npm但不允许全局安装 | cdp-eval-simple.js | `node scripts/cdp-eval-simple.js -f scripts/order-analysis.js` |
| 只有curl，无Node.js | cdp-eval-curl.sh | `./scripts/cdp-eval-curl.sh -f scripts/order-analysis.js` |
| 可以使用全局npm包 | agent-browser（原始方案） | `agent-browser --cdp 9222 eval "$(cat scripts/order-analysis.js)"` |

## 企业环境快速开始

### 1. 启动Chrome Debug模式
```bash
sh scripts/check-cdp.sh
```

### 2. 配置脚本
编辑 `scripts/order-analysis.js`，将从浏览器DevTools复制的fetch代码粘贴进去：
```javascript
var result = fetch("https://your-system.com/api/orders", {
  "headers": { /* Copy as fetch 获取的headers */ },
  "body": "params=" + encodeURIComponent(JSON.stringify({
    productName: "API 网关",
    startDate: "2024-01-01",
    endDate: "2024-01-31"
  })),
  "method": "POST",
  "credentials": "include"
});

result.then(r => r.json()).then(data => {
  console.log(JSON.stringify(data.data || data));
});
```

### 3. 登录系统
手动打开Chrome访问内网系统，完成登录。

### 4. 获取数据
```bash
# 创建输出目录
OUTPUT_DIR=".output/order-analysis/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUTPUT_DIR"

# 执行脚本获取数据
node scripts/cdp-eval.js -f scripts/order-analysis.js > "$OUTPUT_DIR/order.json"
```

### 5. 查看帮助
```bash
# cdp-eval.js帮助
node scripts/cdp-eval.js --help

# 演示脚本
node scripts/demo.js
```

## 常见问题

### Q: Chrome Debug模式启动失败？
检查端口是否被占用：
```bash
lsof -i :9222
```
如果被占用，终止占用进程或修改脚本使用其他端口。

### Q: 脚本返回undefined？
检查脚本是否正确返回数据：
```javascript
// 错误示例
fetch('/api/data').then(r => r.json()); // 没有return

// 正确示例
fetch('/api/data').then(r => r.json()).then(data => {
  return data; // 确保有返回值
});
```

### Q: 认证失败？
确保在运行脚本前已在浏览器中登录系统。

## 测试脚本

使用演示脚本测试环境是否就绪：
```bash
node scripts/demo.js
```

## 更多帮助

- 完整文档：`README.md`
- Skill定义：`SKILL.md`
- 原始项目：[agent-browser](https://github.com/vercel-labs/agent-browser)
