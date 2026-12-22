# Closes the hero loop with a gust of snow: python tools/film/flurry.py raw.mp4 out.mp4 PRE LEN   (hero.mjs calls it)
# raw = PRE seconds of January, then the film. The gust covers the cut from the last December frame to that January.
import subprocess, sys
import numpy as np
from PIL import Image, ImageFilter

raw, out, PRE, LEN = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
FPS = 30
pr = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', raw], capture_output=True, text=True).stdout.strip().split(',')
W, H = int(pr[0]), int(pr[1])
src = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', raw, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
dst = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '9', '-pix_fmt', 'yuv444p', out], stdin=subprocess.PIPE)
size = W * H * 3
read = lambda: np.frombuffer(src.stdout.read(size), np.uint8).reshape(H, W, 3)
npre, n = round(PRE * FPS), round(LEN * FPS)
pre = [read() for _ in range(npre)]

rng = np.random.default_rng(3)
def fbm(w, h):
    a = np.zeros((h, w), np.float32)
    for k, amp in ((3, 1.0), (6, 0.55), (13, 0.3), (28, 0.16)):
        im = Image.fromarray((rng.random((k, max(2, round(k * w / h * 0.42)))) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
        a += amp * np.asarray(im, np.float32) / 255
    return (a - a.min()) / (a.max() - a.min())
cloud = fbm(W * 2, H * 2)
def flakes(count, r0, r1, blur, streak):
    im = Image.new('L', (W * 2, H * 2), 0)
    a = np.zeros((H * 2, W * 2), np.float32)
    for _ in range(count):
        x, y, r = rng.integers(0, W * 2), rng.integers(0, H * 2), rng.uniform(r0, r1)
        R = int(r * 2 + streak) + 2
        yy, xx = np.mgrid[-R:R + 1, -R:R + 1]
        # along the wind: long, across: thin
        u, v = (xx * 0.94 - yy * -0.34), (xx * -0.34 * -1 + yy * 0.94)
        u, v = xx * 0.92 + yy * -0.39, xx * 0.39 + yy * 0.92
        d = np.exp(-((u / (r + streak * 0.4)) ** 2 + (v / r) ** 2))
        y0, y1, x0, x1 = max(0, y - R), min(H * 2, y + R + 1), max(0, x - R), min(W * 2, x + R + 1)
        a[y0:y1, x0:x1] = np.maximum(a[y0:y1, x0:x1], d[y0 - y + R:y1 - y + R, x0 - x + R:x1 - x + R])
    return a
near = flakes(420, 5, 15, 2, 26)
far = flakes(2200, 1.6, 4, 0, 9)
X = np.linspace(0, 1, W, dtype=np.float32)[None, :]
Y = np.linspace(0, 1, H, dtype=np.float32)[:, None]
# thin snow is a little blue like the evening, thick snow is white; too much blue looks like a summer sky with clouds
THIN, THICK = np.array([186, 205, 241], np.float32), np.array([238, 245, 255], np.float32)
ss = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
def win(a, dx, dy):
    ox, oy = int(dx) % W, int(dy) % H
    return a[oy:oy + H, ox:ox + W]
IN = 0.6   # seconds for the gust to fill the picture
START = LEN - PRE - IN 
for i in range(n):
    f = read()
    t = i / FPS
    if t < START:
        dst.stdin.write(f.tobytes())
        continue
    g = t - START
    base = f if g < IN else pre[min(npre - 1, npre - (n - i))]
    # blown in from the right and out to the left
    # the wind: everything moves left and a little down
    sx, sy = 1500 * g * W / 1600, -520 * g * W / 1600
    c = win(cloud, sx * 0.55, sy * 0.55)
    if g < IN:
        k = g / IN
        a = ss(k * 2.35 - 0.72 * (1 - X) - 0.62 * (1 - c))
    else:
        k = (g - IN) / PRE
        a = 1 - ss(k * 2.35 - 0.72 * (1 - X) - 0.62 * c + 0.04)
    env = ss(min(g / 0.35, (IN + PRE - 0.04 - g) / 0.4))
    fl = np.maximum(win(near, sx * 1.5, sy * 1.5) * 0.95, win(far, sx, sy) * 0.8) * env
    body = win(cloud, sx * 0.9 + 300, sy * 0.9 + 200) * 0.75 + c * 0.25
    colour = THIN + (THICK - THIN) * np.maximum(ss(body * 1.25 - 0.1), fl)[..., None]
    a = np.maximum(a, fl)[..., None]
    dst.stdin.write(np.clip(base * (1 - a) + colour * a, 0, 255).astype(np.uint8).tobytes())
dst.stdin.close()
dst.wait()
print('loop closed')
