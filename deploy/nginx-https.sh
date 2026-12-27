#!/usr/bin/env bash
# Publish an already-running MyBody service using a dedicated Nginx site and
# Certbot webroot validation. No panel database changes or rebuilds.
set -Eeuo pipefail
umask 022
cd "$(dirname "$0")/.."
domain=${1:-}
[[ $EUID == 0 && $domain =~ ^([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$ && ${#domain} -le 253 ]] || { echo "Usage: sudo bash deploy/nginx-https.sh home.example.com"; exit 1; }
fail(){ echo "未完成：$*" >&2; exit 1; }
for cmd in curl openssl nginx systemctl getent mktemp ip ss; do command -v "$cmd" >/dev/null || fail "缺少 $cmd"; done
systemctl is-active --quiet nginx || fail "未检测到系统 nginx.service 正在运行。请检查服务名称。"
systemctl is-active --quiet mybody || fail "mybody.service 尚未运行"
state_url="https://$domain/api/state"
state(){ curl -fsS --noproxy '*' --connect-timeout 5 --max-time 15 "$@" | grep -Eq '"setup":(true|false)'; }
curl -fsS --noproxy '*' --connect-timeout 3 --max-time 10 -H "Host: $domain" -H "X-Forwarded-Proto: https" http://127.0.0.1:3210/api/state |grep -Eq '"setup":(true|false)' || fail "应用接口未通过本机检查，请检查 mybody.service"
# An explicit address listener can take precedence over the wildcard listener.
# Try loopback and the server's own IPv4 interfaces, including cloud NAT targets.
mapfile -t addresses < <({ printf '127.0.0.1\n'; ip -4 -o addr show scope global | awk '{sub(/\/.*/,"",$4); print $4}'; } | awk 'NF && !seen[$0]++' | head -n 10)
local_state(){
  local addr
  for addr in "${addresses[@]}"; do
    if state --resolve "$domain:443:$addr" "$state_url" 2>/dev/null; then
      echo "HTTPS 本机校验通过 ($addr)"
      return 0
    fi
  done
  return 1
}
if local_state; then
  state "$state_url" || fail "本机 HTTPS 已正常，公网访问未验证。请检查 DNS 和 443 端口。"
  echo "网站已响应 $state_url"
  exit 0
fi
getent ahostsv4 "$domain" >/dev/null || fail "$domain 没有可用 IPv4 DNS 解析"
dir=/etc/nginx/conf.d
site="$dir/mybody-$domain.conf"
marker="# Managed by MyBody nginx-https.sh for $domain"
dump=$(nginx -T 2>/dev/null) || fail "当前 Nginx 配置有错误"
[[ -d $dir ]] || fail "没有标准 conf.d 目录"
awk -v inc="$dir/*.conf;" '$1=="include" && $2==inc{ok=1} END{exit !ok}' <<<"$dump" || fail "Nginx 未加载 conf.d/*.conf，请先核对配置目录"
if [[ -e $site || -L $site ]]; then
  [[ ! -L $site && -f $site && $(head -n1 "$site") == "$marker" ]] || fail "同名配置已存在，未覆盖 $site"
fi
# Ignore only our own managed file when detecting an existing exact host.
other=$(awk -v own="$site" '
  /^# configuration file /{file=$4;sub(/:$/,"",file)}
  file != own {print}
' <<<"$dump")
if awk '$1=="server_name"{for(i=2;i<=NF;i++){gsub(/;/,"",$i);print tolower($i)}}' <<<"$other" | grep -Fxiq "$domain"; then
  fail "其他站点已绑定此域名，请先核对原配置"
fi
unset dump other
webroot="/var/www/mybody-acme-$domain"
challenge="$webroot/.well-known/acme-challenge"
install -d -m 755 "$challenge"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
# Validate before reload. On failure restore the previous configuration.
apply(){
  local file=$1
  local pending previous="$work/previous"
  local had=0
  pending=$(mktemp "$dir/.mybody.XXXXXXXX")
  if [[ -f $site ]]; then
    cp -p "$site" "$previous"
    had=1
  fi
  cp "$file" "$pending"
  chmod 644 "$pending"
  mv -T "$pending" "$site"
  if ! nginx -t >"$work/nginx-test" 2>&1 || grep -qi 'conflicting server name' "$work/nginx-test" || ! systemctl reload nginx; then
    if [[ $had == 1 ]]; then cp -p "$previous" "$site"; else rm -f -- "$site"; fi
    nginx -t && systemctl reload nginx || true
    cat "$work/nginx-test" >&2
    fail "新配置验证失败，已恢复原有配置"
  fi
  cat "$work/nginx-test"
}
write_http(){
  local mode=$1
  printf '%s\nserver {\n    listen 80;\n' "$marker"
  if [[ -s /proc/net/if_inet6 ]]; then printf '    listen [::]:80;\n'; fi
  printf '    server_name %s;\n    location ^~ /.well-known/acme-challenge/ {\n        root %s;\n        default_type text/plain;\n        try_files $uri =404;\n    }\n' "$domain" "$webroot"
  if [[ $mode == https ]]; then
    printf '    location / { return 301 https://%s$request_uri; }\n' "$domain"
  else
    printf '    location / { return 404; }\n'
  fi
  echo '}'
}
name="mybody-$domain"
lineage="/etc/letsencrypt/live/$name"
echo "[1/4] 检查免费证书客户端"
if ! command -v certbot >/dev/null; then
  command -v apt-get >/dev/null || fail "缺少 Certbot，请安装后重试"
  apt-get update
  apt-get install -y --no-install-recommends certbot
fi
echo "[2/4] 配置独立 ACME 验证站点"
write_http http >"$work/http.conf"
apply "$work/http.conf"
probe=$(openssl rand -hex 16)
printf '%s' "$probe" > "$challenge/$probe"
probe_ok=0
# nginx reload returns before all old workers have drained. Retry first, then
# issue only if the exact challenge file is returned by at least one address.
for attempt in {1..8}; do
  for addr in "${addresses[@]}"; do
    if curl -fsS --noproxy '*' --resolve "$domain:80:$addr" --connect-timeout 2 --max-time 4 "http://$domain/.well-known/acme-challenge/$probe" 2>/dev/null | grep -Fxq "$probe"; then
      echo "HTTP 验证路径正常 ($addr)"
      probe_ok=1
      break 2
    fi
  done
  sleep 1
done
if [[ $probe_ok != 1 ]]; then
  echo "诊断：Nginx 监听地址"
  ss -ltn '( sport = :80 or sport = :443 )' || true
  for addr in "${addresses[@]}"; do
    printf '%s: ' "$addr"
    curl -sS --noproxy '*' --resolve "$domain:80:$addr" --connect-timeout 2 --max-time 4 -o /dev/null -w 'HTTP %{http_code}\n' "http://$domain/.well-known/acme-challenge/$probe" || true
  done
  echo "诊断：验证目录权限"
  if command -v namei >/dev/null; then namei -l "$challenge/$probe" || true; else ls -ld "$webroot" "$challenge" "$challenge/$probe"; fi
  echo "诊断：配置是否实际被 Nginx 读取"
  nginx -T 2>/dev/null | grep -F "# configuration file $site:" || true
  rm -f -- "$challenge/$probe"
  fail "本机 HTTP 验证路径仍未生效，未申请证书。请检查上述诊断结果。"
fi
rm -f -- "$challenge/$probe"
echo "[3/4] 申请证书。如果提示邮箱或服务条款，请在终端确认。"
nginx_bin=$(command -v nginx)
systemctl_bin=$(command -v systemctl)
# Use the Certbot lineage's own renewal hook. No global hook or other site is changed.
certbot certonly --webroot -w "$webroot" -d "$domain" --cert-name "$name" --keep-until-expiring \
  --deploy-hook "$nginx_bin -t && $systemctl_bin reload nginx" || fail "证书申请失败。请检查域名解析、腾讯云安全组入站 TCP 80/443，及错误详情。验证站点已保留，可重新运行。"
[[ -s $lineage/fullchain.pem && -s $lineage/privkey.pem ]] || fail "Certbot 未生成预期证书文件"
openssl x509 -in "$lineage/fullchain.pem" -noout -checkend 86400 >/dev/null || fail "证书已过期"
openssl x509 -in "$lineage/fullchain.pem" -noout -checkhost "$domain" |grep -q 'does match certificate' || fail "证书域名不匹配"
echo "[4/4] 启用 HTTPS 反向代理"
{
  write_http https
  printf '\nserver {\n    listen 443 ssl;\n'
  if [[ -s /proc/net/if_inet6 ]]; then printf '    listen [::]:443 ssl;\n'; fi
  printf '    server_name %s;\n    ssl_certificate %s/fullchain.pem;\n    ssl_certificate_key %s/privkey.pem;\n' "$domain" "$lineage" "$lineage"
  cat deploy/nginx-location.conf
  echo '}'
} > "$work/tls.conf"
apply "$work/tls.conf"
tls_ok=0
for attempt in {1..8}; do
  if local_state; then tls_ok=1; break; fi
  sleep 1
done
if [[ $tls_ok != 1 ]]; then
  apply "$work/http.conf"
  fail "HTTPS 本机校验失败，已恢复到 ACME 验证站点"
fi
if systemctl list-unit-files certbot.timer --no-legend |grep -q '^certbot.timer'; then
  systemctl enable --now certbot.timer || echo "提示：请核对 Certbot 自动续期任务。" >&2
fi
state "$state_url" || fail "本机 HTTPS 已正常，公网访问未验证。请检查 DNS 和 443 端口。"
echo "部署成功： https://$domain"
echo "首次建号时私下运行 grep '^HUB_SETUP_CODE=' /etc/mybody/server.env 获取初始化码。切勿分享。"
