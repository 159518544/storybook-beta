#!/usr/bin/env python3
"""Phase 05.1 音響素材生成（オリジナル仮BGM/SEの自前合成）。

権利不明の音源は使わず、コードで定義した旋律・和声を合成する。
BGMはループ継ぎ目対策として、音の減衰・残響をバッファ末尾から
先頭へ回り込ませて加算する（wrap-add）。出力は assets/audio/ 配下の
MP3（ffmpeg があれば使用。無ければ WAV のまま出力して警告）。
再実行可能・決定的（乱数は固定シード）。
"""
import math
import os
import shutil
import struct
import subprocess
import sys
import wave

import numpy as np

SR = 22050
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_BGM = os.path.join(ROOT, "assets", "audio", "bgm")
OUT_SE = os.path.join(ROOT, "assets", "audio", "se")
rng = np.random.default_rng(20261221)


def midi_freq(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def add_wrap(buf, sig, start):
    """sig を start サンプル位置へ、末尾を超えた分は先頭へ回して加算。"""
    n = len(buf)
    if len(sig) == 0:
        return
    idx = (start + np.arange(len(sig))) % n
    if buf.ndim == 1:
        np.add.at(buf, idx, sig)
    else:
        for ch in range(buf.shape[1]):
            np.add.at(buf[:, ch], idx, sig if sig.ndim == 1 else sig[:, ch])


def tone(freq, dur, kind="musicbox", vel=1.0):
    t = np.arange(int(SR * dur)) / SR
    if kind == "musicbox":  # オルゴール: 高次倍音が速く減衰
        env = np.exp(-t * 6.0)
        s = (np.sin(2 * np.pi * freq * t)
             + 0.45 * np.sin(2 * np.pi * freq * 2 * t) * np.exp(-t * 10)
             + 0.18 * np.sin(2 * np.pi * freq * 3.98 * t) * np.exp(-t * 16))
        return s * env * vel
    if kind == "piano":
        env = np.exp(-t * 3.2) * (1 - np.exp(-t * 220))
        s = (np.sin(2 * np.pi * freq * t)
             + 0.5 * np.sin(2 * np.pi * freq * 2 * t) * np.exp(-t * 5)
             + 0.22 * np.sin(2 * np.pi * freq * 3 * t) * np.exp(-t * 8)
             + 0.08 * np.sin(2 * np.pi * freq * 4.2 * t) * np.exp(-t * 12))
        return s * env * vel
    if kind == "pad":
        attack = np.minimum(1, t / max(dur * 0.35, 0.01))
        release = np.minimum(1, (dur - t) / max(dur * 0.35, 0.01))
        env = attack * release
        s = (np.sin(2 * np.pi * freq * t)
             + 0.6 * np.sin(2 * np.pi * freq * 1.003 * t)
             + 0.3 * np.sin(2 * np.pi * freq * 2 * t))
        return s * env * vel * 0.5
    if kind == "bass":
        env = np.exp(-t * 2.4) * (1 - np.exp(-t * 160))
        s = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 2 * t)
        return s * env * vel
    if kind == "pluck":
        env = np.exp(-t * 7.0)
        s = (np.sin(2 * np.pi * freq * t)
             + 0.6 * np.sin(2 * np.pi * freq * 2 * t)
             + 0.3 * np.sin(2 * np.pi * freq * 3 * t))
        return s * env * vel
    if kind == "bell":
        env = np.exp(-t * 2.2)
        s = (np.sin(2 * np.pi * freq * t)
             + 0.5 * np.sin(2 * np.pi * freq * 2.76 * t) * np.exp(-t * 4)
             + 0.25 * np.sin(2 * np.pi * freq * 5.4 * t) * np.exp(-t * 7))
        return s * env * vel
    if kind == "string":
        attack = np.minimum(1, t / 0.18)
        release = np.minimum(1, (dur - t) / 0.25)
        vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t)
        phase = 2 * np.pi * freq * np.cumsum(vib) / SR
        s = np.sin(phase) + 0.4 * np.sin(2 * phase) + 0.15 * np.sin(3 * phase)
        return s * attack * release * vel * 0.7
    raise ValueError(kind)


def noise(dur, vel=1.0, lp=0.2):
    x = rng.standard_normal(int(SR * dur))
    # 簡易ローパス
    y = np.zeros_like(x)
    a = lp
    acc = 0.0
    for i, v in enumerate(x):
        acc += a * (v - acc)
        y[i] = acc
    return y / (np.max(np.abs(y)) + 1e-9) * vel


