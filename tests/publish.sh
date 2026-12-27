#!/usr/bin/env bash
# Exercise both proxy layouts with fake services and a short-lived test certificate.
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/deploy" "$work/conf" "$work/bin"
cp deploy/nginx-location.conf "$work/deploy"
sed -e 's/$EUID == 0/1 == 1/g' -e "s@dir=/etc/nginx/conf.d@dir=$work/conf@" \
    -e "s@panel=/www/server/panel/vhost/nginx@panel=$work/conf@" \
    -e "s@btbin=/www/server/nginx/sbin/nginx@btbin=$work/bin/panelnginx@" \
    -e 's/sleep 1/sleep 0.01/g' deploy/publish.sh > "$work/deploy/publish.sh"
cd "$work"
echo 'echo upstream' >deploy/ubuntu.sh
openssl req -x509 -newkey ed25519 -nodes -days 3 -subj '/CN=*.example.com' -addext 'subjectAltName=DNS:*.example.com' -keyout cert.key -out cert.crt >/dev/null 2>&1
cat >bin/nginx <<'NGINX'
#!/bin/bash
if [[ "$1" == -s ]]; then echo "$0" >>reload;exit; fi
echo "include $PWD/conf/*.conf;"
echo "ssl_certificate $PWD/cert.crt;"
echo "ssl_certificate_key $PWD/cert.key;"
cat names
NGINX
touch names
echo '#!/bin/bash
if [[ "$1" == reload ]]; then echo "$0" >>reload; fi
exit 0' >bin/systemctl
echo '#!/bin/bash
[[ -f conf/mybody-home.example.com.conf && ! -e bad ]] || exit 1
echo "{\"setup\":true}"' >bin/curl
chmod +x bin/*
export PATH="$PWD/bin:$PATH"
checkfail(){ if bash deploy/publish.sh "$1"; then echo "Unexpected success"; exit 1; fi; }
checkfail 'bad;test'
for mode in systemctl panelnginx; do
 if [[ "$mode" == panelnginx ]]; then cp bin/nginx bin/panelnginx; fi
 :>reload
 checkfail home.other.org
 echo 'server_name home.example.com;' > names
 checkfail home.example.com
 :>names
 test ! -e conf/mybody-home.example.com.conf
 touch bad
 checkfail home.example.com
 test ! -e conf/mybody-home.example.com.conf
 rm bad
 bash deploy/publish.sh home.example.com
 grep -F 'proxy_set_header Host $host;' conf/mybody-home.example.com.conf
 bash deploy/publish.sh home.example.com
 test "$(grep -c "$mode" reload)" = 3
 rm conf/mybody-home.example.com.conf
 echo "$mode PASS"
done
