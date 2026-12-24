# Two jobs for the trailer (tools/film/trailer.mjs calls both):
#   python tools/film/trailer_sound.py voice          shots/film/trailer/voice.mp3 -> voice-cut.wav + lines.json (each line moved to its place)
#   python tools/film/trailer_sound.py boom <t.json>  adds the bear, the bang and the needle scratch to shots/film/work/t-sfx.f32
import json, subprocess, sys
import numpy as np
D, SR = 'shots/film/trailer/', 48000
FASTER = 1.1
# name, from and to in the take, silence before it in the film; 'slop' = from the second, short take (slop.mp3) with the new name
LINES = [('santa', 0.0, 2.43, .10), ('bull', 2.77, 5.03, .12), ('then', 5.31, 5.93, .28), ('bear', 6.50, 7.74, .42), ('dip', 8.18, 9.18, .95), ('kept', 9.58, 10.68, .14),
         ('bet', 11.0, 12.10, .60), ('lev', 12.39, 13.28, .10), ('wages', 13.67, 15.22, 1.10), ('memes', 15.72, 16.92, .28), ('hat', 17.38, 19.36, .45), ('so', 19.71, 20.12, .35),
         ('year', 20.62, 22.56, .12), ('good', 23.12, 24.73, .18), ('bad', 25.02, 25.90, .14), ('pay', 26.45, 27.18, .16), ('police', 27.90, 29.84, .28), ('night', 30.26, 31.12, .18),
         ('deliver', 31.43, 33.23, .10), ('game', 33.55, 34.25, 1.10), ('itself', 34.60, 35.88, .12), ('crew', 36.31, 38.44, .30), ('never', 38.66, 40.55, .10), ('mode', 0.05, 1.95, .75, 'slop'), ('none', 2.30, 3.84, .30, 'slop'),
         ('nfa', 42.19, 43.72, .16), ('obv', 44.0, 45.04, .22)]
# how many words of the script each line has: the word times of the take run a little early, so they are laid over the real sound
COUNT = [4, 8, 1, 3, 4, 3, 4, 2, 4, 3, 5, 1, 7, 4, 2, 2, 4, 3, 3, 3, 3, 6, 5, 3, 4, 3, 1]
TAIL = 1.45

def voice():
    def take(n): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{D}{n}.mp3', '-af', f'atempo={FASTER}', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
    takes = {n: take(n) for n in ('voice', 'slop')}
    words = json.load(open(D + 'words.json'))
    k = next(i for i, w in enumerate(words) if w[0] == 'Mode.') - 1
    words[k:k + 2] = json.load(open(D + 'slop-words.json'))  # instead of "Santa Mode."
    assert sum(COUNT) == len(words), (sum(COUNT), len(words))
    t, out, lines, w0 = 0.0, [], {}, 0
    for (n, f, to, gap, *src), many in zip(LINES, COUNT):
        t += gap
        piece = takes[src[0] if src else 'voice'][int(f / FASTER * SR):int(to / FASTER * SR)].copy()
        k = int(.012 * SR); piece[:k] *= np.linspace(0, 1, k); piece[-k:] *= np.linspace(1, 0, k)
        mine = words[w0:w0 + many]; w0 += many
        s0, s1, L = mine[0][1], mine[-1][2], len(piece) / SR
        put = lambda x: round(t + .02 + (x - s0) / (s1 - s0) * (L - .07), 3)
        said = [[w.replace('A.I.', 'AI'), put(b), put(e)] for w, b, e in mine]
        lines[n] = {'a': round(t, 3), 'b': round(t + len(piece) / SR, 3), 'words': said}
        out.append((t, piece)); t += len(piece) / SR
    end = round(t + TAIL, 2)
    bus = np.zeros(int(end * SR) + SR, np.float32)
    for at, p in out: i = int(at * SR); bus[i:i + len(p)] += p
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ac', '2', '-c:a', 'pcm_s16le', D + 'voice-cut.wav'], input=bus[:int(end * SR)].tobytes(), check=True)
    json.dump({'len': end, 'lines': lines}, open(D + 'lines.json', 'w'), indent=1)
    for n, l in lines.items(): print(f"{l['a']:6.2f} {l['b']:6.2f} {n:8s} {' '.join(w[0] for w in l['words'])}")
    print('length', end)

def band(x, lo, hi):
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(F * (1 / (1 + (lo / np.maximum(f, 1)) ** 4)) * (1 / (1 + (f / hi) ** 4)), n=len(x))

def roar(n, seed=1):
    r = np.random.default_rng(seed); t = np.arange(int(n * SR)) / SR
    f = 74 + 26 * np.sin(np.pi * np.minimum(t / n, 1)) + 4 * np.sin(t * 40) ; ph = np.cumsum(f) / SR
    saw = 2 * (ph % 1) - 1; sub = 2 * ((ph / 2) % 1) - 1
    grit = (0.55 + 0.45 * np.sign(np.sin(2 * np.pi * np.cumsum(27 + 6 * np.sin(t * 9)) / SR)))
    x = (saw + .8 * sub) * grit + r.normal(0, .9, len(t)) * grit
    y = band(x, 60, 420) + .8 * band(x, 480, 900) + .5 * band(x, 1100, 2300)
    e = np.minimum(t / .09, 1) * np.clip((n - t) / (n * .55), 0, 1) ** 1.2
    y = np.tanh(y * 1.6) * e
    return y / np.abs(y).max()

def boom(n=1.8, seed=2):
    r = np.random.default_rng(seed); t = np.arange(int(n * SR)) / SR
    low = np.sin(2 * np.pi * np.cumsum(38 + 90 * np.exp(-t * 14)) / SR) * np.exp(-t * 3.2)
    x = low + band(r.normal(0, 1, len(t)), 30, 2600) * np.exp(-t * 5) * 2.2 + band(r.normal(0, 1, len(t)), 1500, 9000) * np.exp(-t * 22) * 1.5
    x = np.tanh(x * 1.5); return x / np.abs(x).max()

def scratch(n=.42, seed=3):
    r = np.random.default_rng(seed); t = np.arange(int(n * SR)) / SR; k = t / n
    f = 500 + 2600 * np.abs(np.sin(k * np.pi * 1.6)); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * .5 + band(r.normal(0, 1, len(t)), 900, 5200) * 1.4
    x *= np.abs(np.sin(k * np.pi * 2.5)) ** .5 * np.clip((1 - k) * 6, 0, 1); return x / np.abs(x).max()

if sys.argv[1] == 'voice': voice()
else:
    p = json.load(open(sys.argv[2])); f = 'shots/film/work/t-sfx.f32'
    a = np.fromfile(f, np.float32).reshape(-1, 2).copy()
    for kind, at, vol in p:
        x = {'roar': lambda: roar(1.5), 'growl': lambda: roar(.9, 5) * .6, 'boom': boom, 'scratch': scratch}[kind]() * vol
        i = int(at * SR); n = min(len(x), len(a) - i); a[i:i + n] += x[:n, None].astype(np.float32)
    a.tofile(f)
