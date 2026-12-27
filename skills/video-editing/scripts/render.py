"""Frame-accurate visual assembly, voice-first mix and two-pass loudness adjustment."""

import hashlib
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path


def require(test, message):
    if not test:
        raise ValueError(message)


def number(value, low=0, high=86400):
    x = float(value)
    require(low <= x <= high, f"Number outside [{low},{high}]: {value}")
    return x


def media(value):
    path = Path(value)
    require(
        not path.is_absolute() and path.resolve().is_relative_to(Path.cwd()) and path.is_file(),
        f"Missing or external media: {value}",
    )
    return str(path.resolve())


def ff(*args, log=False):
    result = subprocess.run(
        [
            "ffmpeg",
            "-nostdin",
            "-hide_banner",
            "-xerror",
            "-v",
            "info" if log else "error",
            *map(str, args),
        ],
        check=False,
        stderr=subprocess.PIPE,
        encoding="utf-8",
        errors="replace",
    )
    require(not result.returncode, result.stderr[-1800:])
    return result.stderr


def probe(path, stream, field):
    return subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            stream,
            "-show_entries",
            f"stream={field}",
            "-of",
            "default=nw=1:nk=1",
            str(path),
        ],
        text=True,
    ).strip()


def assemble(folder, plan):
    w, h, fps = (plan[k] for k in ("width", "height", "fps"))
    require(
        all(type(n) is int and n > 0 for n in (w, h, fps)) and not (w % 2 or h % 2),
        "Use positive integer fps and even dimensions",
    )
    require(plan["shots"], "No shots")
    files, frames = [], 0
    for i, shot in enumerate(plan["shots"]):
        src = media(shot["source"])
        count = shot["frames"]
        require(type(count) is int and count > 0, f"Shot {i + 1}: invalid frames")
        start = number(shot.get("in", 0))
        still = Path(src).suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
        inputs = ["-loop", 1, "-framerate", fps] if still else ["-ss", start]
        fit = shot.get("fit", "contain")
        require(fit in ("contain", "cover"), f"Shot {i + 1}: invalid fit")
        scale = (
            f"scale={w}:{h}:force_original_aspect_ratio=decrease:force_divisible_by=2,"
            f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2"
            if fit == "contain"
            else f"scale={w}:{h}:force_original_aspect_ratio=increase:force_divisible_by=2,crop={w}:{h}"
        )
        video = folder / f"shot{i}.mp4"
        ff(
            *inputs,
            "-i",
            src,
            "-map",
            "0:v:0",
            "-an",
            "-vf",
            f"fps={fps},{scale},setsar=1,format=yuv420p",
            "-frames:v",
            count,
            "-c:v",
            "libx264",
            "-crf",
            13,
            "-preset",
            "veryfast",
            "-video_track_timescale",
            fps * 1000,
            video,
        )
        actual = probe(video, "v:0", "nb_frames")
        require(str(count) == actual, f"Shot {i + 1} too short: need {count}, got {actual}")
        files.append(f"file '{video.name}'\n")
        frames += count
    (folder / "shots.txt").write_text("".join(files), encoding="ascii")
    return frames