# コード: (ルートmidi, 種別) 種別は半音オフセット列
CHORDS = {
    "maj": [0, 4, 7], "min": [0, 3, 7], "maj7": [0, 4, 7, 11],
    "min7": [0, 3, 7, 10], "dom7": [0, 4, 7, 10], "dim": [0, 3, 6],
    "sus4": [0, 5, 7], "add9": [0, 4, 7, 14],
}

# 旋律パターン: 小節内16ステップ、値はコードトーン番号+オクターブ(12) or None。
# コードの構成音を基準に拾うため、進行が変わっても破綻しにくい。
MELODIES = {
    "gentle": [7, None, 4, None, 2, None, 4, None, 7, None, 9, None, 7, None, 4, None],
    "gentle2": [4, None, None, 7, None, None, 9, None, 7, None, 4, None, 2, None, None, None],
    "march": [0, None, 4, None, 7, None, 4, None, 0, None, 4, None, 7, None, 9, None],
    "march2": [7, 7, None, 4, 7, None, 9, None, 7, None, 4, None, 2, None, 0, None],
    "dark": [7, None, None, 6, None, None, 7, None, 3, None, None, None, 2, None, None, None],
    "sad": [7, None, None, None, 4, None, 2, None, 0, None, None, None, 2, None, None, None],
    "tense": [0, None, 0, 1, None, 0, None, 6, 0, None, 0, 1, None, 7, None, None],
    "fanfare": [0, None, 4, None, 7, None, None, 12, None, None, 9, None, 7, None, None, None],
    "sparse": [12, None, None, None, None, None, 7, None, None, None, 9, None, None, None, None, None],
}


def render_bgm(cfg):
    bpm = cfg["bpm"]
    beat = 60.0 / bpm
    bars = cfg["bars"]
    total = int(SR * beat * 4 * bars)
    buf = np.zeros((total, 2))
    prog = cfg["prog"]  # [(root, kind), ...] 1小節ごと（繰り返し）
    mel = cfg.get("melody", [])
    inst = cfg.get("inst", "musicbox")
    for bar in range(bars):
        root, kind = prog[bar % len(prog)]
        tones = [root + o for o in CHORDS[kind]]
        bar_start = int(SR * beat * 4 * bar)
        # パッド
        if cfg.get("pad", True):
            for i, m in enumerate(tones):
                sig = tone(midi_freq(m + 12), beat * 4.2, "pad", cfg.get("pad_vel", 0.16))
                pan = 0.35 + 0.3 * (i / max(len(tones) - 1, 1))
                stereo = np.stack([sig * (1 - pan * 0.5), sig * (0.5 + pan * 0.5)], axis=1)
                add_wrap(buf, stereo, bar_start)
        # ベース（1拍目と3拍目）
        if cfg.get("bass", True):
            for b in ([0, 2] if cfg.get("bass2", True) else [0]):
                sig = tone(midi_freq(root - 12), beat * 1.8, "bass", cfg.get("bass_vel", 0.34))
                add_wrap(buf, sig, bar_start + int(SR * beat * b))
        # アルペジオ
        if cfg.get("arp"):
            steps = cfg["arp"]
            for s in range(16):
                if steps[s % len(steps)] is None:
                    continue
                m = tones[steps[s % len(steps)] % len(tones)] + 24
                sig = tone(midi_freq(m), beat * 0.9, cfg.get("arp_inst", "musicbox"),
                           cfg.get("arp_vel", 0.16))
                pan = 0.3 + 0.4 * ((s % 4) / 3)
                stereo = np.stack([sig * (1 - pan * 0.4), sig * (0.6 + pan * 0.4)], axis=1)
                add_wrap(buf, stereo, bar_start + int(SR * beat * s / 4))
        # 旋律（2小節で1パターン交替）
        if mel:
            pat = MELODIES[mel[bar % len(mel)]]
            scale = tones + [tones[0] + 12]
            for s, v in enumerate(pat):
                if v is None:
                    continue
                # v は半音オフセットとして扱い、コードルート+12基準
                m = root + 24 + v
                sig = tone(midi_freq(m), beat * cfg.get("mel_dur", 1.6), inst,
                           cfg.get("mel_vel", 0.34))
                add_wrap(buf, sig, bar_start + int(SR * beat * s / 4))
        # 時計音（駅）
        if cfg.get("tick"):
            for b in range(4):
                sig = tone(2100 if b % 2 == 0 else 1700, 0.05, "bell", 0.10)
                add_wrap(buf, sig, bar_start + int(SR * beat * b))
        # 打楽器風（戦闘）: 低い太鼓＋木魚
        if cfg.get("drums"):
            for s in range(16):
                if s % 4 == 0:
                    sig = tone(72, 0.22, "bass", 0.5)
                    add_wrap(buf, sig, bar_start + int(SR * beat * s / 4))
                if s % 8 == 4:
                    sig = noise(0.09, 0.16, 0.5)
                    add_wrap(buf, sig, bar_start + int(SR * beat * s / 4))
                if cfg.get("drums") == 2 and s % 2 == 1:
                    sig = tone(1500, 0.04, "bell", 0.05)
                    add_wrap(buf, sig, bar_start + int(SR * beat * s / 4))
    # 残響（回り込み加算でループ継ぎ目を消す）
    wet = np.zeros_like(buf)
    for delay_ms, gain in [(190, 0.22), (370, 0.14), (610, 0.08)]:
        d = int(SR * delay_ms / 1000)
        wet += np.roll(buf, d, axis=0) * gain
    buf = buf + wet
    peak = np.max(np.abs(buf)) + 1e-9
    buf = buf / peak * cfg.get("gain", 0.72)
    return buf


