#!/usr/bin/env python3
"""encode.py · rendered frames + final mix -> the deliverable mp4s (the proven settings, one table: X264 / AAC below).

  final     X264['final']    libx264 -preset medium -crf 17 -pix_fmt yuv420p, AAC 256k, +faststart
                                                                          (~16 Mbps, ~700 MB for 5:40)
  share     30 fps: X264['share']    -crf 24 -maxrate 3M -bufsize 6M, AAC 160k, +faststart  (~2.4 Mbps, ~110 MB)
            60 fps: X264['share60']  -crf 25 -maxrate 6M -bufsize 12M, AAC 160k (--share-profile auto picks it at
                    fps >= 50; ~270 MB for a 15 min film)
  whatsapp  WA720: 1280x720 30 fps, two-pass x264 preset slow, AAC 128k, <= 16,000,000 bytes (the messaging-app size cap),
            derived FROM THE MASTER (a 720p downscale makes the master's generation loss irrelevant)
final + share are encoded from the JPEG frames (never share-from-final: no generation loss). With ffmpeg 8 the JPEG frames
stay full range, so the stream is tagged full-range (ffprobe shows yuvj420p), which plays correctly in QuickTime, Chrome
and common messaging apps.

Usage:
  python3 encode.py [--proj PROJ | --web DIR] [options]

  --proj PROJ     project root (default $FILM_PROJ, else cwd); frames = PROJ/web/frames, audio = PROJ/web/final_mix.wav
  --web DIR       web dir instead of PROJ/web
  --frames DIR    frame dir with f%05d.jpg (default WEB/frames)
  --audio FILE    audio track (default WEB/final_mix.wav, else WEB/final_mix.m4a)
  --name NAME     output base name (default: project.json name) -> PROJ/out/NAME.mp4 and NAME-share.mp4
  --outdir DIR    output directory (default PROJ/out)
  --only KIND     final | share | whatsapp (default: final + share). whatsapp = from an existing master (--master FILE,
                  default OUTDIR/<name><suffix>.mp4), audio = the project wav from --from (or the master's own audio)
  --share-profile auto | 30 | 60     share settings (default auto: 60 at fps >= 50)
  --whatsapp      also derive OUTDIR/<name><suffix>-whatsapp.mp4 from the new master (no length limit)
  --wa-fps N  --wa-max-mb X          WhatsApp-size overrides (default 30 fps, 16 MB)
  --from S --to E encode only this time range (seconds; audio is cut to match) for a quick preview
  --fps N         default project.json fps, else 30
  --cloud         not in this repo: prints where cloud rendering lives and exits 2

Before encoding it checks that the frame sequence has no gaps (a missing frame silently truncates an image
sequence in ffmpeg) and that video and audio durations agree within 0.1 s. Re-render gaps with
render.py --frames <list>. Prints ffprobe of every output.
"""
import argparse
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
CLOUD_MSG = 'cloud rendering lives in the separate renderer repo; see reference/08-render-qa-delivery.md'

# ---------- the encode table (the proven settings; keep any other renderer on exactly these) ----------
X264 = {
    'final': ['-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p'],
    'share': ['-c:v', 'libx264', '-preset', 'medium', '-crf', '24', '-maxrate', '3M', '-bufsize', '6M', '-pix_fmt', 'yuv420p'],
    # the 60 fps share: crf 25-26, maxrate 6M, bufsize 2x like share
    'share60': ['-c:v', 'libx264', '-preset', 'medium', '-crf', '25', '-maxrate', '6M', '-bufsize', '12M', '-pix_fmt', 'yuv420p'],
}
AAC = {'final': ['-c:a', 'aac', '-b:a', '256k'], 'share': ['-c:a', 'aac', '-b:a', '160k'], 'share60': ['-c:a', 'aac', '-b:a', '160k']}
# WhatsApp-size copy: 1280x720 30 fps two-pass x264 under 16 MB. video_k comes from the size budget (target 15.5 MB,
# safety 0.95); if the file still lands over max_bytes, pass 2 reruns at video_k * 0.9 (up to `attempts`).
WA720 = {'width': 1280, 'height': 720, 'fps': 30, 'preset': 'slow', 'target_bytes': 15_500_000, 'max_bytes': 16_000_000,
         'audio_k': 128, 'min_video_k': 300, 'max_video_k': 2500, 'safety': 0.95, 'attempts': 3}
