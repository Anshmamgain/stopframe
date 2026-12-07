#!/usr/bin/env bash
# stopframe setup: installs the skill for Claude Code and what it needs. Safe to re-run.
# Usage:  ./setup.sh                 install the skill, Playwright + Chromium, the keys file
#         ./setup.sh --audio-env     also create the Python env for music stems (demucs, librosa; about 2 GB)
#         ./setup.sh --check         only check, change nothing
set -euo pipefail
REPO="$(cd "$(dirname "$0")" && pwd)"
CHECK=0; AUDIO=0
for a in "$@"; do
  case "$a" in
    --check) CHECK=1 ;;
    --audio-env) AUDIO=1 ;;
    *) echo "unknown option: $a"; exit 2 ;;
  esac
done
SKILL_DST="$HOME/.claude/skills/stopframe"
ENV_FILE="${STOPFRAME_ENV:-$HOME/.config/stopframe/.env}"
AUDIO_ENV="${STOPFRAME_AUDIO_ENV:-$HOME/.local/share/stopframe/audio-env}"
ok(){ printf "  \033[32mok\033[0m   %s\n" "$1"; }
warn(){ printf "  \033[33mWARN\033[0m %s\n" "$1"; }
step(){ printf "\n\033[1m%s\033[0m\n" "$1"; }

step "1. Tools"
for t in python3 ffmpeg ffprobe node git; do
  if command -v "$t" >/dev/null; then ok "$t"; else
    if [[ $CHECK == 0 ]] && command -v brew >/dev/null; then
      case $t in ffprobe) ;; python3) brew install python ;; *) brew install "$t" ;; esac
    else warn "$t missing (install it: on a Mac, brew install ${t/ffprobe/ffmpeg})"; fi
  fi
done

step "2. Python for render, QA and sheets: playwright + Pillow + numpy"
if [[ $CHECK == 0 ]]; then
  python3 -m pip install --user --quiet --upgrade playwright pillow numpy python-dotenv requests certifi 2>/dev/null \
    || python3 -m pip install --quiet --break-system-packages playwright pillow numpy python-dotenv requests certifi
  python3 -m playwright install chromium >/dev/null
fi
python3 -c "import playwright, PIL, numpy" 2>/dev/null && ok "playwright + PIL + numpy" || warn "playwright/PIL/numpy not importable"

step "3. Audio env for music stems (optional)"
if [[ $AUDIO == 1 && $CHECK == 0 && ! -x "$AUDIO_ENV/bin/python" ]]; then
  mkdir -p "$(dirname "$AUDIO_ENV")" && python3 -m venv "$AUDIO_ENV"
  "$AUDIO_ENV/bin/pip" install --quiet --upgrade pip
  "$AUDIO_ENV/bin/pip" install --quiet librosa soundfile scipy numpy demucs torch requests python-dotenv certifi
fi
if [[ -x "$AUDIO_ENV/bin/python" ]] && "$AUDIO_ENV/bin/python" -c "import librosa, soundfile, scipy" 2>/dev/null; then
  ok "audio env: export STOPFRAME_PY=$AUDIO_ENV/bin/python"
else
  warn "no audio env (run ./setup.sh --audio-env when you need music stems)"
fi

step "4. Install the skill -> $SKILL_DST"
if [[ $CHECK == 0 ]]; then
  mkdir -p "$HOME/.claude/skills"
  rm -rf "$SKILL_DST.new"; cp -R "$REPO/skill" "$SKILL_DST.new"
  rm -rf "$SKILL_DST"; mv "$SKILL_DST.new" "$SKILL_DST"
fi
[[ -f "$SKILL_DST/SKILL.md" ]] && ok "skill installed" || warn "skill not installed"

step "5. Keys file $ENV_FILE"
if [[ ! -f "$ENV_FILE" && $CHECK == 0 ]]; then
  mkdir -p "$(dirname "$ENV_FILE")" && cp "$REPO/.env.example" "$ENV_FILE" && chmod 600 "$ENV_FILE"
  ok "created from .env.example: fill in your keys"
fi
for k in GEMINI_API_KEY OPENAI_API_KEY; do
  if [[ -n "${!k:-}" ]] || { [[ -f "$ENV_FILE" ]] && grep -qE "^$k=.+" "$ENV_FILE"; }; then ok "$k"; else warn "$k empty (needed: narration / word timing)"; fi
done
for k in ELEVENLABS_API_KEY TLDV_API_KEY; do
  if [[ -n "${!k:-}" ]] || { [[ -f "$ENV_FILE" ]] && grep -qE "^$k=.+" "$ENV_FILE"; }; then ok "$k"; else warn "$k empty (optional: music and SFX / call clips)"; fi
done

step "6. Smoke test: a new demo project scaffolds"
if [[ $CHECK == 0 ]]; then
  T="$(mktemp -d)/smoke-film"
  python3 "$SKILL_DST/scripts/new_project.py" "$T" --name "Smoke test" --fps 60 >/dev/null \
    && [[ -f "$T/web/index.html" ]] && ok "demo project: $T" || warn "scaffold failed: run new_project.py by hand to see why"
fi
printf "\nDone. Open Claude Code and say: \"use the stopframe skill, here is my brief: ...\".\n"
