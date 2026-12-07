"""
lu.py - K-weighted loudness (ITU-R BS.1770 / EBU R128 style), numpy + scipy only. Used by filmaudio.py.

USAGE
    import lu
    lu.lufs_int(x)            integrated LUFS of x (channels, samples) at 44.1 kHz (gated -70 abs / -10 rel)
    lu.seg_lufs(x, t0, t1)    integrated LUFS of x between t0 and t1 seconds
    lu.lufs_st(x)             short-term loudness curve (3 s window, .5 s hop) -> (values, times)
    lu.lufs_mom(x)            momentary loudness curve (.4 s window, .1 s hop) -> (values, times)
    CLI: python lu.py file.wav [file2.wav ...]   prints integrated LUFS of each file
SR is fixed at 44100: every bus in filmaudio.py runs at 44.1 kHz.
"""
import numpy as np, soundfile as sf
from scipy.signal import lfilter
SR=44100
def _biquads(fs):
    # pyloudnorm-style K-weighting design
    G=4.0; Q=1/np.sqrt(2); fc=1500.0
    A=10**(G/40); w0=2*np.pi*fc/fs; al=np.sin(w0)/(2*Q)
    b0=A*((A+1)+(A-1)*np.cos(w0)+2*np.sqrt(A)*al); b1=-2*A*((A-1)+(A+1)*np.cos(w0)); b2=A*((A+1)+(A-1)*np.cos(w0)-2*np.sqrt(A)*al)
    a0=(A+1)-(A-1)*np.cos(w0)+2*np.sqrt(A)*al; a1=2*((A-1)-(A+1)*np.cos(w0)); a2=(A+1)-(A-1)*np.cos(w0)-2*np.sqrt(A)*al
    hs=(np.array([b0,b1,b2])/a0, np.array([a0,a1,a2])/a0)
    fc=38.0; Q=0.5; w0=2*np.pi*fc/fs; al=np.sin(w0)/(2*Q)
    b=np.array([(1+np.cos(w0))/2, -(1+np.cos(w0)), (1+np.cos(w0))/2]); a=np.array([1+al, -2*np.cos(w0), 1-al])
    hp=(b/a[0], a/a[0])
    return hs,hp
HS,HP=_biquads(SR)
def kw(x):
    x=np.atleast_2d(x)
    y=lfilter(HS[0],HS[1],x,axis=1); y=lfilter(HP[0],HP[1],y,axis=1); return y
def ms_blocks(x, win=0.4, hop=0.1):
    y=kw(x); p=(y**2).sum(0)  # sum over channels (L,R weight 1)
    W=int(win*SR); H=int(hop*SR); c=np.concatenate([[0],np.cumsum(p)])
    n=max(1,(len(p)-W)//H+1); idx=np.arange(n)*H
    return (c[idx+W]-c[idx])/W, idx/SR+win/2
def lufs_int(x):
    z,_=ms_blocks(x); L=-0.691+10*np.log10(z+1e-20)
    z=z[L>-70]; 
    if len(z)==0: return -np.inf
    Lg=-0.691+10*np.log10(z.mean()); z2=z[-0.691+10*np.log10(z)>Lg-10]
    return -0.691+10*np.log10(z2.mean())
def lufs_st(x, win=3.0, hop=0.5):
    z,t=ms_blocks(x,win,hop); return -0.691+10*np.log10(z+1e-20), t
def lufs_mom(x): 
    z,t=ms_blocks(x,0.4,0.1); return -0.691+10*np.log10(z+1e-20), t
def seg_lufs(x, t0, t1):
    s=x[:, int(t0*SR):int(t1*SR)]
    return lufs_int(s)

if __name__ == '__main__':
    import sys
    for p in sys.argv[1:]:
        y, r = sf.read(p, always_2d=True)
        if r != SR: print(p, 'is', r, 'Hz: lu.py measures 44100 Hz audio only'); continue
        print(f'{lufs_int(y.T):7.2f} LUFS  {p}')