PRESETS = ('ultrafast', 'superfast', 'veryfast', 'faster', 'fast', 'medium', 'slow', 'slower', 'veryslow')

PROBE = 'stream=codec_name,pix_fmt,width,height,r_frame_rate,bit_rate,sample_rate:format=duration,size,bit_rate'


def find_web(a):
    if a.web:
        return os.path.abspath(os.path.expanduser(a.web))
    if not a.proj and os.path.exists('index.html') and os.path.exists('engine.js'):
        return os.path.abspath('.')
    proj = os.path.abspath(os.path.expanduser(a.proj or os.environ.get('FILM_PROJ') or '.'))
    return os.path.join(proj, 'web')


def probe_dur(p):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p], capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return None


def probe_video(p):
    """-> (frames, fps) of an mp4's video stream (container nb_frames; fps from r_frame_rate)."""
    r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=nb_frames,r_frame_rate',
                        '-of', 'json', p], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f'ffprobe failed on {p}: {r.stderr[-300:]}')
    s = json.loads(r.stdout)['streams'][0]
    num, den = (int(x) for x in s['r_frame_rate'].split('/'))
    return int(s.get('nb_frames') or 0), (num // den if den and num % den == 0 else num / den)


def share_kind(a, fps):
    """--share-profile -> the X264 key: 30 -> share (crf24/3M), 60 -> share60 (crf25/6M), auto by fps."""
    return {'30': 'share', '60': 'share60'}.get(a.share_profile) or ('share60' if fps >= 50 else 'share')


def enc_args(kind):
    """the exact encoder args of one deliverable (video + audio + faststart), from X264 / AAC."""
    return X264[kind] + AAC[kind] + ['-movflags', '+faststart']


def wa_overrides(a):
    wa = {}
    if a.wa_fps:
        wa['fps'] = int(a.wa_fps)
    if a.wa_max_mb:
        wa['max_bytes'] = int(a.wa_max_mb * 1e6)
        wa['target_bytes'] = int(a.wa_max_mb * 1e6 * 0.97)
    return wa


def show(out):
    pr = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', PROBE, '-of', 'compact', out], capture_output=True, text=True)
    print(out)
    print(pr.stdout.strip())


# ---------- the WhatsApp-size copy (wa720) ----------
def _run(cmd, what):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(f'{what}: ffmpeg rc={r.returncode}: {r.stderr[-800:]}')
    return r


def wa720_plan(frames, fps, wa=None):
    """-> {'dur','n_out','video_k','audio_k','fps','w','h','preset','max_bytes','attempts'}.
    wa = overrides of WA720 (fps, max_bytes, target_bytes, audio_k, preset, attempts)."""
    p = dict(WA720)
    wa = dict(wa or {})
    for k, v in wa.items():
        if k in p and v is not None:
            p[k] = v
    if 'max_bytes' in wa and 'target_bytes' not in wa:            # --wa-max-mb 8 -> aim 3% under it, like 15.5 of 16
        p['target_bytes'] = min(int(WA720['target_bytes']), int(int(p['max_bytes']) * 0.97))
    if p['preset'] not in PRESETS:
        raise ValueError(f'wa preset {p["preset"]!r} not an x264 preset')
    wfps = int(p['fps'])
    if not 1 <= wfps <= 60 or int(frames) <= 0 or int(fps) <= 0:
        raise ValueError(f'bad wa720 input: frames={frames} fps={fps} wa fps={wfps}')
    dur = int(frames) / int(fps)
    ak = int(p['audio_k'])
    v = int(((int(p['target_bytes']) * 8 / dur) - ak * 1000) * float(p['safety']) / 1000)
    v = max(int(p['min_video_k']), min(int(p['max_video_k']), v))
    return {'dur': dur, 'n_out': int(round(dur * wfps)), 'video_k': v, 'audio_k': ak, 'fps': wfps, 'w': int(p['width']),
            'h': int(p['height']), 'preset': p['preset'], 'max_bytes': int(p['max_bytes']), 'attempts': max(1, int(p['attempts']))}


def wa720_cmds(src, wav, offset, plan, out, passlog, video_k=None):
    """[pass1, pass2]. wav None = take the audio from src (a master that already carries it)."""
    v = int(video_k or plan['video_k'])
    vf = f'fps={plan["fps"]},scale={plan["w"]}:{plan["h"]}:flags=lanczos'
    rate = ['-c:v', 'libx264', '-preset', plan['preset'], '-b:v', f'{v}k', '-maxrate', f'{2 * v}k', '-bufsize', f'{4 * v}k',
            '-pix_fmt', 'yuv420p']
    p1 = ['ffmpeg', '-v', 'error', '-y', '-i', src, '-map', '0:v:0', '-vf', vf] + rate + \
         ['-pass', '1', '-passlogfile', passlog, '-an', '-frames:v', str(plan['n_out']), '-f', 'null', '-']
    if wav:
        ins = ['-i', src, '-ss', f'{float(offset):.6f}', '-t', f'{plan["dur"]:.6f}', '-i', wav, '-map', '0:v:0', '-map', '1:a:0']
    else:
        ins = ['-i', src, '-map', '0:v:0', '-map', '0:a:0']
    p2 = ['ffmpeg', '-v', 'error', '-y'] + ins + ['-vf', vf] + rate + \
         ['-pass', '2', '-passlogfile', passlog, '-c:a', 'aac', '-b:a', f'{plan["audio_k"]}k', '-frames:v', str(plan['n_out']),
          '-t', f'{plan["dur"]:.6f}', '-movflags', '+faststart', out]
    return [p1, p2]


def wa720_verify(path, plan):
    """-> facts; raises on a wrong file. facts['over'] = True when only the size budget was missed (retry pass 2)."""
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries',
                        'stream=codec_type,width,height,nb_frames,duration,r_frame_rate:format=duration,size', '-of', 'json', path],
                       capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(f'ffprobe failed on {path}: {r.stderr[-400:]}')
    j = json.loads(r.stdout)
    v = next((s_ for s_ in j['streams'] if s_['codec_type'] == 'video'), None)
    au = next((s_ for s_ in j['streams'] if s_['codec_type'] == 'audio'), None)
    if not v:
        raise RuntimeError('wa720: no video stream')
    nb = int(v.get('nb_frames', -1))
    vdur = float(v.get('duration', 0) or j['format'].get('duration', 0))
    facts = {'bytes': int(j['format']['size']), 'duration': round(vdur, 4), 'frames': nb, 'width': int(v['width']),
             'height': int(v['height']), 'fps': plan['fps']}
    if (facts['width'], facts['height']) != (plan['w'], plan['h']):
        raise RuntimeError(f'wa720: {facts["width"]}x{facts["height"]}, expected {plan["w"]}x{plan["h"]}')
    if abs(vdur - plan['dur']) > 1 / plan['fps'] + 1e-6:
        raise RuntimeError(f'wa720: video {vdur:.4f}s, expected {plan["dur"]:.4f}s')
    if nb not in (plan['n_out'] - 1, plan['n_out']):
        raise RuntimeError(f'wa720: {nb} frames, expected {plan["n_out"]}')
    if not au:
        raise RuntimeError('wa720: no audio stream')
    facts['a_duration'] = round(float(au.get('duration', 0)), 4)
    if abs(facts['a_duration'] - vdur) >= 0.1:
        raise RuntimeError(f'wa720: audio {facts["a_duration"]}s vs video {vdur:.3f}s')
    facts['over'] = facts['bytes'] > plan['max_bytes']
    return facts


