#!/usr/bin/env bash
# Ubuntu, default Nginx layout. Do not edit other sites or issue certificates.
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
  command -v nginx >/dev/null && systemctl is-active --quiet nginx || fail "No active system Nginx. Configure the current proxy for 127.0.0.1:3210."
  dir=/etc/nginx/conf.d
  site="$dir/mybody-$domain.conf"
  [[ -d $dir && ! -e $site && ! -L $site ]] || fail "Nginx configuration directory missing or file already exists."
  dump=$(nginx -T 2>/dev/null) || fail "Existing nginx -t failed"
  grep -Eq '^[[:space:]]*include[[:space:]]+/etc/nginx/conf\.d/\*\.conf;' <<<"$dump" || fail "Custom Nginx layout detected."
  names=$(awk '$1=="server_name"{for(i=2;i<=NF;i++){gsub(/;/,"",$i);print $i}}' <<<"$dump")
  if grep -Fxiq "$domain" <<<"$names"; then fail "Domain is already configured. Existing site left untouched."; fi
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
  [[ -n $cert ]] || fail "No active Nginx certificate covering $domain. A wildcard DNS entry alone does not supply TLS."
  tmp=$(mktemp "$dir/.mybody.XXXXXXXX")
  installed=0
  rollback(){
    if [[ $installed == 1 && $tmp -ef $site ]]; then
      rm -f -- "$site"
      nginx -t && systemctl reload nginx || echo "Please check nginx -t" >&2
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
  result=$(nginx -t 2>&1) || fail "New Nginx config failed validation. Rolling back."
  if grep -qi 'conflicting server name' <<<"$result"; then fail "Conflicting site. Rolling back."; fi
  systemctl reload nginx
  for i in {1..8}; do
    if check --resolve "$domain:443:127.0.0.1" 2>/dev/null; then installed=0; break; fi
    sleep 1
  done
  [[ $installed == 0 ]] || fail "Local TLS check failed. Rolling back."
fi
check || fail "Local HTTPS is ready. Check domain DNS, proxy and public HTTPS access."
echo "HTTPS responded on this server. Verify https://$domain from your phone."
echo "For first sign-in only, read HUB_SETUP_CODE from /etc/mybody/server.env privately."
