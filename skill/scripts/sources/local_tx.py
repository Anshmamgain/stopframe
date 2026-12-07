#!/usr/bin/env python3
"""local_tx.py: word timestamps for cut clips with LOCAL whisper (mlx, whisper-large-v3-turbo), no API.

Writes sources/clips/<id>.json in the same shape cut_clips.py writes from whisper-1
({text, duration, segments[{start,end,text}], words[{word,start,end}]}, clip-relative seconds),
so `cut_clips.py --no-tx` picks it up for the manifest, the accuracy check and the audio build.

  python3 $SKILL/scripts/sources/local_tx.py [--proj PROJ] budget,onboarding   # transcribe sources/clips/<id>.wav (16 kHz mono, made by cut_clips.py)
  python3 $SKILL/scripts/sources/local_tx.py --all             # every id in clips.json that is not a placeholder

Run with a python3 that has mlx_whisper (Apple silicon); cut_clips.py runs with $STOPFRAME_PY, else python3.
"""
import json, os, sys

if len(sys.argv) > 2 and sys.argv[1] == '--proj':   # --proj DIR, else $FILM_PROJ, else cwd
    PROJ = os.path.abspath(os.path.expanduser(sys.argv[2])); del sys.argv[1:3]
else:
    PROJ = os.path.abspath(os.path.expanduser(os.environ.get('FILM_PROJ') or os.getcwd()))
CD = os.path.join(PROJ, 'sources', 'clips')
MODEL = 'mlx-community/whisper-large-v3-turbo'
PAD = 0.5


def transcribe(cid, prompt=None):
    import mlx_whisper
    import subprocess, numpy as np
    wav = os.path.join(CD, cid + '.wav')
    y = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', wav, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'],
                                     capture_output=True, check=True).stdout, dtype=np.float32)
    dur = len(y) / 16000
    # 0.5 s of silence each side: turbo drops a last word that ends right on the cut otherwise
    y = np.concatenate([np.zeros(8000, np.float32), y, np.zeros(8000, np.float32)])
    r = mlx_whisper.transcribe(y, path_or_hf_repo=MODEL, word_timestamps=True, language='en',
                               initial_prompt=prompt or None, condition_on_previous_text=False)
    cl = lambda t: round(min(max(float(t) - PAD, 0.0), dur), 3)
    words = [{'word': w['word'].strip(), 'start': cl(w['start']), 'end': cl(w['end'])}
             for s in r['segments'] for w in s.get('words', []) if w['word'].strip()]
    r['segments'] = [dict(s, start=cl(s['start']), end=cl(s['end'])) for s in r['segments']]
    out = {'text': r['text'].strip(),
           'duration': round(words[-1]['end'], 3) if words else 0.0,
           'segments': [{'start': round(float(s['start']), 3), 'end': round(float(s['end']), 3), 'text': s['text'].strip()}
                        for s in r['segments']],
           'words': words, 'model': 'local ' + MODEL}
    json.dump(out, open(os.path.join(CD, cid + '.json'), 'w'), indent=1)
    return out


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    C = json.load(open(os.path.join(PROJ, 'sources', 'clips.json')))
    ids = [i for i in C if not C[i].get('placeholder')] if sys.argv[1] == '--all' else sys.argv[1].split(',')
    for i in ids:
        o = transcribe(i, C.get(i, {}).get('prompt'))
        print(f'{i:12} {len(o["words"]):3d} words  {o["text"]}')