def derive_wa720(src, wav, offset, frames, fps, out, tmp, wa=None):
    """two passes into tmp, retrying pass 2 at 90% bitrate while the file is over the size cap. -> facts."""
    t0 = time.time()
    os.makedirs(tmp, exist_ok=True)
    plan = wa720_plan(frames, fps, wa)
    passlog = os.path.join(tmp, 'wa')
    p1, _ = wa720_cmds(src, wav, offset, plan, out, passlog)
    _run(p1, 'wa720 pass 1')
    v, facts, attempt = plan['video_k'], {}, 1
    for attempt in range(1, plan['attempts'] + 1):
        _run(wa720_cmds(src, wav, offset, plan, out, passlog, v)[1], f'wa720 pass 2 ({v}k)')
        facts = wa720_verify(out, plan)
        if not facts.pop('over'):
            break
        if attempt == plan['attempts']:
            raise RuntimeError(f'wa720: {facts["bytes"]} bytes > {plan["max_bytes"]} after {attempt} attempts (last {v}k)')
        v = max(1, int(v * 0.9))
    facts.update(ok=True, video_k=v, attempts=attempt, t_s=round(time.time() - t0, 2))
    return facts


def derive_whatsapp(master, wav, offset, frames, fps, out, a):
    """the wa720 copy: two passes into a temp dir, then into place."""
    plan = wa720_plan(frames, fps, wa_overrides(a))
    print(f'whatsapp {os.path.basename(out)}: {plan["w"]}x{plan["h"]} {plan["fps"]} fps, {plan["dur"]:.2f} s, '
          f'{plan["video_k"]}k two-pass preset {plan["preset"]} (<= {plan["max_bytes"]:,} bytes)', flush=True)
    tmp = tempfile.mkdtemp(prefix='film-wa720-')
    try:
        part = os.path.join(tmp, 'wa720.mp4')
        facts = derive_wa720(master, wav, offset, frames, fps, part, tmp, wa_overrides(a))
        os.makedirs(os.path.dirname(out), exist_ok=True)
        shutil.move(part, out)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print(f'  {facts["bytes"]:,} bytes, {facts["frames"]} frames, {facts["duration"]} s, {facts["video_k"]}k, '
          f'{facts["attempts"]} attempt(s), {facts["t_s"]} s', flush=True)
    show(out)
    return facts