BGM = {
    # C major 系の幻想オルゴール
    "bgm_title": dict(bpm=66, bars=8, inst="musicbox", mel_vel=0.36,
                      prog=[(60, "maj7"), (57, "min7"), (53, "maj7"), (55, "sus4")],
                      melody=["gentle", "gentle2"], arp=[0, None, 1, None, 2, None, 1, None],
                      pad_vel=0.12, bass_vel=0.22),
    # ピアノ＋時計音
    "bgm_station": dict(bpm=72, bars=8, inst="piano", mel_vel=0.34, tick=True,
                        prog=[(62, "min7"), (58, "maj7"), (60, "maj7"), (57, "dom7")],
                        melody=["gentle2", "gentle"], pad_vel=0.13, bass_vel=0.26),
    "bgm_facility": dict(bpm=60, bars=8, inst="piano", mel_vel=0.30,
                         prog=[(53, "maj7"), (60, "maj7"), (57, "min7"), (55, "min7")],
                         melody=["sparse", "gentle2"], arp=[0, None, None, 2, None, None, 1, None],
                         arp_inst="piano", pad_vel=0.14, bass_vel=0.2),
    # 神秘的な宇宙旅行: 広いパッド＋ベル
    "bgm_train": dict(bpm=54, bars=8, inst="bell", mel_vel=0.26, mel_dur=3.2,
                      prog=[(57, "min7"), (53, "maj7"), (48, "maj7"), (55, "sus4")],
                      melody=["sparse", "gentle2"], arp=[0, None, None, None, 2, None, None, 1],
                      arp_inst="bell", arp_vel=0.12, pad_vel=0.2, bass_vel=0.24, bass2=False),
    "bgm_map_toy": dict(bpm=96, bars=16, inst="pluck", mel_vel=0.32,
                        prog=[(60, "maj"), (57, "min"), (53, "maj"), (55, "maj")],
                        melody=["march", "march2"], arp=[0, 1, 2, 1], arp_inst="pluck",
                        arp_vel=0.1, pad_vel=0.1, bass_vel=0.3),
    "bgm_battle_toy": dict(bpm=132, bars=16, inst="pluck", mel_vel=0.34, drums=1,
                           prog=[(62, "min"), (58, "maj"), (60, "maj"), (57, "dom7")],
                           melody=["march2", "march"], arp=[0, 1, 2, 1], arp_inst="musicbox",
                           arp_vel=0.12, pad_vel=0.08, bass_vel=0.36),
    "bgm_elite_toy": dict(bpm=112, bars=16, inst="string", mel_vel=0.34, drums=1,
                          prog=[(62, "min"), (62, "min"), (58, "maj7"), (57, "dom7")],
                          melody=["dark", "tense"], arp=[0, None, 2, None, 1, None, 2, None],
                          arp_inst="pluck", arp_vel=0.1, pad_vel=0.12, bass_vel=0.38),
    "bgm_boss_toy": dict(bpm=63, bars=8, inst="string", mel_vel=0.38, mel_dur=2.6,
                         prog=[(57, "min"), (53, "maj7"), (60, "maj"), (52, "dom7")],
                         melody=["sad", "gentle2"], arp=[0, None, None, 1, None, None, 2, None],
                         arp_inst="musicbox", arp_vel=0.13, pad_vel=0.16, bass_vel=0.3),
    "bgm_awaken_toy": dict(bpm=126, bars=16, inst="string", mel_vel=0.38, drums=2,
                           prog=[(57, "min"), (56, "dim"), (53, "maj"), (52, "dom7")],
                           melody=["tense", "dark"], arp=[0, 1, 2, 1, 0, 1, 2, 3],
                           arp_inst="piano", arp_vel=0.13, pad_vel=0.1, bass_vel=0.42),
    "bgm_victory": dict(bpm=100, bars=4, inst="musicbox", mel_vel=0.4,
                        prog=[(60, "maj"), (53, "maj"), (60, "maj"), (55, "dom7")],
                        melody=["fanfare", "gentle"], arp=[0, 1, 2, 1], arp_vel=0.14,
                        pad_vel=0.12, bass_vel=0.3),
    "bgm_defeat": dict(bpm=52, bars=6, inst="piano", mel_vel=0.32, mel_dur=3.0,
                       prog=[(57, "min"), (53, "maj7"), (52, "min7")],
                       melody=["sad", "sparse"], pad_vel=0.15, bass_vel=0.22, bass2=False),
}


