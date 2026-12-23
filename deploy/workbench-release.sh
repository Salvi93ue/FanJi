#!/usr/bin/env bash
# Deploy the prebuilt Workbench bundle to the existing Fanji systemd installation.
set -Eeuo pipefail
umask 077
app=/opt/fanji
db=/var/lib/fanji/fanji.db
cfg=/etc/fanji.env
backups=/var/backups/fanji
node=/usr/bin/node
self=$(realpath -- "$0")
code=(server.mjs db.mjs mailer.mjs ai.mjs)

die() { printf '%s\n' "$*" >&2; exit 1; }
[[ $(id -u) == 0 ]] || die 'Run this script as root (or with sudo bash).'
install -d -m 0700 "$backups"
exec 9>"$backups/.release.lock"
flock -n 9 || die 'Another Fanji release operation is running.'

check_http() {
  local path=$1 i
  for ((i=0; i<15; i++)); do
    if curl -fsS --max-time 2 "http://127.0.0.1:5178$path" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  return 1
}

restore_code() {
  local backup=$1 file failed
  [[ -f "$backup/OLD_RELEASE" && -f "$backup/dist/index.html" ]] || die 'Invalid rollback backup.'
  for file in "${code[@]}"; do [[ -f "$backup/server/$file" ]] || die "Missing backup: $file"; done
  failed=$(mktemp -d "$app/.dist-before-rollback.XXXXXX")
  systemctl stop fanji
  if [[ -d "$app/dist" ]]; then mv -- "$app/dist" "$failed/dist"; fi
  cp -a -- "$backup/dist" "$app/dist"
  for file in "${code[@]}"; do cp -a -- "$backup/server/$file" "$app/server/$file"; done
  systemctl start fanji
  check_http /api/ping && check_http / || die 'Rollback files restored, but the service did not pass its health check.'
  printf 'ROLLBACK_OK %s\n' "$backup"
}

case ${1:-} in
  deploy)
    release=$(dirname "$(dirname "$self")")
    [[ -f "$release/dist/index.html" && -d "$release/dist/assets" ]] || die 'Extract the entire bundle before deploying.'
    [[ -f "$db" && -f "$app/dist/index.html" ]] || die 'The expected existing Fanji installation is missing.'
    systemctl is-active --quiet fanji && check_http /api/ping || die 'Existing service is not healthy; no release files changed.'
    pid=$(systemctl show -p MainPID --value fanji.service)
    grep -zFxq 'FANJI_DATA=/var/lib/fanji' "/proc/$pid/environ" || die 'Unexpected live data directory; no release files changed.'
    for file in "${code[@]}"; do
      [[ -f "$app/server/$file" && -f "$release/server/$file" ]] || die "Missing required file: $file"
      "$node" --check "$release/server/$file"
    done
    backup=$(mktemp -d "$backups/release-$(date +%Y%m%d-%H%M%S)-XXXXXX")
    install -d -m 0700 "$backup/server"
    install -m 0700 "$self" "$backup/workbench-release.sh"
    "$node" --input-type=module - "$db" "$backup/fanji.db" <<'NODE'
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2], { readOnly: true });
if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw new Error('SQLite quick_check failed; stopped before deploy');
db.prepare('VACUUM INTO ?').run(process.argv[3]);
db.close();
NODE
    chmod 0600 "$backup/fanji.db"
    cp -a -- "$app/dist" "$backup/dist"
    for file in "${code[@]}"; do cp -a -- "$app/server/$file" "$backup/server/$file"; done
    touch "$backup/OLD_RELEASE"
    stage=$(mktemp -d "$app/.fanji-release.XXXXXX")
    cp -R -- "$release/dist" "$stage/dist"
    chmod -R u=rwX,go=rX "$stage/dist"
    # Preserve the previous hashed assets for clients still holding the old HTML.
    if [[ -d "$app/dist/assets" ]]; then cp -Rn -- "$app/dist/assets/." "$stage/dist/assets/"; fi
    chmod -R u=rwX,go=rX "$stage/dist"
    printf 'Backup: %s\n' "$backup"
    trap 'rc=$?; trap - ERR; printf "%s\n" "Deploy failed; restoring previous code without replacing SQLite." >&2; restore_code "$backup"; exit "$rc"' ERR
    systemctl stop fanji
    mv -- "$app/dist" "$stage/previous"
    mv -- "$stage/dist" "$app/dist"
    for file in "${code[@]}"; do install -m 0644 "$release/server/$file" "$app/server/$file"; done
    systemctl start fanji
    check_http /api/ping
    check_http /
    [[ $(curl -sS --max-time 5 -o /dev/null -w '%{http_code}' http://127.0.0.1:5178/api/admin/feedback) == 401 ]]
    trap - ERR
    rm -rf -- "$stage"
    printf 'DEPLOY_OK %s\n' "$backup"
    ;;
  rollback)
    [[ $# == 2 && $2 == "$backups"/release-* ]] || die 'Pass the exact backup path printed by DEPLOY_OK.'
    restore_code "$2"
    ;;
  authorize)
    [[ $# == 2 ]] || die 'Usage: authorize <verified-email>'
    email=${2,,}
    [[ $email =~ ^[a-z0-9._+%-]+@[a-z0-9.-]+\.[a-z]{2,63}$ ]] || die 'Invalid email format.'
    user_id=$("$node" --input-type=module - "$db" "$email" <<'NODE'
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2], { readOnly: true });
const rows = db.prepare('SELECT id FROM users WHERE email = ? AND email_verified_at IS NOT NULL').all(process.argv[3]);
db.close();
if (rows.length !== 1) { console.error('No unique verified account found. Bind and verify the email in site settings first.'); process.exit(1); }
console.log(rows[0].id);
NODE
)
    [[ $user_id =~ ^u_[a-z0-9]+$ ]] || die 'Invalid verified account ID.'
    config_backup=$(mktemp -d "$backups/admin-config-XXXXXX")
    tmp=$(mktemp /etc/.fanji.env.XXXXXX)
    trap 'rm -f -- "$tmp"' EXIT
    if [[ -f "$cfg" ]]; then
      install -m 0600 "$cfg" "$config_backup/fanji.env"
      awk '!/^[[:space:]]*(FANJI_ADMIN_USER_ID|FANJI_ADMIN_EMAIL)[[:space:]]*=/' "$cfg" >"$tmp"
    fi
    printf '%s\n' "FANJI_ADMIN_USER_ID=$user_id" "FANJI_ADMIN_EMAIL=$email" >>"$tmp"
    chmod 0600 "$tmp"
    mv -f -- "$tmp" "$cfg"
    if ! systemctl restart fanji || ! check_http /api/ping; then
      if [[ -f "$config_backup/fanji.env" ]]; then install -m 0600 "$config_backup/fanji.env" "$cfg"; else rm -f -- "$cfg"; fi
      systemctl restart fanji || true
      die 'Service health check failed; previous configuration restored.'
    fi
    printf 'ADMIN_CONFIG_OK %s\n' "$user_id"
    ;;
  *) die 'Usage: workbench-release.sh deploy | rollback <backup-dir> | authorize <verified-email>' ;;
esac