def range_suffix(a, fps, n_total):
    """encode.py's partial-range suffix (-<from>-<to>s), computed without frames on disk (whatsapp-only)."""
    if a.t_from is None and a.t_to is None:
        return ''
    lo = 0 if a.t_from is None else int(round(a.t_from * fps))
    hi1 = n_total if a.t_to is None else int(round(a.t_to * fps))
    return f'-{lo / fps:.1f}-{hi1 / fps:.1f}s'


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--proj', default='')
    ap.add_argument('--web', default='')
    ap.add_argument('--frames', default='')
    ap.add_argument('--audio', default='')
    ap.add_argument('--name', default='')
    ap.add_argument('--outdir', default='')
    ap.add_argument('--only', default='', choices=['', 'final', 'share', 'whatsapp'])
    ap.add_argument('--share-profile', default='auto', choices=['auto', '30', '60'])
    ap.add_argument('--whatsapp', action='store_true')
    ap.add_argument('--wa-fps', type=int, default=0)
    ap.add_argument('--wa-max-mb', type=float, default=0)
    ap.add_argument('--master', default='')
    ap.add_argument('--from', dest='t_from', type=float, default=None)
    ap.add_argument('--to', dest='t_to', type=float, default=None)
    ap.add_argument('--fps', type=int, default=0)
    ap.add_argument('--cloud', action='store_true', help=argparse.SUPPRESS)
    ap.add_argument('--local', action='store_true', help=argparse.SUPPRESS)   # accepted for old command lines: local is the only backend
    a = ap.parse_args(argv)
    if a.cloud:
        print(CLOUD_MSG, file=sys.stderr)
        sys.exit(2)
    return a


