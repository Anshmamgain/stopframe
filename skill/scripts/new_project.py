#!/usr/bin/env python3
"""new_project.py · scaffold a film project with the proven web renderer, assets and audio templates.

Usage:
  python3 ~/.claude/skills/stopframe/scripts/new_project.py PROJ [options]

  PROJ               project root to create, e.g. ~/films/acme-explainer  (never a temp folder: it gets wiped)
  --name NAME        project name written to project.json (default: basename of PROJ)
  --fps N            default 30          --width W / --height H   default 1920 x 1080
  --voice-id ID      ElevenLabs narrator voice for tts.py (default: empty; tts.py then reads $ELEVENLABS_VOICE_ID)

  Keys are never written into the project: every script reads them from the environment, else from the file
  named by $STOPFRAME_ENV (default ~/.config/stopframe/.env). The audio python is $STOPFRAME_PY, else python3.
  --no-demo          do not write the demo timeline (web/data.js + web/timeline.json)
  --force            overwrite files that already exist (default: never overwrite)
  --update-core      only refresh the engine files of an existing project from the skill template
                     (index.html, engine.js, kit.js, common.js, ui.css, film_clips.js, shotkit.js, harness.html,
                     components/*.js, fonts). Never touches film.config.js, clips.config.js,
                     film_*.js scenes, data.js or anything outside web/.

Creates:
  PROJ/project.json            name, fps, width, height, voice_id, skill (absolute path of the skill)
  PROJ/web/                    index.html, film.config.js, engine.js, kit.js, common.js, ui.css, harness.html,
                               clips.config.js, film_clips.js, shotkit.js, film_example.js, components/ (+ README.md),
                               FILM-BRIEF.md, assets/{fonts,logos,img,clips}/ (logos/ starts empty: put the
                               official SVGs of any product the film names there)
                               data.js + timeline.json = a 16 s DEMO timeline (TL.demo = true) so the example
                               scene renders immediately; the audio build overwrites both.
  PROJ/audio/                  build.py + lyrics/display/emph templates (from template/audio/, if present)
  PROJ/sources/{clips,raw,recordings}/   tl;dv downloads, transcripts, cut clips
  PROJ/sfx/                    the SFX library (door dot hit keys riser shimmer tick whoosh)
  PROJ/out/                    final mp4s (encode.py)

Then:
  python3 ~/.claude/skills/stopframe/scripts/render/render.py --proj PROJ --times 1,4,7,9,12,15
"""
import argparse
import json
import math
import os
import shutil
import sys

SKILL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TPL = os.path.join(SKILL, 'template')
CORE = ['index.html', 'engine.js', 'kit.js', 'common.js', 'ui.css', 'film_clips.js', 'shotkit.js', 'harness.html']


def copy(src, dst, force, log):
    if os.path.exists(dst) and not force:
        return False
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copy2(src, dst)
    log.append(dst)
    return True


def copytree(src, dst, force, log, exts=None):
    if not os.path.isdir(src):
        return
    for root, _, files in os.walk(src):
        for f in files:
            if f.startswith('.') or (exts and not f.endswith(exts)):
                continue
            s = os.path.join(root, f)
            copy(s, os.path.join(dst, os.path.relpath(s, src)), force, log)


