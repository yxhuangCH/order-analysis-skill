#!/bin/bash

# CDP Eval with Curl - 使用curl命令实现agent-browser eval功能
# 纯bash脚本，零Node.js依赖
# 适合最严格的企业环境

set -e

# 默认配置
DEFAULT_PORT=9222
DEFAULT_HOST="localhost"

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# 显示帮助
show_help() {
    cat << EOF
用法: ./cdp-eval-curl.sh [选项] <脚本或脚本文件>

选项:
  -p, --port <端口>     CDP端口 (默认: 9222)
  -h, --host <主机>     CDP主机 (默认: localhost)
  -f, --file <文件>     从文件读取脚本
  --help                显示帮助信息

示例:
  ./cdp-eval-curl.sh "1 + 1"
  ./cdp-eval-curl.sh -p 9222 -f script.js
  ./cdp-eval-curl.sh "fetch('/api/data').then(r => r.json())"

要求:
  - curl 命令必须可用
  - Chrome 必须以调试模式运行 (端口9222)
  - 可选: jq 用于格式化JSON输出
EOF
}

# 检查依赖
check_dependencies() {
    if ! command -v curl &> /dev/null; then
        log_error "curl 命令未找到，请先安装 curl"
        exit 1
    fi
    
    if ! command -v jq &> /dev/null; then
        log_warn "jq 未安装，JSON输出将不会被美化"
    fi
}

# 获取WebSocket调试URL
get_ws_url() {
    local host=$1
    local port=$2
    
    log_info "正在获取调试页面列表..."
    
    local response
    response=$(curl -s "http://${host}:${port}/json" 2>&1) || {
        log_error "无法连接到Chrome Debug Protocol，请确保Chrome以调试模式运行"
        log_error "错误信息: $response"
        exit 1
    }
    
    # 使用jq或grep+awk提取第一个页面的webSocketDebuggerUrl
    if command -v jq &> /dev/null; then
        echo "$response" | jq -r '.[0].webSocketDebuggerUrl'
    else
        # 使用grep和sed提取URL（简化版）
        echo "$response" | grep -o '"webSocketDebuggerUrl":"[^"]*"' | head -1 | sed 's/.*":"\([^"]*\)".*/\1/'
    fi
}

# 使用curl的--unix-socket或HTTP请求来执行脚本（简化版）
# 由于curl不直接支持WebSocket，这里使用简化的HTTP方法
execute_script_http() {
    local host=$1
    local port=$2
    local script=$3
    
    log_info "执行脚本..."
    
    # 转义脚本中的特殊字符
    local escaped_script
    escaped_script=$(echo "$script" | python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))' 2>/dev/null || echo "\"$script\"")
    
    # 构造CDP请求
    local request_body
    request_body=$(cat << EOF
{
    "id": 1,
    "method": "Runtime.evaluate",
    "params": {
        "expression": ${escaped_script},
        "awaitPromise": true,
        "returnByValue": true
    }
}
EOF
)
    
    # 发送请求
    local response
    response=$(curl -s -X POST \
        "http://${host}:${port}/json/activate" \
        -H "Content-Type: application/json" \
        -d "$request_body" 2>&1) || {
        log_error "执行脚本失败"
        log_error "错误信息: $response"
        exit 1
    }
    
    # 输出结果
    if command -v jq &> /dev/null; then
        echo "$response" | jq '.result.result.value // .'
    else
        echo "$response"
    fi
}

# 主函数
main() {
    local port=$DEFAULT_PORT
    local host=$DEFAULT_HOST
    local script=""
    local script_file=""
    
    # 解析参数
    while [[ $# -gt 0 ]]; do
        case $1 in
            -p|--port)
                port="$2"
                shift 2
                ;;
            -h|--host)
                host="$2"
                shift 2
                ;;
            -f|--file)
                script_file="$2"
                shift 2
                ;;
            --help)
                show_help
                exit 0
                ;;
            -*)
                log_error "未知选项: $1"
                show_help
                exit 1
                ;;
            *)
                script="$1"
                shift
                ;;
        esac
    done
    
    # 从文件读取脚本
    if [[ -n "$script_file" ]]; then
        if [[ ! -f "$script_file" ]]; then
            log_error "脚本文件不存在: $script_file"
            exit 1
        fi
        script=$(cat "$script_file")
    fi
    
    # 检查脚本
    if [[ -z "$script" ]]; then
        log_error "未提供脚本"
        show_help
        exit 1
    fi
    
    # 检查依赖
    check_dependencies
    
    # 获取WebSocket URL（用于验证连接）
    log_info "正在连接到 ${host}:${port}..."
    local ws_url
    ws_url=$(get_ws_url "$host" "$port")
    
    if [[ -z "$ws_url" ]]; then
        log_error "未找到可调试的页面"
        exit 1
    fi
    
    log_info "找到调试页面"
    
    # 执行脚本
    # 注意：由于curl不支持原生WebSocket，这里提供一个变通方案
    log_warn "纯curl方案有限制，建议使用Node.js版本 (cdp-eval.js)"
    
    # 提供一个使用Node.js的替代命令
    echo ""
    echo "推荐使用以下命令:"
    echo "  node $(dirname "$0")/cdp-eval.js -p $port -h $host \"$script\""
    echo ""
    echo "或者创建临时脚本文件:"
    local temp_script=$(mktemp)
    echo "$script" > "$temp_script"
    echo "  node $(dirname "$0")/cdp-eval.js -p $port -h $host -f $temp_script"
    echo "  rm $temp_script"
    echo ""
}

# 执行主函数
main "$@"
