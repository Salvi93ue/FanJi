#!/usr/bin/env bash
# 凡几 v5 · 一键部署脚本（Ubuntu 22.04 / 24.04 & Debian 12）
# 用法 1（有域名，自动签发 HTTPS 证书，推荐）：
#   把 fanji-deploy.tgz 和本文件放在同一目录，执行：
#   sudo bash setup.sh fanji.example.com
# 用法 2（暂未绑域名，仅启动本机回环服务，配合 Cloudflare Tunnel 或 Nginx 使用）：
#   sudo bash setup.sh
set -euo pipefail

DOMAIN="${1:-}"
APP_DIR=/opt/fanji
DATA_DIR=/var/lib/fanji
PKG="$(dirname "$0")/fanji-deploy.tgz"

if [ "$(id -u)" != "0" ]; then echo "请用 root 运行（或 sudo bash setup.sh [域名]）"; exit 1; fi
if [ ! -f "$PKG" ]; then echo "没找到 $PKG，请把 fanji-deploy.tgz 放在 setup.sh 旁边"; exit 1; fi

echo "==> 1/5 安装 Node.js 22 LTS（v5 需要 >= 22.5 原生 node:sqlite）"
NODE_MAJOR=0
if command -v node >/dev/null; then
  NODE_MAJOR="$(node -v | cut -d. -f1 | tr -d v)"
fi
if [ "$NODE_MAJOR" -lt 22 ]; then
  apt-get update -y
  apt-get install -y ca-certificates curl gnupg
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
node -v

echo "==> 2/5 解压到 $APP_DIR"
mkdir -p "$APP_DIR" "$DATA_DIR"
tar -xzf "$PKG" -C "$APP_DIR"

echo "==> 3/5 安装依赖并构建前端"
cd "$APP_DIR"
npm config set registry https://registry.npmmirror.com
npm ci --no-audit --no-fund || npm install --no-audit --no-fund
npm run build

echo "==> 4/5 创建低权限运行用户与 systemd 服务（仅监听 127.0.0.1:5178）"
id fanji >/dev/null 2>&1 || useradd --system --home "$DATA_DIR" --shell /usr/sbin/nologin fanji
chown -R fanji:fanji "$DATA_DIR"
cp "$APP_DIR/deploy/fanji.service" /etc/systemd/system/fanji.service
systemctl daemon-reload
systemctl enable fanji
systemctl restart fanji

echo "==> 5/5 检查后端健康状态"
sleep 2
if ! curl -fsS http://127.0.0.1:5178/api/ping >/dev/null; then
  echo "服务没响应，请查看日志：journalctl -u fanji -n 50"
  exit 1
fi
echo "✓ 凡几 v5 后端已在 127.0.0.1:5178 正常运行"

if [ -n "$DOMAIN" ]; then
  echo "==> 配置 Caddy 自动 HTTPS 反代：$DOMAIN"
  if ! command -v caddy >/dev/null; then
    apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -y && apt-get install -y caddy
  fi
  cat > /etc/caddy/Caddyfile <<EOF
$DOMAIN {
    encode zstd gzip
    reverse_proxy 127.0.0.1:5178 {
        header_up X-Forwarded-For {remote_host}
        header_up X-Real-IP {remote_host}
    }
}
EOF
  systemctl enable caddy
  systemctl restart caddy
  echo "✓ 已完成自动 HTTPS 部署！访问地址：https://$DOMAIN"
  echo "  请确认云服务器安全组已放行 TCP 80 与 443 端口，且域名 A 记录已指向本机公网 IP。"
else
  echo "提示：由于凡几端到端加密要求 HTTPS 安全上下文，未传域名时服务仅监听 127.0.0.1:5178。"
  echo "  - 已有域名：重新运行 sudo bash setup.sh 你的域名.com 即可自动配置 Caddy HTTPS；"
  echo "  - 暂无域名（临时 HTTPS 联调）：可安装 cloudflared 后运行："
  echo "    cloudflared tunnel --url http://127.0.0.1:5178"
fi
