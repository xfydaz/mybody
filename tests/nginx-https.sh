#!/usr/bin/env bash
# Mock only the external services, directory paths and root check.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT
mkdir -p "$t/deploy" "$t/bin" "$t/conf" "$t/www" "$t/le/live/mybody-home.example.com"
cp deploy/nginx-location.conf "$t/deploy/"
sed -e 's/$EUID == 0/1 == 1/' -e "s@/etc/nginx/conf.d@$t/conf@g" -e "s@/var/www/mybody-acme-@$t/www/mybody-acme-@" -e "s@/etc/letsencrypt/live/@$t/le/live/@" -e 's/sleep 1/sleep 0.01/g' deploy/nginx-https.sh >"$t/deploy/nginx-https.sh"
cd "$t"
openssl req -x509 -newkey ed25519 -nodes -days 3 -subj '/CN=home.example.com' -addext 'subjectAltName=DNS:home.example.com' -keyout cert.key -out cert.pem >/dev/null 2>&1
cat >bin/nginx <<EOF
#!/bin/bash
if [[ \$1 == -T ]]; then
 echo 'include $t/conf/*.conf;'
 for f in $t/conf/*.conf; do
   [[ -f \$f ]] || continue
   echo "# configuration file \$f:"
   cat "\$f"
 done
else
 echo 'nginx test OK'
fi
EOF
cat >bin/systemctl <<'EOF'
#!/bin/bash
if [[ $1 == list-unit-files ]]; then echo 'certbot.timer enabled'; fi
exit 0
EOF
cat >bin/ip <<'EOF'
#!/bin/bash
echo '2: eth0 inet 192.0.2.1/24 scope global eth0'
EOF
cat >bin/ss <<'EOF'
#!/bin/bash
echo 'LISTEN 0 511 192.0.2.1:80'
EOF
cat >bin/getent <<'EOF'
#!/bin/bash
echo 192.0.2.1
EOF
cat >bin/certbot <<'EOF'
#!/bin/bash
test ! -e fail-cert || exit 1
cp cert.pem le/live/mybody-home.example.com/fullchain.pem
cp cert.key le/live/mybody-home.example.com/privkey.pem
EOF
cat >bin/curl <<'EOF'
#!/bin/bash
for arg in "$@"; do
 if [[ $arg == http://127.0.0.1:3210/api/state ]]; then echo '{"setup":true}'; exit 0; fi
 if [[ $arg == http://home.example.com/.well-known/acme-challenge/* ]]; then
   [[ " $* " == *" home.example.com:80:192.0.2.1 "* ]] || exit 22
   if [[ -e delay-http ]]; then rm delay-http; exit 22; fi
   test ! -e bad-http || exit 22
   cat "www/mybody-acme-home.example.com/.well-known/acme-challenge/${arg##*/}"
   echo
   exit 0
 fi
done
if [[ ! -e bad-tls && -f conf/mybody-home.example.com.conf ]] && grep -Fq 'listen 443 ssl;' conf/mybody-home.example.com.conf; then
 echo '{"setup":true}'
else
 exit 1
fi
EOF
chmod +x bin/*
export PATH="$t/bin:$PATH"
run(){ bash deploy/nginx-https.sh home.example.com; }
expect_fail(){ if run; then echo 'Unexpected success'; exit 1; fi; }
echo 'server_name home.example.com;' >conf/other.conf
expect_fail
test ! -e conf/mybody-home.example.com.conf
echo 'server_name other.example.com;' >conf/other.conf
sha=$(sha256sum conf/other.conf)
touch bad-http
expect_fail
rm bad-http
touch fail-cert
expect_fail
grep -F 'return 404' conf/mybody-home.example.com.conf
rm fail-cert
touch bad-tls
expect_fail
! grep -F 'listen 443 ssl;' conf/mybody-home.example.com.conf
rm bad-tls
touch delay-http
run
grep -F 'proxy_pass http://127.0.0.1:3210;' conf/mybody-home.example.com.conf
run
[[ $(sha256sum conf/other.conf) == "$sha" ]]
echo PASS
