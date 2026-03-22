---
name: order-analysis
description: 分析产品升级工单，识别共性问题并提出产品改进建议。通过 agent-browser工具 访问工单系统，提取工单数据，进行问题分类、趋势分析和根因定位，输出改进方案。
---

## 核心工作流程

### 步骤 1: 前置检查
执行以下检查脚本，确保环境准备就绪：
```bash
# 检查 Chrome Debug 模式
sh scripts/check-cdp.sh

# 检查可选：使用 agent-browser（原始方案）
sh scripts/check-agent-browser.sh

# 或者使用零依赖的替代方案（推荐企业环境）
# 方案 A: 使用原生CDP实现（纯Node.js，零外部依赖）
# 方案 B: 使用简化版（自动安装chrome-remote-interface）
# 方案 C: 使用curl脚本（零Node.js依赖）
```

### 步骤 2: 打开工单系统页面
```bash
agent-browser --cdp 9222 open "https://inner.example.com"
```
### 步骤 3: 准备输出目录
创建以时间命名的输出目录（格式：YYYYMMDD-HHMMSS）：
```bash
OUTPUT_DIR=".output/order-analysis/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUTPUT_DIR"
```

### 步骤 4: 获取订单数据
在浏览器中打开页面后，**在同一 shell 会话中**执行以下命令获取订单的所有JSON数据：

#### 方案 A: 使用原生CDP实现（推荐企业环境）
```bash
# 零外部依赖，纯Node.js实现
node scripts/cdp-eval.js -f scripts/order-analysis.js > "$OUTPUT_DIR/order.json"

# 或者直接在命令行传递脚本
node scripts/cdp-eval.js "fetch('/api/orders').then(r => r.json())" > "$OUTPUT_DIR/order.json"
```

#### 方案 B: 使用简化版（需要安装chrome-remote-interface）
```bash
# 首次使用会自动安装依赖
node scripts/cdp-eval-simple.js -f scripts/order-analysis.js > "$OUTPUT_DIR/order.json"
```

#### 方案 C: 使用curl脚本（零Node.js依赖）
```bash
# 纯bash脚本，仅依赖curl
./scripts/cdp-eval-curl.sh -f scripts/order-analysis.js > "$OUTPUT_DIR/order.json"
```

#### 原始方案: 使用agent-browser（需要全局安装）
```bash
# 需要提前安装: npm install -g agent-browser
agent-browser --cdp 9222 eval "$(cat scripts/order-analysis.js)" > "$OUTPUT_DIR/order.json"
```

### 步骤 5: 分析数据
针对获取的订单数据，识别共性问题并提出产品改进建议，并将分析结果保存到 `$OUTPUT_DIR/order_report.md`

## 替代方案说明

### 方案对比

| 方案 | 依赖 | 安装要求 | 适用场景 |
|------|------|----------|----------|
| **cdp-eval.js** | 零外部依赖 | 仅需Node.js | **企业环境首选** |
| **cdp-eval-simple.js** | chrome-remote-interface | Node.js + npm | 允许npm的环境 |
| **cdp-eval-curl.sh** | curl, jq(可选) | Bash环境 | 极简环境 |
| **agent-browser** | agent-browser全局安装 | Node.js + npm | 原始方案 |

### 使用原生CDP实现（推荐）
```bash
# 基本用法
node scripts/cdp-eval.js -f scripts/order-analysis.js

# 指定端口
node scripts/cdp-eval.js -p 9222 -f scripts/order-analysis.js

# 直接执行代码
node scripts/cdp-eval.js "document.title"
```

## agent-browser 使用方法（原始方案）

使用 `agent-browser` 进行网页自动化操作。运行 `agent-browser --help` 查看所有命令。
**注意**: 所有 `agent-browser` 命令应加上 --cdp 9222 参数，例如 `agent-browser --cdp 9222 open https://www.baidu.com/`

用法:
1. `agent-browser --cdp 9222 open <url>` - 访问指定页面
2. `agent-browser --cdp 9222 snapshot -i` - 获取可交互元素及其引用 (@e1, @e2)
3. `agent-browser --cdp 9222 click @e1` / `fill @e2 "text"` - 通过引用与页面元素交互
4. 页面变化后重新执行 snapshot