def mix(folder, plan, seconds):
    voice = media("audio/narration.wav")
    length = float(probe(voice, "a:0", "duration"))
    require(0 < length <= seconds + 0.0001, f"Do not cut off narration ({length:.3f}s)")
    if seconds - length > 2:
        print(f"Review tail: {seconds - length:.2f}s after narration")
    inputs = ["-i", voice]
    base = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo"
    filters = [f"[0:a]{base},apad,atrim=duration={seconds}[main]"]
    tags = []
    for i, track in enumerate(plan.get("tracks", []), 1):
        at = number(track.get("at", 0))
        start = number(track.get("in", 0))
        duration = number(track.get("seconds", seconds - at), 0.001)
        require(at + duration <= seconds + 0.0001, f"Track {i} exceeds cut")
        gain = number(track["gain_db"], -100, 20)
        fade = number(track.get("fade", min(0.12, duration / 2)), 0, duration / 2)
        src = media(track["source"])
        available = probe(src, "a:0", "duration")
        require(available, f"Track {i}: missing audio")
        if available != "N/A":
            require(start + duration <= float(available) + 0.01, f"Track {i} too short")
        inputs += ["-ss", start, "-t", duration, "-i", src]
        chain = (
            f"[{i}:a]{base},volume={gain}dB,afade=t=in:d={fade},"
            f"afade=t=out:st={duration - fade}:d={fade},adelay={round(at * 1000)}:all=1,"
            f"apad,atrim=duration={seconds}[t{i}]"
        )
        filters.append(chain)
        tags.append(f"[t{i}]")
    if tags:
        filters += [
            "[main]asplit=2[voice][key]",
            "".join(tags) + f"amix=inputs={len(tags)}:normalize=0[under]",
            "[under][key]sidechaincompress=threshold=0.04:ratio=5:attack=12:release=300[duck]",
            "[voice][duck]amix=inputs=2:duration=first:normalize=0[mix]",
        ]
    else:
        filters.append("[main]anull[mix]")
    path = folder / "mix.wav"
    ff(*inputs, "-filter_complex", ";".join(filters), "-map", "[mix]", "-c:a", "pcm_f32le", path)
    target = number(plan["target_lufs"], -30, -10)
    norm = f"loudnorm=I={target}:TP=-2:LRA=11"
    log = ff("-i", path, "-af", norm + ":print_format=json", "-f", "null", "-", log=True)
    stats = json.loads(log[log.rfind("{") : log.rfind("}") + 1])
    keys = {
        "measured_I": "input_i",
        "measured_TP": "input_tp",
        "measured_LRA": "input_lra",
        "measured_thresh": "input_thresh",
        "offset": "target_offset",
    }
    for param, key in keys.items():
        require(math.isfinite(float(stats[key])), "No measurable audio")
        norm += f":{param}={stats[key]}"
    return norm + ":linear=true"


def render():
    plan = json.loads(Path("plan.json").read_text(encoding="utf-8-sig"))
    require(type(plan["burn"]) is bool, "burn must be boolean")
    inputs = [
        "plan.json",
        "audio/narration.wav",
        "captions.json",
        "output/captions.srt",
        "output/captions.ass",
    ]
    inputs += [s["source"] for s in plan["shots"] + plan.get("tracks", [])]
    hashes = {key: digest(media(key)) for key in inputs}
    with tempfile.TemporaryDirectory(dir="output") as temp:
        folder = Path(temp)
        frames = assemble(folder, plan)
        seconds = frames / plan["fps"]
        norm = mix(folder, plan, seconds)
        vf = f"setpts=N/({plan['fps']}*TB)"
        if plan["burn"]:
            vf += ",ass=output/captions.ass"
        target = folder / "cut.mp4"
        log = ff(
            "-f",
            "concat",
            "-safe",
            1,
            "-i",
            folder / "shots.txt",
            "-i",
            folder / "mix.wav",
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
            "-vf",
            vf,
            "-r",
            plan["fps"],
            "-af",
            norm,
            "-ar",
            48000,
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            16,
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-movflags",
            "+faststart",
            target,
            log=True,
        )
        require(
            "Glyph 0x" not in log or "failed to find any fallback" not in log,
            "Missing subtitle glyph",
        )
        require(probe(target, "v:0", "nb_frames") == str(frames), "Frame count changed in export")
        target.replace("output/cut.mp4")
    hashes["output/cut.mp4"] = digest("output/cut.mp4")
    Path("output/render.json").write_text(
        json.dumps(hashes, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"output/cut.mp4: {frames} frames, {seconds:.3f}s. Review required.")


def digest(path):
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


if __name__ == "__main__":
    try:
        render()
    except (OSError, subprocess.CalledProcessError, ValueError, KeyError, TypeError) as exc:
        sys.exit(f"Render: {exc}")
