"""Extract time-matched listening copies. Never assert a perceptual verdict."""

import argparse
import math
import re
import subprocess
import sys
import tempfile
import wave
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--start", type=float, default=0)
    parser.add_argument("--seconds", type=float)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--take", default="narration")
    modes.add_argument("--mix", action="store_true")
    opts = parser.parse_args(sys.argv[2:])
    if not (math.isfinite(opts.start) and opts.start >= 0):
        parser.error("invalid start")
    if opts.seconds is not None and not (math.isfinite(opts.seconds) and opts.seconds > 0):
        parser.error("invalid duration")
    if not re.fullmatch(r"[A-Za-z0-9_-]+", opts.take):
        parser.error("invalid take")
    sources = {"dry": f"audio/{opts.take}.wav"}
    if opts.mix:
        sources["mix"] = "output/cut.mp4"
    for path in sources.values():
        if not Path(path).is_file():
            parser.error(f"missing {path}")
    root = Path("output/listen")
    root.mkdir(exist_ok=True)
    duration = [] if opts.seconds is None else ["-t", str(opts.seconds)]
    folder = Path(tempfile.mkdtemp(prefix=f"{opts.take}-{opts.start:g}s-", dir=root))
    for name, src in sources.items():
        target = folder / f"{name}.wav"
        subprocess.run(
            [
                "ffmpeg",
                "-nostdin",
                "-v",
                "error",
                "-xerror",
                "-ss",
                str(opts.start),
                "-i",
                src,
                *duration,
                "-map",
                "0:a:0",
                "-ac",
                "1",
                "-ar",
                "24000",
                "-c:a",
                "pcm_s16le",
                str(target),
            ],
            check=True,
        )
        with wave.open(str(target), "rb") as wav:
            length = wav.getnframes() / wav.getframerate()
            if not length:
                parser.error(f"empty interval for {src}")
            print(f"{target.resolve()} ({length:.3f}s)")


if __name__ == "__main__":
    try:
        main()
    except (subprocess.CalledProcessError, OSError, wave.Error) as exc:
        sys.exit(f"Listening copy: {exc}")
