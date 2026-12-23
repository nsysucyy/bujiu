#!/usr/bin/env bash
# 部署到 NUC（需要 ssh nucroot）。只動 /opt/bujiu 和 bujiu 自己的 systemd 檔；換版前先備份帳本到 /root/bujiu-backup。
# 起不來就自動換回上一版（/opt/bujiu.old）。
set -euo pipefail
cd "$(dirname "$0")"
node --test test/calc.test.mjs >/dev/null || { echo "算法測試沒過，停止部署"; exit 1; }
python3 test/test_serve.py; python3 test/test_backup.py
tar cz --exclude=__pycache__ serve.py backup.py public deploy/bujiu.service deploy/bujiu-backup.service deploy/bujiu-backup.timer | ssh nucroot '
set -e
if ss -ltnp | grep ":8014 " && ! systemctl is-active -q bujiu; then echo "8014 已被別的程式使用，停止部署"; exit 1; fi
T=$(mktemp -d); tar xz -C "$T" --no-same-owner
mkdir -p /opt/bujiu; mkdir -p -m 700 /root/bujiu-backup
if [ -f /var/lib/private/bujiu/bujiu.sqlite ]; then echo "備份：$(python3 "$T/backup.py" /var/lib/private/bujiu/bujiu.sqlite /root/bujiu-backup)"; fi
rm -rf /opt/bujiu.old; cp -a /opt/bujiu /opt/bujiu.old
rm -rf /opt/bujiu/public; cp -r "$T/serve.py" "$T/backup.py" "$T/public" /opt/bujiu/; chmod -R a+rX /opt/bujiu
install -m 644 "$T"/deploy/bujiu* /etc/systemd/system/; rm -rf "$T"
systemctl daemon-reload; systemctl enable -q bujiu bujiu-backup.timer; systemctl restart bujiu bujiu-backup.timer
for i in 1 2 3 4 5 6 7 8; do sleep 1; if curl -fsS -m 3 http://192.168.8.200:8014/healthz >/dev/null 2>&1; then echo "bujiu 正常"; exit 0; fi; done
echo "新版起不來："; journalctl -u bujiu -n 15 --no-pager -o cat
if [ -f /opt/bujiu.old/serve.py ]; then rm -rf /opt/bujiu; cp -a /opt/bujiu.old /opt/bujiu; systemctl restart bujiu; echo "已換回上一版"; fi
exit 1'