def demo_timeline():
    """A 16 s timeline in the exact shape the audio build writes (TL + AU), flagged TL.demo = true."""
    bpm = 112.0
    beat = 60.0 / bpm                      # 0.5357 s, the proven rap grid
    dur = 16.0
    drop0 = round(12 * beat, 3)            # beat 12
    drop1 = round(14 * beat, 3)            # 2 beats of drop
    v1e = round(27 * beat, 3)

    def line(lid, sec, spk, text, t0, t1, cap=None):
        ws = text.split()
        step = (t1 - t0) / len(ws)
        words = [{'w': w, 't': round(t0 + i * step, 3), 'e': round(t0 + (i + .85) * step, 3)} for i, w in enumerate(ws)]
        toks = cap or ws
        # display tokens take the time of the word they start on (numbers collapse several words into one token)
        capl, wi = [], 0
        for d in toks:
            capl.append({'d': d, 't': words[min(wi, len(words) - 1)]['t']})
            wi += 2 if d == '3,000' else 1
        return {'id': lid, 'section': sec, 'speaker': spk, 'text': ' '.join(toks), 'start': round(t0, 3), 'end': round(t1, 3), 'words': words, 'cap': capl}

    lines = [
        line('d1', 'intro', 'narr', 'This is your stopframe demo.', .6, 2.3),
        line('d2', 'intro', 'narr', 'Every scene edge is anchored to a word in the timeline.', 2.6, 6.1),
        line('d3', 'V1', 'rap', 'The camera flies to the part of the product we sing about,', drop1 + .1, drop1 + 3.4),
        line('d4', 'V1', 'rap', 'and numbers land on the beat: three thousand replies a day.', drop1 + 3.6, drop1 + 7.0,
             cap=['and', 'numbers', 'land', 'on', 'the', 'beat:', '3,000', 'replies', 'a', 'day.']),
    ]
    three = next(w['t'] for w in lines[3]['words'] if w['w'] == 'three')
    emph = [{'line': 'd4', 't0': three, 't1': round(three + .8, 3), 'slam': three,
             'cap': [{'d': '3,000', 't': three, 'lvl': 3, 'line': 'd4'}], 'vis': ['punch', 'flash'], 'big': 1}]
    sections = [{'id': 'intro', 'start': 0.0, 'end': drop0}, {'id': 'drop', 'start': drop0, 'end': drop1},
                {'id': 'V1', 'start': drop1, 'end': v1e}, {'id': 'outro', 'start': v1e, 'end': dur}]
    TL = {'duration': dur, 'lines': lines, 'clips': [], 'sections': sections, 'emph': emph, 'demo': True}
    beats = [round(k * beat, 3) for k in range(int(dur / beat) + 1)]
    bars = beats[::4]
    nfr = int(dur * 30) + 2
    rms, low, bands = [], [], []
    for i in range(nfr):
        t = i / 30
        lb = max([b for b in beats if b <= t] or [0])
        kick = math.exp(-(t - lb) * 6)
        on = 0 if drop0 <= t < drop1 else 1
        rms.append(round(min(1.2, .22 + .5 * kick * on + (.25 if any(l['start'] <= t <= l['end'] for l in lines) else 0)), 3))
        low.append(round(min(1.2, .9 * kick * on), 3))
        bands.append([round(max(0, min(1.2, (.18 + .7 * kick) * (.55 + .45 * math.sin(k * .7 + t * 3.1)) * on)), 2) for k in range(24)])
    AU = {'dur': dur, 'beats': beats, 'bars': bars, 'rms': rms, 'low': low, 'bands': bands}
    return TL, AU


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('proj')
    ap.add_argument('--name', default='')
    ap.add_argument('--fps', type=int, default=30)
    ap.add_argument('--width', type=int, default=1920)
    ap.add_argument('--height', type=int, default=1080)
    ap.add_argument('--voice-id', default='')
    ap.add_argument('--no-demo', action='store_true')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--update-core', action='store_true')
    a = ap.parse_args()

    P = os.path.abspath(os.path.expanduser(a.proj))
    if '/private/tmp/' in P or P.startswith('/tmp/'):
        print('WARNING: temp folders get wiped. Build films in a durable folder, e.g. ~/films/<film>/.', file=sys.stderr)
    W = os.path.join(P, 'web')
    log = []

    if a.update_core:
        if not os.path.exists(os.path.join(W, 'index.html')):
            sys.exit(f'{W} is not a film project (no web/index.html)')
        for f in CORE:
            copy(os.path.join(TPL, 'web', f), os.path.join(W, f), True, log)
        copytree(os.path.join(TPL, 'web', 'components'), os.path.join(W, 'components'), True, log)
        copytree(os.path.join(SKILL, 'assets', 'fonts'), os.path.join(W, 'assets', 'fonts'), True, log, exts=('.ttf', '.otf', '.woff2'))
        print(f'updated {len(log)} core files in {W}')
        return

    for d in ['web/components', 'web/assets/fonts', 'web/assets/logos', 'web/assets/img', 'web/assets/clips',
              'audio', 'sources/clips', 'sources/raw', 'sources/recordings', 'sfx', 'out']:
        os.makedirs(os.path.join(P, d), exist_ok=True)

    pj_path = os.path.join(P, 'project.json')
    if a.force or not os.path.exists(pj_path):
        pj = json.load(open(os.path.join(TPL, 'project.json')))
        pj.update({'name': a.name or os.path.basename(P), 'fps': a.fps, 'width': a.width, 'height': a.height,
                   'voice_id': a.voice_id, 'skill': SKILL})
        json.dump(pj, open(pj_path, 'w'), indent=2)
        log.append(pj_path)

    copytree(os.path.join(TPL, 'web'), W, a.force, log)
    copytree(os.path.join(SKILL, 'assets', 'fonts'), os.path.join(W, 'assets', 'fonts'), a.force, log, exts=('.ttf', '.otf', '.woff2'))
    copytree(os.path.join(SKILL, 'assets', 'sfx'), os.path.join(P, 'sfx'), a.force, log, exts=('.mp3', '.wav'))
    if os.path.isdir(os.path.join(TPL, 'audio')):
        copytree(os.path.join(TPL, 'audio'), os.path.join(P, 'audio'), a.force, log)
    else:
        print('note: template/audio/ not found in the skill; audio/ left empty', file=sys.stderr)

    if not a.no_demo and (a.force or not os.path.exists(os.path.join(W, 'data.js'))):
        TL, AU = demo_timeline()
        json.dump(TL, open(os.path.join(W, 'timeline.json'), 'w'), indent=1)
        open(os.path.join(W, 'data.js'), 'w').write('window.TL=' + json.dumps(TL) + ';\nwindow.AU=' + json.dumps(AU) + ';\n')
        log += [os.path.join(W, 'timeline.json'), os.path.join(W, 'data.js')]

    print(f'project: {P}  ({len(log)} files written)')
    print('next:')
    print(f'  1. sources + story + audio: see SKILL.md (audio build writes {W}/data.js, timeline.json, final_mix.wav)')
    print(f'  2. preview the demo scene: python3 {SKILL}/scripts/render/render.py --proj {P} --times 1,4,7,9,12,15')
    print(f'  3. scenes: add film_<x>.js files and list them in {W}/film.config.js (read {W}/FILM-BRIEF.md)')


if __name__ == '__main__':
    main()
