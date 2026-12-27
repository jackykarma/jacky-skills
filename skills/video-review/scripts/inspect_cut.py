"""Check a rendered cut, collect evidence per version and stage a local release."""

import hashlib
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from fractions import Fraction
from pathlib import Path

CHECKS = (
    "value",
    "facts",
    "rights",
    "dry_voice",
    "voice_in_mix",
    "picture",
    "captions",
    "full_watch",
    "packaging",
    "warnings",
)
CUT = "output/cut.mp4"


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def save(path, value):
    Path(path).write_text(
        json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8"
    )


def need(ok, message):
    if not ok:
        raise ValueError(message)


def digest(path):
    path = Path(path).resolve()
    need(path.is_relative_to(Path.cwd()), "Outside project")
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def fingerprint(plan, release):
    rendered = read("output/render.json")
    media = {"audio/narration.wav", *(s["source"] for s in plan["shots"] + plan.get("tracks", []))}
    required = media | {
        "plan.json",
        "captions.json",
        "output/captions.srt",
        "output/captions.ass",
        CUT,
    }
    need(set(rendered) == required, "Render manifest incomplete. Render again.")
    for path, code in rendered.items():
        need(digest(path) == code, f"Changed since render: {path}")
    extra = [
        "rights.json",
        "publish.md",
        "cover.png",
        "script.md",
        "research.md",
        "brief.md",
        "narration.json",
        "storyboard.md",
    ]
    for name in extra:
        if Path(name).is_file():
            rendered[name] = digest(name)
    if release:
        rights = read("rights.json")
        for name in media | {"cover.png"}:
            item = rights.get(name, {})
            need(
                item.get("status") == "cleared" and item.get("evidence", "").strip(),
                f"Missing usage clearance: {name}",
            )
        need(Path("publish.md").read_text(encoding="utf-8-sig").strip(), "Missing publishing copy")
        need("cover.png" in rendered, "Missing cover.png")
        subprocess.run(
            [
                "ffmpeg",
                "-nostdin",
                "-v",
                "error",
                "-xerror",
                "-i",
                "cover.png",
                "-map",
                "0:v:0",
                "-frames:v",
                "1",
                "-f",
                "null",
                "-",
            ],
            check=True,
        )
    return rendered


def measure(path):
    cmd = ["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-xerror", "-i", path]
    if path == CUT:
        cmd += ["-map", "0:v:0", "-vf", "blackdetect=d=0.45:pix_th=0.04"]
    cmd += [
        "-map",
        "0:a:0",
        "-af",
        "silencedetect=n=-48dB:d=1.2,loudnorm=print_format=json",
        "-f",
        "null",
        "-",
    ]
    res = subprocess.run(
        cmd, stderr=subprocess.PIPE, encoding="utf-8", errors="replace", check=False
    )
    log = res.stderr
    need(res.returncode == 0, log[-1000:])
    stats = json.loads(log[log.rfind("{") : log.rfind("}") + 1])
    level, peak = float(stats["input_i"]), float(stats["input_tp"])
    need(math.isfinite(level) and math.isfinite(peak), f"No measurable signal: {path}")
    notes = re.findall(r"(?:black_start|silence_start|silence_end):[^\r\n]+", log)
    if peak > -1:
        notes.append(f"Check peak: {peak} dBTP")
    return {"lufs": level, "peak_dbtp": peak, "warnings": notes}


def technical(plan):
    info = json.loads(
        subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", CUT])
    )
    video, audio = info["streams"]
    need(video["codec_name"] == "h264" and audio["codec_name"] == "aac", "Check codecs")
    need((video["width"], video["height"]) == (plan["width"], plan["height"]), "Wrong size")
    need(Fraction(video["avg_frame_rate"]) == plan["fps"], "Wrong fps")
    need(int(video["nb_frames"]) == sum(s["frames"] for s in plan["shots"]), "Frame count mismatch")
    seconds = float(video["duration"])
    need(
        abs(float(audio["duration"]) - seconds) < max(0.08, 1 / plan["fps"]), "A/V length mismatch"
    )
    voice, mix = measure("audio/narration.wav"), measure(CUT)
    if abs(mix["lufs"] - plan["target_lufs"]) > 1:
        mix["warnings"].append("Check target loudness")
    return {"seconds": seconds, "dry_voice": voice, "mix": mix}


def main():
    plan = read("plan.json")
    release = sys.argv[1] == "release"
    version = fingerprint(plan, release)
    key = hashlib.sha256(json.dumps(version, sort_keys=True).encode()).hexdigest()[:16]
    review = Path(f"output/review-{key}.json")
    if not release:
        data = technical(plan)
        save("output/technical.json", data)
        if not review.exists():
            save(
                review,
                {
                    "files": version,
                    "reviewer": "",
                    "checks": {k: {"pass": False, "evidence": ""} for k in CHECKS},
                },
            )
        print(json.dumps(data, ensure_ascii=False, indent=2))
        print("Awaiting review:", review)
        return
    need(review.is_file(), "Inspect this version first")
    form = read(review)
    need(form["files"] == version, "Review is stale")
    need(form["reviewer"].strip(), "Missing reviewer")
    for key_name in CHECKS:
        item = form["checks"][key_name]
        need(item["pass"] is True and item["evidence"].strip(), f"Unverified: {key_name}")
    technical(plan)
    output = Path("output") / ("release-" + key)
    need(not output.exists(), f"Already staged: {output}")
    with tempfile.TemporaryDirectory(dir="output") as temp:
        folder = Path(temp) / "package"
        folder.mkdir()
        for src, dst in [
            (CUT, "final.mp4"),
            ("output/captions.srt", "captions.srt"),
            ("cover.png", "cover.png"),
            ("publish.md", "publish.md"),
        ]:
            shutil.copyfile(src, folder / dst)
            need(digest(folder / dst) == version[src], f"Changed during export: {src}")
        folder.rename(output)
    print("Local package only:", output)


if __name__ == "__main__":
    try:
        main()
    except (
        ValueError,
        KeyError,
        TypeError,
        AttributeError,
        OSError,
        subprocess.CalledProcessError,
    ) as exc:
        sys.exit(f"Review: {exc}")
