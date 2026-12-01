#!/bin/sh
# Exercises deploy/helix-update.sh with docker and git replaced by stub scripts on PATH, so it never touches a real
# daemon or repo. Run it directly: sh deploy/tests/helix-update.test.sh
set -eu

script_dir="$(cd "$(dirname "$0")" && pwd)"
repo_root="$(cd "$script_dir/../.." && pwd)"
update_sh="$repo_root/deploy/helix-update.sh"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

stub_bin="$work/stub-bin"
mkdir -p "$stub_bin"

cat >"$stub_bin/docker" <<'EOF'
#!/bin/sh
echo "docker $*" >>"$CALL_LOG"
case "$*" in
  *"image inspect"*)
    printf '%s\n' "$FAKE_REV"
    ;;
  *" up "*)
    echo "Container helix-api Started"
    echo "Container helix-web Created"
    ;;
esac
exit 0
EOF

cat >"$stub_bin/git" <<'EOF'
#!/bin/sh
echo "git $*" >>"$CALL_LOG"
case "$*" in
  "rev-parse HEAD")
    printf '%s\n' "$FAKE_HEAD"
    ;;
  "rev-parse --short HEAD")
    printf '%s\n' "$FAKE_HEAD" | cut -c1-7
    ;;
esac
exit 0
EOF

chmod +x "$stub_bin/docker" "$stub_bin/git"

PATH="$stub_bin:$PATH"
export PATH

sandbox="$work/sandbox"

new_sandbox() {
  rm -rf "$sandbox"
  mkdir -p "$sandbox/deploy"
  cp "$update_sh" "$sandbox/deploy/helix-update.sh"
  chmod +x "$sandbox/deploy/helix-update.sh"
  : >"$sandbox/docker-compose.prod.yml"
}

fail() {
  echo "FAIL: $1" >&2
  exit 1
}

# 1. Exits when .env is missing, without calling docker or git.
new_sandbox
CALL_LOG="$work/calls-no-env"
: >"$CALL_LOG"
export CALL_LOG FAKE_REV="" FAKE_HEAD=""
HELIX_UPDATE_LOCK_FILE="$work/no-env.lock"
export HELIX_UPDATE_LOCK_FILE
set +e
sh "$sandbox/deploy/helix-update.sh" >/dev/null 2>&1
status=$?
set -e
[ "$status" -eq 1 ] || fail "expected exit 1 when .env is missing, got $status"
[ ! -s "$CALL_LOG" ] || fail "docker/git were called even though .env is missing"
echo "ok: exits when .env is missing"

# 2. No checkout when the image's revision label matches HEAD.
new_sandbox
: >"$sandbox/.env"
CALL_LOG="$work/calls-same-rev"
: >"$CALL_LOG"
export CALL_LOG
FAKE_HEAD="abc1234def0000000000000000000000000000"
FAKE_REV="$FAKE_HEAD"
export FAKE_HEAD FAKE_REV
HELIX_UPDATE_LOCK_FILE="$work/same-rev.lock"
export HELIX_UPDATE_LOCK_FILE
sh "$sandbox/deploy/helix-update.sh" >/dev/null
grep -q "^git checkout" "$CALL_LOG" && fail "checked out even though rev equals HEAD"
grep -q "^git fetch" "$CALL_LOG" && fail "fetched even though rev equals HEAD"
grep -q "^docker compose -f docker-compose.prod.yml pull" "$CALL_LOG" || fail "did not pull"
grep -q "^docker image inspect" "$CALL_LOG" || fail "did not inspect the image"
grep -q "^docker compose -f docker-compose.prod.yml up" "$CALL_LOG" || fail "did not run compose up"
grep -q "^docker image prune" "$CALL_LOG" || fail "did not prune images"
echo "ok: no checkout when the rev matches HEAD"

# 3. Full call sequence, with a checkout, when the rev differs from HEAD.
new_sandbox
: >"$sandbox/.env"
CALL_LOG="$work/calls-new-rev"
: >"$CALL_LOG"
export CALL_LOG
FAKE_HEAD="0000000000000000000000000000000000000"
FAKE_REV="1111111111111111111111111111111111111"
export FAKE_HEAD FAKE_REV
HELIX_UPDATE_LOCK_FILE="$work/new-rev.lock"
export HELIX_UPDATE_LOCK_FILE
sh "$sandbox/deploy/helix-update.sh" >/dev/null

sequence="$(grep -n -E "^(docker compose -f docker-compose.prod.yml pull|docker image inspect|git fetch|git checkout|docker compose -f docker-compose.prod.yml up|docker image prune)" "$CALL_LOG" | cut -d: -f1)"
expected_order="pull inspect fetch checkout up prune"
got_order=""
while IFS= read -r line_no; do
  line="$(sed -n "${line_no}p" "$CALL_LOG")"
  case "$line" in
    *"compose -f docker-compose.prod.yml pull"*) got_order="$got_order pull" ;;
    *"image inspect"*) got_order="$got_order inspect" ;;
    *"git fetch"*) got_order="$got_order fetch" ;;
    *"git checkout"*) got_order="$got_order checkout" ;;
    *"compose -f docker-compose.prod.yml up"*) got_order="$got_order up" ;;
    *"image prune"*) got_order="$got_order prune" ;;
  esac
done <<EOF
$sequence
EOF
got_order="${got_order# }"
[ "$got_order" = "$expected_order" ] || fail "call sequence was '$got_order', expected '$expected_order'"
echo "ok: pulls, inspects, fetches and checks out, then ups and prunes, in order"

echo "All helix-update.sh tests passed."