def sweep(f0, f1, dur, vel=0.4, kind="sine"):
    t = np.arange(int(SR * dur)) / SR
    freq = f0 * (f1 / f0) ** (t / dur)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    env = np.sin(np.pi * np.minimum(t / dur, 1)) ** 1.5
    s = np.sin(phase)
    if kind == "rich":
        s = s + 0.4 * np.sin(2 * phase) + 0.15 * np.sin(3 * phase)
    return s * env * vel


def seq(notes, step=0.09, kind="musicbox", vel=0.4, dur=0.5):
    total = int(SR * (step * len(notes) + dur))
    buf = np.zeros(total)
    for i, m in enumerate(notes):
        if m is None:
            continue
        sig = tone(midi_freq(m), dur, kind, vel)
        start = int(SR * step * i)
        end = min(total, start + len(sig))
        buf[start:end] += sig[:end - start]
    return buf


def mix(*sigs):
    n = max(len(s) for s in sigs)
    buf = np.zeros(n)
    for s in sigs:
        buf[:len(s)] += s
    return buf


def delayed(sig, sec):
    return np.concatenate([np.zeros(int(SR * sec)), sig])


def render_se():
    se = {}
    # UI系
    se["se_select"] = tone(midi_freq(88), 0.18, "musicbox", 0.32)
    se["se_confirm"] = seq([76, 83], 0.07, "musicbox", 0.4, 0.45)
    se["se_cancel"] = seq([71, 64], 0.08, "piano", 0.34, 0.4)
    se["se_facility_enter"] = mix(seq([72, 76, 79], 0.1, "bell", 0.3, 0.9),
                                  delayed(noise(0.35, 0.05, 0.08), 0.02))
    se["se_book_open"] = mix(noise(0.45, 0.22, 0.06),
                             delayed(tone(midi_freq(65), 0.6, "pad", 0.5), 0.15))
    # ページめくり: ノイズの帯域が上がって下がる
    pg = noise(0.32, 1.0, 0.35)
    t = np.arange(len(pg)) / SR
    se["se_page_turn"] = pg * np.sin(np.pi * t / 0.32) ** 2 * 0.3
    se["se_ticket"] = mix(seq([84, 88, 91], 0.06, "bell", 0.3, 0.7),
                          noise(0.12, 0.12, 0.6))
    # 戦闘系
    se["se_draw"] = mix(noise(0.16, 0.2, 0.25), sweep(900, 1600, 0.14, 0.08))
    se["se_card_play"] = mix(noise(0.2, 0.24, 0.2), tone(midi_freq(72), 0.35, "pluck", 0.3))
    se["se_summon"] = mix(sweep(500, 1400, 0.35, 0.2, "rich"),
                          delayed(seq([79, 84], 0.08, "bell", 0.26, 0.8), 0.18))
    se["se_attack"] = mix(sweep(1400, 300, 0.18, 0.34, "rich"), noise(0.14, 0.2, 0.4))
    se["se_damage"] = mix(tone(110, 0.28, "bass", 0.55), noise(0.18, 0.3, 0.3))
    se["se_guard"] = mix(tone(midi_freq(67), 0.5, "bell", 0.34),
                         tone(midi_freq(74), 0.5, "bell", 0.2))
    se["se_destroy"] = mix(sweep(900, 120, 0.55, 0.3, "rich"), noise(0.5, 0.26, 0.12))
    se["se_heal"] = seq([76, 79, 83, 88], 0.09, "bell", 0.28, 0.9)
    se["se_buff"] = mix(sweep(600, 1500, 0.4, 0.22, "rich"),
                        delayed(seq([84, 88], 0.07, "musicbox", 0.3, 0.6), 0.22))
    se["se_magic"] = mix(sweep(1800, 700, 0.45, 0.2, "rich"),
                         seq([91, 88, 84, 79], 0.07, "musicbox", 0.26, 0.7))
    se["se_fusion"] = mix(seq([64, 67, 71, 76], 0.09, "pluck", 0.34, 0.6),
                          delayed(tone(98, 0.5, "bass", 0.5), 0.3),
                          delayed(seq([76, 79, 84], 0.06, "bell", 0.3, 0.9), 0.36))
    se["se_awaken"] = mix(tone(65, 1.4, "bass", 0.6),
                          seq([69, 68, 69, 76], 0.22, "string", 0.4, 1.2),
                          delayed(noise(0.8, 0.1, 0.05), 0.1))
    se["se_turn_end"] = seq([72, 67], 0.1, "piano", 0.32, 0.55)
    # 育成・報酬系
    se["se_card_get"] = seq([79, 84, 88], 0.08, "musicbox", 0.38, 0.8)
    se["se_upgrade"] = mix(seq([72, 76, 79, 84, 88], 0.07, "bell", 0.3, 1.0),
                           delayed(noise(0.4, 0.06, 0.3), 0.1))
    se["se_leader_levelup"] = mix(seq([72, 76, 79, 84], 0.11, "string", 0.36, 1.1),
                                  delayed(seq([84, 88, 91], 0.08, "bell", 0.3, 1.0), 0.44))
    se["se_chest"] = mix(noise(0.25, 0.2, 0.1), tone(90, 0.3, "bass", 0.4),
                         delayed(seq([76, 79, 84, 88], 0.08, "musicbox", 0.36, 0.9), 0.22))
    se["se_summon_gacha"] = mix(sweep(700, 2100, 0.6, 0.18, "rich"),
                                delayed(seq([84, 88, 91, 96], 0.09, "bell", 0.3, 1.0), 0.45))
    se["se_get_sr"] = mix(seq([79, 84, 88, 91, 96], 0.08, "bell", 0.34, 1.2),
                          delayed(noise(0.6, 0.05, 0.4), 0.15))
    se["se_get_ur"] = mix(seq([72, 79, 84, 88, 91, 96, 103], 0.1, "bell", 0.36, 1.6),
                          delayed(seq([84, 88, 91], 0.12, "string", 0.3, 1.4), 0.5),
                          delayed(noise(0.9, 0.06, 0.35), 0.2))
    return se


