#!/bin/bash
# Rebuild the 8 starter sound effects in skill/assets/sfx from sine waves and noise (needs ffmpeg).
set -euo pipefail
cd "$(dirname "$0")/../skill/assets/sfx"
mk(){ out=$1; shift; ffmpeg -v error -y -f lavfi -i "$@" -ar 44100 -ac 1 -c:a libmp3lame -b:a 128k "$out"; }
mk dot.mp3 "aevalsrc='0.6*sin(2*PI*1320*t)*exp(-t*28)':d=0.8"
mk tick.mp3 "aevalsrc='0.7*(random(0)*2-1)*exp(-t*160)+0.4*sin(2*PI*2600*t)*exp(-t*90)':d=0.48" -af "highpass=f=1200"
mk whoosh.mp3 "anoisesrc=d=1.2:c=pink:a=0.9" -af "highpass=f=250,lowpass=f=5000,volume='pow(sin(PI*t/1.2),2)':eval=frame,afade=t=out:st=0.9:d=0.3"
mk riser.mp3 "anoisesrc=d=5:c=white:a=0.5" -af "highpass=f=300,lowpass=f=6000,volume='pow(t/5,2.2)':eval=frame,afade=t=out:st=4.85:d=0.15"
mk hit.mp3 "aevalsrc='0.95*sin(2*PI*(55+90*exp(-t*18))*t)*exp(-t*3.2)+0.25*(random(0)*2-1)*exp(-t*60)':d=1.48" -af "lowpass=f=900"
mk shimmer.mp3 "aevalsrc='0.18*(sin(2*PI*2093*t)+sin(2*PI*2637*t)+sin(2*PI*3136*t)+sin(2*PI*4186*t))*exp(-t*2.6)*(0.6+0.4*sin(2*PI*7*t))':d=1.6"
mk keys.mp3 "aevalsrc='0.6*(random(0)*2-1)*exp(-mod(t\,0.19)*120)*lt(t\,1.9)':d=2.0" -af "bandpass=f=3200:width_type=o:w=1.2"
mk door.mp3 "aevalsrc='0.9*sin(2*PI*(70+40*exp(-t*12))*t)*exp(-t*5)+0.35*(random(0)*2-1)*exp(-t*30)+0.5*sin(2*PI*82*(t-1.1))*exp(-(t-1.1)*7)*gte(t\,1.1)':d=2.2" -af "lowpass=f=1500"
echo "built 8 sounds in $(pwd)"
