#!/usr/bin/env bash
# Ubuntu, standard Nginx and BT Panel layouts. Do not edit other sites or issue certificates.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
domain=${1:-}
[[ $EUID == 0 && $domain =~ ^([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$ && ${#domain} -le 253 ]] || { echo "Usage: sudo bash deploy/publish.sh home.example.com"; exit 1; }
fail(){ echo "HTTPS not verified: $*" >&2; exit 2; }
check(){
  local url="https://$domain/api/state"
  curl -fsS --noproxy '*' --connect-timeout 4 --max-time 12 "$@" "$url" | grep -Eq '"setup":(true|false)'
}
# Never send credentials to a remote endpoint during verification.
bash deploy/ubuntu.sh "$domain"
if ! check --resolve "$domain:443:127.0.0.1" 2>/dev/null; then
  panel=/www/server/panel/vhost/nginx
  btbin=/www/server/nginx/sbin/nginx
  if [[ -d $panel && -x $btbin ]]; then
    echo "检测到宝塔 Nginx，检查站点和证书。"
    dir=$panel
    nginx_cmd(){ "$btbin" "$@"; }
    reload_proxy(){ nginx_cmd -s reload; }
  else
    command -v nginx >/dev/null && systemctl is-active --quiet nginx || fail "未找到运行中的 Nginx。请在现有 HTTPS 站点反向代理到 http://127.0.0.1:3210。"
    dir=/etc/nginx/conf.d
    nginx_cmd(){ nginx "$@"; }
    reload_proxy(){ systemctl reload nginx; }
  fi
  site="$dir/mybody-$domain.conf"
  [[ -d $dir && ! -e $site && ! -L $site ]] || fail "配置目录不存在或已有同名文件，未覆盖。"
  dump=$(nginx_cmd -T 2>/dev/null) || fail "当前 Nginx 配置未通过检查，未改动站点。"
  awk -v exact="$dir/*.conf;" '$1=="include" && $2==exact{found=1} END{exit !found}' <<<"$dump" || fail "未检测到标准站点目录引用，未改动已有配置。"
  names=$(awk '$1=="server_name"{for(i=2;i<=NF;i++){gsub(/;/,"",$i);print $i}}' <<<"$dump")
  if grep -Fxiq "$domain" <<<"$names"; then fail "域名已有配置，请在原站点中反向代理到 http://127.0.0.1:3210。"; fi
  cert= key=
  while read -r crt candidate; do
    [[ $crt =~ ^/[a-zA-Z0-9_./+-]+$ && $candidate =~ ^/[a-zA-Z0-9_./+-]+$ ]] || continue
    [[ -f $crt && -f $candidate ]] || continue
    openssl x509 -in "$crt" -noout -checkend 86400 >/dev/null 2>&1 || continue
    openssl x509 -in "$crt" -noout -checkhost "$domain" 2>/dev/null | grep -Fq 'does match certificate' || continue
    cert=$crt
    key=$candidate
    break
  done < <(awk '
    $1=="ssl_certificate"{c=$2;sub(/;$/,"",c)}
    $1=="ssl_certificate_key" && c!=""{k=$2;sub(/;$/,"",k);print c,k;c=""}
    $1=="}"{c=""}' <<<"$dump")
  unset dump
  [[ -n $cert ]] || fail "没有找到覆盖 $domain 的有效证书。请在宝塔为该域名添加 HTTPS 反向代理站点，目标 http://127.0.0.1:3210。"
  tmp=$(mktemp "$dir/.mybody.XXXXXXXX")
  installed=0
  rollback(){
    if [[ $installed == 1 && $tmp -ef $site ]]; then
      rm -f -- "$site"
      nginx_cmd -t && reload_proxy || echo "Please check nginx -t" >&2
    fi
    rm -f -- "$tmp"
  }
  trap rollback EXIT
  {
    printf 'server {\n    listen 80;\n    server_name %s;\n    return 301 https://%s$request_uri;\n}\n' "$domain" "$domain"
    printf 'server {\n    listen 443 ssl;\n    server_name %s;\n    ssl_certificate %s;\n    ssl_certificate_key %s;\n' "$domain" "$cert" "$key"
    cat deploy/nginx-location.conf
    echo '}'
  } > "$tmp"
  ln -T "$tmp" "$site"
  installed=1
  result=$(nginx_cmd -t 2>&1) || fail "New Nginx config failed validation. Rolling back."
  if grep -qi 'conflicting server name' <<<"$result"; then fail "Conflicting site. Rolling back."; fi
  reload_proxy
  for i in {1..8}; do
    if check --resolve "$domain:443:127.0.0.1" 2>/dev/null; then installed=0; break; fi
    sleep 1
  done
  [[ $installed == 0 ]] || fail "Local TLS check failed. Rolling back."
fi
check || fail "本机 HTTPS 已就绪，公网验证失败，请检查 DNS、代理及 443 端口。"
echo "服务器已验证 HTTPS 响应，请用手机打开 https://$domain"
echo "首次创建账号时请单独在私密终端查看 /etc/mybody/server.env 中的 HUB_SETUP_CODE。不要分享初始化码。"
