#!/usr/bin/env bash
# Run from a trusted source checkout. This deploys only the private upstream.
set -Eeuo pipefail
umask 022
cd "$(dirname "$0")/.."
domain=${1:-}
[[ $EUID == 0 && "$domain" =~ ^([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$ ]] || { echo "sudo bash deploy/ubuntu.sh home.example.com"; exit 1; }
for binary in curl openssl sha256sum tar xz ss runuser systemctl; do command -v "$binary" >/dev/null || { echo "Missing $binary"; exit 1; }; done
base=/opt/mybody
data=/var/lib/mybody
unit=/etc/systemd/system/mybody.service
envfile=/etc/mybody/server.env
if [[ ! -e $envfile ]]; then
  if [[ -e $unit || -e $base || -e $data ]] || id mybody &>/dev/null || ss -ltnH 'sport = :3210' | grep -q .; then
    echo "Existing service, port or data found. Check before installing."; exit 1
  fi
  install -d -m 700 /etc/mybody
  (umask 077; printf 'HUB_ORIGIN=https://%s\nHUB_SETUP_CODE=%s\n' "$domain" "$(openssl rand -hex 24)" > "$envfile")
fi
grep -Fxq "HUB_ORIGIN=https://$domain" "$envfile" || { echo "Different domain already configured"; exit 1; }
id mybody &>/dev/null || useradd --system --user-group --home-dir "$data" --shell /usr/sbin/nologin mybody
install -d -m 700 -o mybody -g mybody "$data"
install -d -m 755 "$base" "$base/releases"
if [[ ! -x $base/node/bin/node ]]; then
  case $(uname -m) in
    x86_64) arch=x64 ;;
    aarch64) arch=arm64 ;;
    *) echo "Unsupported architecture"; exit 1 ;;
  esac
  (
   tmp=$(mktemp -d)
   trap 'rm -rf "$tmp"' EXIT
   cd "$tmp"
   url=https://nodejs.org/dist/latest-v24.x
   curl -fsS --retry 2 "$url/SHASUMS256.txt" -o checks
   file=$(awk -v suffix="linux-$arch.tar.xz" 'index($2,suffix){print $2;exit}' checks)
   [[ $file =~ ^node-v24\.[0-9]+\.[0-9]+-linux-(arm64|x64)\.tar\.xz$ ]]
   curl -fsS --retry 2 "$url/$file" -o "$file"
   grep -F "  $file" checks | sha256sum -c -
   mkdir runtime
   tar --no-same-owner -xJf "$file" -C runtime --strip-components=1
   mv runtime "$base/node"
  )
fi
# Keep the system administration directories: Ubuntu installs runuser in /usr/sbin.
export PATH="$base/node/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
command -v runuser >/dev/null || { echo "runuser is missing from the deployment PATH"; exit 1; }
release=$(mktemp -d "$base/releases/build.XXXXXXXX")
cp -R src public scripts package.json package-lock.json tsconfig.json next.config.mjs postcss.config.mjs "$release/"
chown -R mybody:mybody "$release"
app(){ runuser -u mybody -- env -i PATH="$PATH" HOME="$data" HUB_ROOT="$data" NEXT_TELEMETRY_DISABLED=1 "$@"; }
cd "$release"
app npm ci --no-audit --no-fund
app npm run build
old=$(readlink -f "$base/current" || true)
if [[ -e $data/hub.sqlite ]]; then app node scripts/backup.mjs; fi
cat > "$unit" <<'UNIT'
[Unit]
Description=MyBody private workspace
After=network.target
[Service]
User=mybody
Group=mybody
WorkingDirectory=/opt/mybody/current
ExecStart=/opt/mybody/node/bin/node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3210
Environment=HUB_ROOT=/var/lib/mybody NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
EnvironmentFile=/etc/mybody/server.env
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/var/lib/mybody
UMask=0077
[Install]
WantedBy=multi-user.target
UNIT
ln -sfnT "$release" "$base/current"
systemctl daemon-reload
systemctl enable mybody
if systemctl restart mybody; then
 for i in {1..30}; do
  if curl -fs --max-time 3 -H "Host: $domain" -H "X-Forwarded-Proto: https" http://127.0.0.1:3210/api/state | grep -q '"setup":'; then
   echo "Upstream OK on 127.0.0.1:3210. Configure HTTPS for $domain. Initial setup code is in $envfile."
   exit 0
  fi
  sleep 1
 done
fi
if [[ -d $old && $old != "$base/current" ]]; then
 ln -sfnT "$old" "$base/current"
 systemctl restart mybody
fi
echo "Check journalctl -u mybody"; exit 1
