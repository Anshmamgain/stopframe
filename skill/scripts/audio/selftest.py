"""
selftest.py - prove the audio engine still makes a known film bit for bit: rebuild a reference project with its own
audio/build.py into a scratch folder and compare the result with the outputs you kept from a good build.

USAGE
    $STOPFRAME_PY ~/.claude/skills/stopframe/scripts/audio/selftest.py --proj REF_PROJ --ref REF_OUT [--dir DIR] [--keep]
      --proj  a finished film project (audio/build.py, stems, narration, clips, sfx): only read, never written
              (default $STOPFRAME_SELFTEST_PROJ)
      --ref   folder with that film's known-good final_mix.wav / timeline.json / data.js (default $STOPFRAME_SELFTEST_REF)
      --dir   scratch folder for the rebuild (default: a new temp folder; wiped and rebuilt)
      --keep  keep the ~350 MB of intermediate wavs in DIR/_work (deleted by default)
    Exit 0 and "PASS" when final_mix.wav, timeline.json and data.js are byte-identical. With no reference project it
    prints SKIP and exits 0, so it is safe in any check list.

Run it after upgrading librosa/numpy/scipy/ffmpeg or editing filmaudio.py. A FAIL means a film built today would not
sound like the reference: find the change (diff timeline.json first, it is readable) before building anything else.
Keep one reference project of your own for this: copy a finished film's project and its web/ outputs somewhere safe.
"""
import argparse, os, shutil, subprocess, sys, filecmp, tempfile

try:
    import librosa  # noqa: F401  (the audio engine needs the audio env; re-run there when started with another python)
except ImportError:
    _fe = os.path.expanduser(os.environ.get('STOPFRAME_PY') or '')
    if _fe and os.path.exists(_fe) and os.environ.get('STOPFRAME_REEXEC') != '1':
        os.environ['STOPFRAME_REEXEC'] = '1'; os.execv(_fe, [_fe] + sys.argv)
    raise
ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('--proj', default=os.environ.get('STOPFRAME_SELFTEST_PROJ', ''))
ap.add_argument('--ref', default=os.environ.get('STOPFRAME_SELFTEST_REF', ''))
ap.add_argument('--dir', default='')
ap.add_argument('--keep', action='store_true')
a = ap.parse_args()
S = os.path.abspath(os.path.expanduser(a.proj)) if a.proj else ''
R = os.path.abspath(os.path.expanduser(a.ref)) if a.ref else ''
if not S or not os.path.exists(os.path.join(S, 'audio', 'build.py')) or not R or not os.path.isdir(R):
    print('SKIP: no reference project (pass --proj REF_PROJ with audio/build.py and --ref REF_OUT with its known-good '
          'final_mix.wav / timeline.json / data.js, or set STOPFRAME_SELFTEST_PROJ / STOPFRAME_SELFTEST_REF).')
    sys.exit(0)
T = os.path.abspath(os.path.expanduser(a.dir)) if a.dir else tempfile.mkdtemp(prefix='stopframe-selftest-')
if os.path.exists(T): shutil.rmtree(T)
os.makedirs(os.path.join(T, 'web'))
print('rebuilding', S, 'into', T, flush=True)
r = subprocess.run([sys.executable, os.path.join(S, 'audio', 'build.py'), '--proj', S, '--out', os.path.join(T, 'web'),
                    '--work', os.path.join(T, '_work'), '--no-qa'], capture_output=True, text=True)
open(os.path.join(T, 'build.log'), 'w').write(r.stdout + r.stderr)
if r.returncode:
    print(r.stdout[-3000:], r.stderr[-3000:]); print('FAIL: build crashed (log in', os.path.join(T, 'build.log') + ')'); sys.exit(1)
ok = True
for f in ('final_mix.wav', 'timeline.json', 'data.js'):
    same = filecmp.cmp(os.path.join(T, 'web', f), os.path.join(R, f), shallow=False)
    ok &= same; print(f'{f:14s}', 'identical' if same else 'DIFFERENT')
if not ok:
    import numpy as np, soundfile as sf
    x, _ = sf.read(os.path.join(T, 'web', 'final_mix.wav')); y, _ = sf.read(os.path.join(R, 'final_mix.wav'))
    print('wav shapes', x.shape, y.shape, 'max abs diff', float(np.abs(x - y).max()) if x.shape == y.shape else 'n/a')
if not a.keep: shutil.rmtree(os.path.join(T, '_work'), ignore_errors=True)
print('PASS: the engine rebuilds the reference film bit-identical' if ok else 'FAIL: output differs from the reference')
sys.exit(0 if ok else 1)
