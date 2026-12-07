#!/usr/bin/env python3
"""qa.py · automatic frame QA of a full render: near-empty frames and static holds (the #1 founder complaint).

Samples the rendered frames every 0.25 s (fps // 4 frames), downsizes to 240x135 grey, and reports:
  EMPTY  <t>s ink=<x>     fewer than 1.5% of pixels differ from the frame's median by > 18 levels
                          (a blank paper frame, a transition gap, a scene that failed to build)
  STILL  <t>s held ≥0.75s  mean abs difference < 0.35 between 4 consecutive samples (nothing moves)
Prints 'clean' when nothing is flagged. These thresholds are the proven ones from approved films; do not loosen them.
Every flagged moment must be fixed (motion, a camera drift, a beat bump) or be a deliberate, justified beat.

Usage (system python3 with numpy + PIL):
  python3 qa.py [FRAMES_DIR] [FPS] [--proj PROJ] [--start S] [--end E] [--json]

  FRAMES_DIR   directory of f<NNNNN>.jpg (default: PROJ/web/frames; PROJ = --proj, $FILM_PROJ or cwd)
  FPS          frame rate of the render (default: project.json fps, else 30)
  --start/--end  only check this time range (seconds)
  --json       print the findings as JSON: [{"kind","t","value"}]
Exit code 0 always (it is a report); pipe it into the audit.
"""
import argparse
import glob
import json
import os
import re
import sys

import numpy as np
from PIL import Image


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('frames', nargs='?', default='')
    ap.add_argument('fps', nargs='?', type=int, default=0)
    ap.add_argument('--proj', default='')
    ap.add_argument('--start', type=float, default=0)
    ap.add_argument('--end', type=float, default=1e9)
    ap.add_argument('--json', action='store_true')
    a = ap.parse_args()

    proj = os.path.abspath(os.path.expanduser(a.proj or os.environ.get('FILM_PROJ') or '.'))
    d = os.path.abspath(os.path.expanduser(a.frames)) if a.frames else os.path.join(proj, 'web', 'frames')
    pjp = os.path.join(os.path.dirname(os.path.dirname(d)), 'project.json')
    if not os.path.exists(pjp):
        pjp = os.path.join(proj, 'project.json')
    fps = a.fps or (int(json.load(open(pjp)).get('fps', 30)) if os.path.exists(pjp) else 30)

    fs = sorted(glob.glob(d + '/f*.jpg'))
    num = lambda p: int(re.findall(r'f(\d+)\.jpg$', p)[0])
    fs = [p for p in fs if a.start * fps <= num(p) <= a.end * fps]
    if not fs:
        sys.exit(f'no f*.jpg frames in {d} for that range')
    step = max(1, fps // 4)
    prev = None
    still = 0
    out = []
    for i in range(0, len(fs), step):
        t = num(fs[i]) / fps
        a_ = np.asarray(Image.open(fs[i]).convert('L').resize((240, 135)), dtype=np.float32)
        ink = (np.abs(a_ - np.median(a_)) > 18).mean()
        if ink < .015:
            out.append(('EMPTY', t, float(ink)))
        if prev is not None:
            diff = np.abs(a_ - prev).mean()
            still = still + 1 if diff < .35 else 0
            if still == 3:
                out.append(('STILL', t - 3 * step / fps, 0.75))
        prev = a_
    if a.json:
        print(json.dumps([{'kind': k, 't': round(t, 2), 'value': round(v, 4)} for k, t, v in out]))
        return
    for k, t, v in out:
        print(f'EMPTY  {t:7.2f}s ink={v:.3f}' if k == 'EMPTY' else f'STILL  {t:7.2f}s held ≥0.75s')
    if not out:
        print('clean')
    print(len(fs), 'frames checked')


if __name__ == '__main__':
    main()
