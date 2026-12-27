"""Project coordinator. Each production step is owned by its sibling skill."""

import argparse
import importlib.util
import os
import shutil
import subprocess
import sys
from pathlib import Path

SKILLS = Path(__file__).resolve().parents[2]
STEPS = {
    "prepare": ("audio", "voice.py"),
    "join": ("audio", "voice.py"),
    "listen": ("audio", "listen.py"),
    "transcribe": ("subtitles", "captions.py"),
    "captions": ("subtitles", "captions.py"),
    "render": ("editing", "render.py"),
    "inspect": ("review", "inspect_cut.py"),
    "release": ("review", "inspect_cut.py"),
    "report": ("analytics", "earnings.py"),
}


def initialize(root):
    root.mkdir(parents=True, exist_ok=False)
    for folder in ["assets", "audio", "source", "output"]:
        (root / folder).mkdir()
    for source in (SKILLS / "video-creation" / "assets" / "project").iterdir():
        shutil.copyfile(source, root / source.name)
    print(root)


def doctor():
    missing = []
    for tool in ["ffmpeg", "ffprobe"]:
        path = shutil.which(tool)
        print(tool, path or "missing")
        if not path:
            missing.append(tool)
    if not missing:
        for flag, names in [
            ("-filters", ["ass", "loudnorm", "sidechaincompress"]),
            ("-encoders", ["libx264", "aac"]),
        ]:
            info = subprocess.check_output(
                ["ffmpeg", "-hide_banner", flag], text=True, encoding="utf-8", errors="replace"
            )
            available = {row.split()[1] for row in info.splitlines() if len(row.split()) >= 2}
            missing.extend(name for name in names if name not in available)
    print("optional faster-whisper:", bool(importlib.util.find_spec("faster_whisper")))
    print("optional node:", shutil.which("node"))
    if missing:
        raise SystemExit("Missing: " + ", ".join(missing))


def main():
    # A caller may invoke the virtual environment's Python without activating it.
    if sys.prefix != sys.base_prefix:
        os.environ["PATH"] = (
            str(Path(sys.executable).parent) + os.pathsep + os.environ.get("PATH", "")
        )
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("step", choices=["init", "doctor", *STEPS])
    parser.add_argument("project", nargs="?", type=Path)
    parser.add_argument("options", nargs=argparse.REMAINDER)
    args = parser.parse_args()
    if args.step == "doctor":
        return doctor()
    if not args.project:
        parser.error("project path required")
    root = args.project.resolve()
    if args.step == "init":
        return initialize(root)
    if not root.is_dir():
        parser.error("project directory not found")
    if args.options and args.step not in ("transcribe", "listen"):
        parser.error("unexpected options")
    for step in ["captions", "render"] if args.step == "render" else [args.step]:
        owner, script = STEPS[step]
        path = SKILLS / ("video-" + owner) / "scripts" / script
        if not path.is_file():
            parser.error(f"missing skill script: {path}")
        result = subprocess.run(
            [sys.executable, str(path), step, *args.options], cwd=root, check=False
        )
        if result.returncode:
            raise SystemExit(result.returncode)


if __name__ == "__main__":
    try:
        main()
    except (OSError, subprocess.CalledProcessError) as exc:
        sys.exit(str(exc))