def main(argv=None):
    a = parse_args(argv)
    web = find_web(a)
    proj = os.path.dirname(web)
    pjp = os.path.join(proj, 'project.json')
    pj = json.load(open(pjp)) if os.path.exists(pjp) else {}
    fps = a.fps or int(pj.get('fps', 30))
    outdir = os.path.abspath(os.path.expanduser(a.outdir)) if a.outdir else os.path.join(proj, 'out')
    os.makedirs(outdir, exist_ok=True)
    name = a.name or pj.get('name') or os.path.basename(proj)
    audio = os.path.abspath(os.path.expanduser(a.audio)) if a.audio else next((p for p in [os.path.join(web, 'final_mix.wav'), os.path.join(web, 'final_mix.m4a')] if os.path.exists(p)), '')

    if a.only == 'whatsapp':                                     # from an existing master: no frames needed
        lo = 0 if a.t_from is None else int(round(a.t_from * fps))
        master = os.path.abspath(os.path.expanduser(a.master)) if a.master else ''
        if master:
            stem = a.name or os.path.splitext(os.path.basename(master))[0]
        else:
            tj = os.path.join(web, 'timeline.json')
            n_total = int(float(json.load(open(tj))['duration']) * fps) if os.path.exists(tj) else 0
            stem = name + range_suffix(a, fps, n_total)
            master = os.path.join(outdir, f'{stem}.mp4')
        if not os.path.exists(master):
            sys.exit(f'--only whatsapp: no master at {master} (encode it first, or pass --master FILE)')
        nfr_m, fps_m = probe_video(master)
        derive_whatsapp(master, audio if audio and os.path.exists(audio) else None, lo / fps, nfr_m, fps_m,
                        os.path.join(outdir, f'{stem}-whatsapp.mp4'), a)
        return 0

    if not audio or not os.path.exists(audio):
        sys.exit('no audio: pass --audio or put final_mix.wav in the web dir')
    fdir = os.path.abspath(os.path.expanduser(a.frames)) if a.frames else os.path.join(web, 'frames')
    idx = sorted(int(re.findall(r'f(\d+)\.jpg$', p)[0]) for p in glob.glob(os.path.join(fdir, 'f[0-9]*.jpg')))
    if not idx:
        sys.exit(f'no f%05d.jpg frames in {fdir}')
    lo = idx[0] if a.t_from is None else int(round(a.t_from * fps))
    hi = idx[-1] if a.t_to is None else int(round(a.t_to * fps)) - 1
    have = set(idx)
    gaps = [i for i in range(lo, hi + 1) if i not in have]
    if gaps:
        show_ = ','.join(str(g) for g in gaps[:40])
        sys.exit(f'{len(gaps)} missing frames in {fdir} (first: {show_}). Re-render: render.py --frames {show_}')
    nfr = hi - lo + 1
    vdur = nfr / fps
    adur = probe_dur(audio)
    if a.t_from is None and a.t_to is None and adur is not None and abs(adur - vdur) > .1:
        print(f'WARNING: video {vdur:.3f}s vs audio {adur:.3f}s differ by {abs(adur - vdur):.3f}s (re-render with --dur from timeline.json?)')

    suffix = '' if a.t_from is None and a.t_to is None else f'-{lo / fps:.1f}-{(hi + 1) / fps:.1f}s'
    vin = ['-framerate', str(fps), '-start_number', str(lo), '-i', os.path.join(fdir, 'f%05d.jpg')]
    ain = (['-ss', f'{lo / fps:.6f}'] if lo else []) + ['-i', audio]
    common = ['-map', '0:v:0', '-map', '1:a:0', '-frames:v', str(nfr), '-t', f'{vdur:.6f}']
    jobs = []
    if a.only in ('', 'final'):
        jobs.append((os.path.join(outdir, f'{name}{suffix}.mp4'), enc_args('final')))
    if a.only in ('', 'share'):
        jobs.append((os.path.join(outdir, f'{name}{suffix}-share.mp4'), enc_args(share_kind(a, fps))))
    for out, enc in jobs:
        cmd = ['ffmpeg', '-v', 'error', '-stats', '-y'] + vin + ain + common + enc + [out]
        print(' '.join(cmd), flush=True)
        r = subprocess.run(cmd)
        if r.returncode:
            sys.exit(f'ffmpeg failed for {out}')
        show(out)
    if a.whatsapp:
        master = os.path.join(outdir, f'{name}{suffix}.mp4')
        if not os.path.exists(master):
            sys.exit(f'--whatsapp derives from the master: {master} is missing (drop --only share)')
        derive_whatsapp(master, audio, lo / fps, nfr, fps, os.path.join(outdir, f'{name}{suffix}-whatsapp.mp4'), a)
    return 0


if __name__ == '__main__':
    sys.exit(main())