def write_wav(path, buf):
    if buf.ndim == 1:
        buf = buf[:, None]
    peak = np.max(np.abs(buf)) + 1e-9
    if peak > 0.95:
        buf = buf / peak * 0.95
    pcm = (np.clip(buf, -1, 1) * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(buf.shape[1])
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def convert(wav_path, mp3_path, bitrate):
    if not shutil.which("ffmpeg"):
        return False
    r = subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", wav_path,
         "-codec:a", "libmp3lame", "-b:a", bitrate, mp3_path],
        capture_output=True, text=True)
    return r.returncode == 0


def main():
    os.makedirs(OUT_BGM, exist_ok=True)
    os.makedirs(OUT_SE, exist_ok=True)
    total = 0
    for name, cfg in BGM.items():
        buf = render_bgm(cfg)
        wav = os.path.join(OUT_BGM, name + ".wav")
        mp3 = os.path.join(OUT_BGM, name + ".mp3")
        write_wav(wav, buf)
        if convert(wav, mp3, "64k"):
            os.remove(wav)
            size = os.path.getsize(mp3)
        else:
            size = os.path.getsize(wav)
            print(f"warn: ffmpeg変換失敗 {name}（WAVのまま）", file=sys.stderr)
        total += size
        print(f"{name}: {len(buf)/SR:.1f}s {size/1024:.0f}KB")
    for name, buf in render_se().items():
        wav = os.path.join(OUT_SE, name + ".wav")
        mp3 = os.path.join(OUT_SE, name + ".mp3")
        write_wav(wav, buf)
        if convert(wav, mp3, "48k"):
            os.remove(wav)
            size = os.path.getsize(mp3)
        else:
            size = os.path.getsize(wav)
        total += size
        print(f"{name}: {len(buf)/SR:.2f}s {size/1024:.0f}KB")
    print(f"total: {total/1024/1024:.2f}MB")


if __name__ == "__main__":
    main()
