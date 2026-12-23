# Voice, music and effects of the explainer in one file: python tools/film/mix.py plan.json out.wav   (explained.mjs calls it)
import json, re, subprocess, sys
import numpy as np
plan = json.load(open(sys.argv[1]))
SR, LEN = 48000, plan['len']
N, LOUD = int(SR * LEN), plan.get('lufs', -16)
def load(path, raw):
    fmt = ['-f', 'f32le', '-ar', str(SR), '-ac', '2'] if raw else []
    b = subprocess.run(['ffmpeg', '-v', 'error', *fmt, '-i', path, *(plan['voiceFilter'] if not raw else []), '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).reshape(-1, 2).astype(np.float64)
db = lambda x: 10 ** (x / 20)
def put(bus, a, at):
    i = int(at * SR)
    n = min(len(a), len(bus) - i)
    if n > 0: bus[i:i + n] += a[:n]
rms = lambda a: np.sqrt(np.mean(a ** 2)) + 1e-9
def smooth(x, up, down):
    # follower at 200 Hz: quick to duck, slow to come back
    y, v = np.empty_like(x), 0.0
    for i, a in enumerate(x):
        v += (a - v) * (up if a > v else down)
        y[i] = v
    return y
voice = np.zeros((N, 2)); put(voice, load(plan['voice'], False), 0)
hop = SR // 200
env = np.sqrt(np.add.reduceat((voice ** 2).mean(1), np.arange(0, N, hop)) / hop)
talk = smooth((env > db(-42)).astype(float), 0.09, 0.012)
talk = np.interp(np.arange(N), np.arange(len(talk)) * hop, talk)[:, None]
music = np.zeros((N, 2))
for m in plan['music']:
    a = load(m['file'], True)
    if m.get('lowpass'):
        k = np.exp(-2 * np.pi * m['lowpass'] / SR)
        for _ in range(2):
            F = np.fft.rfft(a, axis=0); f = np.fft.rfftfreq(len(a), 1 / SR)[:, None]
            a = np.fft.irfft(F / np.sqrt(1 + (f / m['lowpass']) ** 2), n=len(a), axis=0)
    a = a * db(m['level']) / rms(a)
    t = np.arange(len(a)) / SR
    a *= (np.clip(t / m['fin'], 0, 1) * np.clip((m['len'] - t) / m['fout'], 0, 1))[:, None]
    put(music, a, m['at'])
music *= db(-10 * talk)
fx = np.zeros((N, 2)); put(fx, load(plan['sfx'], True), 0)
fx *= db(plan['sfxLevel']) * db(-3.5 * talk)
raw = sys.argv[2] + '.f32'
mix = voice * db(plan['voiceLevel']) + music + fx
gain = 0.0
for _ in range(5):
    (mix * db(gain)).astype(np.float32).tofile(raw)
    # the limiter looks at four times the rate, so peaks between the samples stay below too
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', raw, '-af', f'aresample=192000,alimiter=limit={db(-2.2):.4f}:attack=3:release=60:level=disabled,aresample={SR}', '-c:a', 'pcm_s24le', sys.argv[2]], check=True)
    log = subprocess.run(['ffmpeg', '-hide_banner', '-i', sys.argv[2], '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    I = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', log)[-1]); P = float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', log)[-1])
    if abs(I - LOUD) < 0.15: break
    gain += LOUD - I
for n, b in (('voice', voice * db(plan['voiceLevel'])), ('music', music), ('fx', fx)):
    print(n, 'rms', ' '.join(f'{20 * np.log10(rms(b[i * SR * 6:(i + 1) * SR * 6])):.0f}' for i in range(int(LEN // 6))))
print(f'mix {I} LUFS, true peak {P} dB, gain {gain:.1f}')
