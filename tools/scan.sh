#!/bin/bash
# Pre-push gate. Fails (exit 1) on any secret, private file, machine path, private-account id or oversized file.
# Usage: tools/scan.sh            (scans the working tree; runs gitleaks too if it is installed)
R="$(cd "$(dirname "$0")/.." && pwd)"; cd "$R" || exit 2
fail=0
say() { echo "FAIL: $*"; fail=1; }

SECRET='sk-(ant-|proj-)?[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{30,}|xai-[A-Za-z0-9]{30,}|gh[opsu]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ya29\.[A-Za-z0-9_-]{30,}|"refresh_token" *: *"|Bearer [A-Za-z0-9._~+/-]{30,}|xox[abp]-[A-Za-z0-9-]{20,}|"private_key"|client_secret" *: *"|sk_live_[A-Za-z0-9]{20,}|xi-api-key["'"'"']? *[:=] *["'"'"'][A-Za-z0-9]{20,}'
hits=$(grep -rIlE "$SECRET" --exclude-dir=.git --exclude=scan.sh . 2>/dev/null)
[ -n "$hits" ] && say "secret pattern in: $hits"

# env files may exist only as the empty example
envs=$(find . -path ./.git -prune -o -type f \( -name '.env' -o -name '.env.*' -o -name '*.pem' -o -name '*.key' \
  -o -name '*token*.json' -o -name '*credentials*' -o -name '*.zip' \) ! -name '.env.example' -print)
[ -n "$envs" ] && say "secret-type file: $envs"
if [ -f .env.example ] && grep -qE '^[A-Z0-9_]+=.+' .env.example; then say ".env.example has a value set"; fi

# machine paths and private infra
MACH='/Users/[a-z]|Desktop/|amazonaws\.com/[0-9]{12}|arn:aws:[a-z0-9-]+:[a-z0-9-]*:[0-9]{12}|\b[0-9]{12}\b\.dkr'
hits=$(grep -rIlE "$MACH" --exclude-dir=.git --exclude=scan.sh . 2>/dev/null)
[ -n "$hits" ] && say "machine path or AWS account id in: $hits"

# private names that must never appear inside the skill (the examples/ folder names its own clients on purpose).
# The list lives in .private-names (one name or regex per line, git-ignored, never committed).
if [ -f .private-names ]; then
  hits=$(grep -rIliE -f <(grep -vE '^\s*(#|$)' .private-names) --exclude-dir=.git skill claude .env.example setup.sh 2>/dev/null)
  [ -n "$hits" ] && say "private name inside the skill: $hits"
else
  echo "note: no .private-names file, so the private-name check was skipped"
fi

# copy rules
hits=$(grep -rIlE '—|\bleverage\b|\bshipped\b' --exclude-dir=.git --exclude=scan.sh --include='*.md' . 2>/dev/null)
[ -n "$hits" ] && say "em dash, 'leverage' or 'shipped' in: $hits"

big=$(find . -path ./.git -prune -o -type f -size +40M -print)
[ -n "$big" ] && say "file over 40MB: $big"

if command -v gitleaks >/dev/null; then
  gitleaks detect --no-git --source . --redact --no-banner --exit-code 1 >/dev/null 2>&1 || say "gitleaks found a leak (run: gitleaks detect --no-git --source . --redact -v)"
fi

[ $fail = 0 ] && echo "scan clean: $(find . -path ./.git -prune -o -type f -print | wc -l | tr -d ' ') files"
exit $fail
