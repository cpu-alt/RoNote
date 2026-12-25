"""
Compose des musiques pour « Mon année » avec ACE-Step 1.5 (licence MIT, en local dans ComfyUI, rien n'est envoyé).

    python tools/wrapped-music.py <dossier de sortie> [port de ComfyUI]      compose tous les morceaux de TRACKS
    python tools/wrapped-music.py garder 1=a.flac 2=b.flac 3=c.flac          range les trois choisis

Modèles attendus : acestep_v1.5_turbo, qwen_0.6b_ace15, qwen_4b_ace15, ace_1.5_vae (Comfy-Org/ace_step_1.5_ComfyUI_files).
Un morceau gardé va dans src/assets/wrapped/ (Opus, 96 kb/s) : même niveau sonore pour tous, et l'intro est coupée pour
que la musique éclate à la fin de la première scène (5,5 s).
"""
import json, re, subprocess, sys, time, urllib.request
from pathlib import Path

SECS = 104
INST = "[Intro]\n[Build Up]\n[Drop]\n[Instrumental]\n[Breakdown]\n[Build Up]\n[Drop]\n[Outro]"
BASE = "instrumental, no vocals, professional studio production, clean mix, punchy drums, wide stereo, modern"
TRACKS = [  # nom, style, tempo, tonalité
    ("house", "uplifting future house, plucky synth chords, deep groovy bassline, sidechain pump, crisp claps, catchy melodic hook, energetic, confident", 124, "F minor"),
    ("garage", "uk garage, 2-step shuffled drums, warm organ chords, chopped textures, rolling sub bass, stylish, late night, bouncy", 132, "A minor"),
    ("trap", "melodic trap beat, hard 808 bass, crisp hi-hat rolls, bright bell melody, cinematic pads, triumphant, victory", 144, "C minor"),
    ("funk", "nu-disco funk, slap bass, rhythm guitar licks, tight live drums, glossy synth stabs, feel good, celebration", 116, "G major"),
    ("phonk", "clean melodic phonk, cowbell melody, driving kick, saturated 808, dark confident energy, polished", 130, "D minor"),
    ("hyper", "melodic electronic pop, bright supersaw chords, bouncy kick, sparkling arpeggio, euphoric drop, nostalgic video game feeling", 150, "E major"),
]

def main():
    out, port = Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else "8188"
    out.mkdir(parents=True, exist_ok=True)
    url = f"http://127.0.0.1:{port}"
    post = lambda p, d: json.load(urllib.request.urlopen(urllib.request.Request(url + p, json.dumps(d).encode(), {"Content-Type": "application/json"})))
    get = lambda p: urllib.request.urlopen(url + p).read()
    jobs = {}
    for name, style, bpm, key in TRACKS:
        for seed in (11, 27):
            g = {
                "1": {"class_type": "UNETLoader", "inputs": {"unet_name": "acestep_v1.5_turbo.safetensors", "weight_dtype": "default"}},
                "2": {"class_type": "DualCLIPLoader", "inputs": {"clip_name1": "qwen_0.6b_ace15.safetensors", "clip_name2": "qwen_4b_ace15.safetensors", "type": "ace", "device": "default"}},
                "3": {"class_type": "VAELoader", "inputs": {"vae_name": "ace_1.5_vae.safetensors"}},
                "4": {"class_type": "ModelSamplingAuraFlow", "inputs": {"model": ["1", 0], "shift": 3}},
                "5": {"class_type": "TextEncodeAceStepAudio1.5", "inputs": {"clip": ["2", 0], "tags": f"{style}, {BASE}", "lyrics": INST, "seed": seed, "bpm": bpm, "duration": SECS,
                      "timesignature": "4", "language": "en", "keyscale": key, "generate_audio_codes": True, "cfg_scale": 2.0, "temperature": 0.85, "top_p": 0.9, "top_k": 0, "min_p": 0.0}},
                "6": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["5", 0]}},
                "7": {"class_type": "EmptyAceStep1.5LatentAudio", "inputs": {"seconds": SECS, "batch_size": 1}},
                "8": {"class_type": "KSampler", "inputs": {"model": ["4", 0], "positive": ["5", 0], "negative": ["6", 0], "latent_image": ["7", 0], "seed": seed, "steps": 8, "cfg": 1, "sampler_name": "euler", "scheduler": "simple", "denoise": 1}},
                "9": {"class_type": "VAEDecodeAudio", "inputs": {"samples": ["8", 0], "vae": ["3", 0]}},
                "10": {"class_type": "SaveAudio", "inputs": {"audio": ["9", 0], "filename_prefix": f"wrapped/{name}-{seed}"}},
            }
            jobs[post("/prompt", {"prompt": g})["prompt_id"]] = f"{name}-{seed}"
    while jobs:
        time.sleep(3)
        for pid in list(jobs):
            h = json.loads(get(f"/history/{pid}")).get(pid)
            if not h:
                continue
            name = jobs.pop(pid)
            files = [f for o in h["outputs"].values() for f in o.get("audio", [])]
            if not files:
                print("ÉCHEC", name, str(h.get("status"))[-600:], flush=True)
                continue
            f = files[0]
            (out / f"{name}.flac").write_bytes(get(f"/view?filename={f['filename']}&subfolder={f['subfolder']}&type={f['type']}"))
            print("fait", name, flush=True)

def drop(src):
    """Le moment où les basses arrivent pour de bon, en secondes."""
    import numpy as np
    sr, hop = 4000, 200
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-af", "lowpass=f=150", "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32)
    e = np.sqrt((x[:len(x) // hop * hop].reshape(-1, hop) ** 2).mean(1))
    loud = np.convolve(e, np.ones(20) / 20, "valid") > 0.5 * np.percentile(e, 70)      # une seconde entière au-dessus
    return next((i for i in range(len(loud) - 60) if loud[i:i + 60].mean() > 0.95), 0) * hop / sr


def keep(n, src):
    out = Path(__file__).parent.parent / "src/assets/wrapped"
    out.mkdir(parents=True, exist_ok=True)
    at = drop(src)
    start = max(0, at - 5.5)
    log = subprocess.run(["ffmpeg", "-hide_banner", "-ss", str(start), "-i", src, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    gain = -15 - float(re.findall(r"I:\s+(-?[\d.]+) LUFS", log)[-1])
    # Le silence de la fin s'en va (deux fois à l'envers), sinon la boucle laisse un trou.
    fx = f"afade=t=in:d=0.25,volume={gain:.2f}dB,alimiter=limit=0.89:level=0,areverse,silenceremove=start_periods=1:start_threshold=-42dB,afade=t=in:d=0.8,areverse"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(start), "-i", src, "-af", fx, "-map_metadata", "-1", "-c:a", "libopus", "-b:a", "96k", out / f"{n}.ogg"], check=True)
    print(f"{n} : {src}, éclate à {at:.1f} s, coupé de {start:.1f} s, gain {gain:.1f} dB, {(out / f'{n}.ogg').stat().st_size // 1024} Ko")


if sys.argv[1:2] == ["garder"]:
    for pair in sys.argv[2:]:
        keep(*pair.split("=", 1))
else:
    main()
