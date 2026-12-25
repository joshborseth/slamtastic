"""The same packs once more, for browsers that cannot decode Ogg Opus (Safari before 18.4): again.py <out folder> [<pack>...]
Reads the finished packs and writes <out folder>/aac/<pack>.pack, every sound as AAC in .m4a. `pack.py` does this by itself after each pack; it needs nothing but ffmpeg.
AAC puts silence in front, and how much of it is left depends on the decoder. So each pack has one more sound without a name: a tick whose place is known, from which the page learns how much to cut."""
import concurrent.futures as cf, json, math, os, struct, subprocess, sys, tempfile

R, TICK, AHEAD = 48000, 4096, 312
def whole(ogg):
    """An Opus file says how many samples at its start are not part of the sound: 312. Chromium takes them away twice, and with them the crack of every shot.
    So ours say none, and the page cuts them off itself. Only the first page of the file changes: that number, and its checksum."""
    head = bytearray(ogg[:28 + 19]); assert head[26:28] == b'\x01\x13' and head[28:36] == b'OpusHead' and head[38:40] == AHEAD.to_bytes(2, 'little')
    head[38:40] = head[22:24] = head[24:26] = b'\0\0'; crc = 0
    for b in head:
        crc ^= b << 24
        for _ in range(8): crc = (crc << 1 ^ (0x04c11db7 if crc >> 31 else 0)) & 0xffffffff
    head[22:26] = crc.to_bytes(4, 'little'); return bytes(head) + ogg[len(head):]
def run(args, data): return subprocess.run(['ffmpeg', '-v', 'error', *args], input=data, capture_output=True, check=True).stdout
def aac(raw, ch, kbps):
    # An .m4a is only finished when its end is known, so it cannot go through a pipe.
    with tempfile.TemporaryDirectory() as d:
        run(['-f', 'f32le', '-ar', str(R), '-ac', str(ch), '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'aac', '-b:a', f'{kbps}k', '-movflags', '+faststart', '-f', 'ipod', f'{d}/x.m4a'], raw)
        with open(f'{d}/x.m4a', 'rb') as f: return f.read()
def channels(ogg): return ogg[ogg.index(b'OpusHead') + 9]
def other(ogg, secs):
    """Opus sounds as good as AAC does with about half more."""
    ch = channels(ogg); raw = run(['-f', 'ogg', '-i', '-', '-f', 'f32le', '-ar', str(R), '-'], ogg)[AHEAD * 4 * ch:]
    if secs is None: secs = len(raw) / 4 / ch / R
    if abs(len(raw) / 4 / ch - secs * R) > 2: raise SystemExit(f'{len(raw) / 4 / ch} samples, not {secs * R}')
    return aac(raw, ch, max(48 * ch, min(96 * ch, round(len(ogg) * 8 / secs / 1000 * 1.4))))
def tick():
    x = [0.8 * math.exp(-(((i - TICK) / 24) ** 2)) for i in range(2 * TICK)]
    return aac(struct.pack(f'<{len(x)}f', *x), 1, 96)
def again(path):
    with open(path, 'rb') as f: b = f.read()
    head = 4 + int.from_bytes(b[:4], 'little'); index = json.loads(b[4:head]); rows = [(name, row) for name, takes in index.items() for row in (takes if isinstance(takes, list) else takes['pieces'])]
    with cf.ThreadPoolExecutor(8) as ex: data = list(ex.map(lambda x: other(b[head + x[1][0]:head + x[1][0] + x[1][1]], None if len(x[1]) < 3 else x[1][3] + 2 * (x[1][4] if len(x[1]) > 4 else 0)), rows))
    first = tick(); out, at = {'': [[0, len(first), TICK]]}, len(first)
    for (name, row), d in zip(rows, data):
        (out.setdefault(name, []) if isinstance(index[name], list) else out.setdefault(name, {**index[name], 'pieces': []})['pieces']).append([at, len(d), *row[2:]]); at += len(d)
    j = json.dumps(out, separators=(',', ':')).encode(); to = os.path.join(os.path.dirname(path), 'aac', os.path.basename(path)); os.makedirs(os.path.dirname(to), exist_ok=True)
    with open(to, 'wb') as f: f.write(len(j).to_bytes(4, 'little')); f.write(j); f.write(first); [f.write(d) for d in data]
    print(f'aac/{os.path.basename(path)}: {os.path.getsize(to) / 1024:.0f} KB for {len(b) / 1024:.0f} KB')
if __name__ == '__main__':
    out = sys.argv[1]
    for name in sys.argv[2:] or sorted(f[:-5] for f in os.listdir(out) if f.endswith('.pack')): again(os.path.join(out, f'{name}.pack'))
