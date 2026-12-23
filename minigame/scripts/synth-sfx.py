#!/usr/bin/env python3
"""Generate the bundled mini-game SFX pack. 32 kHz / mono / 16-bit PCM."""
import math
import random
import struct
import wave
from pathlib import Path

SR = 32000
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'effects'


def write_wav(name: str, samples: list[float]) -> None:
    # Fade the last 8 ms of the final mix, including sweeps without a release.
    fade = min(len(samples), round(0.008 * SR))
    for i in range(fade):
        samples[-1 - i] *= 0.5 - 0.5 * math.cos(math.pi * i / fade)
    peak = max(1e-9, max(abs(x) for x in samples))
    gain = 0.82 / peak
    data = b''.join(struct.pack('<h', int(max(-1, min(1, x * gain)) * 32767)) for x in samples)
    path = OUT / f'{name}.wav'
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data)
    print(f'wrote {path.name}: {len(samples) / SR:.2f}s')


def env(n: int, attack=0.006, decay=5.0, release=0.02) -> list[float]:
    a = max(1, int(attack * SR))
    r = max(1, int(release * SR))
    out = []
    for i in range(n):
        t = i / SR
        e = min(1.0, i / a)
        if i > n - r:
            e *= max(0.0, (n - i) / r)
        e *= math.exp(-decay * t)
        out.append(e)
    return out


def tone(freq: float, dur: float, decay=5.0, attack=0.006, harmonic=0.25, phase=0.0) -> list[float]:
    n = int(dur * SR)
    e = env(n, attack, decay)
    out = []
    for i in range(n):
        t = i / SR
        v = math.sin(2 * math.pi * freq * t + phase)
        v += harmonic * math.sin(2 * math.pi * freq * 2.0 * t + phase)
        out.append(v * e[i])
    return out


def mix(layers: list[tuple[float, list[float]]], dur: float) -> list[float]:
    n = int(dur * SR)
    out = [0.0] * n
    for offset, samples in layers:
        start = int(offset * SR)
        for i, v in enumerate(samples):
            j = start + i
            if 0 <= j < n:
                out[j] += v
    return out


def silence(dur: float) -> list[float]:
    return [0.0] * int(dur * SR)


def tap() -> list[float]:
    n = int(0.075 * SR)
    e = env(n, 0.002, 18, 0.015)
    out = []
    for i in range(n):
        t = i / SR
        v = 0.7 * math.sin(2 * math.pi * 520 * t) + 0.3 * math.sin(2 * math.pi * 1040 * t)
        out.append(v * e[i])
    return out


def coin(index: int) -> list[float]:
    freqs = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0]
    f = freqs[index % len(freqs)]
    return tone(f, 0.16, decay=8.5, attack=0.003, harmonic=0.32)


def find() -> list[float]:
    return mix([
        (0.0, tone(987.77, 0.32, decay=6.5, attack=0.004, harmonic=0.2)),
        (0.075, tone(1318.5, 0.30, decay=6.0, attack=0.004, harmonic=0.25)),
        (0.15, tone(1975.5, 0.26, decay=7.5, attack=0.004, harmonic=0.12)),
    ], 0.46)


def launch() -> list[float]:
    dur = 0.62
    n = int(dur * SR)
    out = []
    for i in range(n):
        t = i / SR
        u = i / max(1, n - 1)
        f = 180 + 620 * (u ** 1.6)
        e = min(1.0, i / (0.06 * SR)) * math.exp(-2.8 * t)
        if i > n - int(0.08 * SR):
            e *= (n - i) / (0.08 * SR)
        v = 0.62 * math.sin(2 * math.pi * f * t) + 0.18 * math.sin(2 * math.pi * f * 2 * t)
        out.append(v * e)
    return mix([(0.0, out), (0.28, tone(1568.0, 0.24, decay=8.0, attack=0.005, harmonic=0.15))], dur + 0.08)


def charge() -> list[float]:
    dur = 0.52
    n = int(dur * SR)
    out = []
    for i in range(n):
        t = i / SR
        u = i / max(1, n - 1)
        f = 240 + 500 * (u ** 2)
        e = min(1.0, i / (0.025 * SR)) * math.exp(-1.8 * t)
        out.append((0.7 * math.sin(2 * math.pi * f * t) + 0.2 * math.sin(2 * math.pi * f * 1.5 * t)) * e)
    return out


def crash() -> list[float]:
    dur = 0.36
    n = int(dur * SR)
    rng = random.Random(7)
    out = []
    lp = 0.0
    for i in range(n):
        t = i / SR
        u = i / max(1, n - 1)
        noise = rng.uniform(-1, 1)
        lp = lp * 0.82 + noise * 0.18
        e = min(1.0, i / (0.006 * SR)) * math.exp(-9.0 * t)
        thud = math.sin(2 * math.pi * (105 - 45 * u) * t) * math.exp(-13 * t)
        out.append((0.75 * thud + 0.35 * lp * (1 - u)) * e)
    return out


def clear() -> list[float]:
    notes = [(0.0, 523.25), (0.11, 659.25), (0.22, 783.99), (0.34, 1046.5)]
    layers = [(t, tone(f, 0.46, decay=5.5, attack=0.004, harmonic=0.22)) for t, f in notes]
    layers.append((0.34, tone(1568.0, 0.42, decay=7.0, attack=0.004, harmonic=0.1)))
    return mix(layers, 0.86)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    write_wav('tap', tap())
    for i in range(5):
        write_wav('coin' if i == 0 else f'coin{i + 1}', coin(i))
    write_wav('launch', launch())
    write_wav('find', find())
    write_wav('charge', charge())
    write_wav('crash', crash())
    write_wav('clear', clear())


if __name__ == '__main__':
    main()
