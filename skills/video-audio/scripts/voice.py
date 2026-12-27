"""Prepare timed Sound requests or join already recorded takes without changing pace."""

import json
import re
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

RATE = 48000


def write(path, data):
    Path(path).write_text(
        json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8"
    )


def check(condition, error):
    if not condition:
        raise ValueError(error)


def prepare(plan):
    seen, requests = set(), {}
    check(plan["segments"], "No voice segments")
    for segment in plan["segments"]:
        name = segment["id"]
        check(
            re.fullmatch(r"[A-Za-z0-9_-]+", name) and name.lower() not in seen,
            "Invalid or duplicate id",
        )
        seen.add(name.lower())
        seconds = segment["seconds"]
        check(
            type(seconds) in (int, float) and 0 < seconds <= 180 and round(seconds, 1) == seconds,
            f"{name}: seconds must use 0.1 s steps",
        )
        lines = []
        previous = 0
        for row in segment["lines"]:
            start, end = row["start"], row["end"]
            check(type(start) in (int, float) and type(end) in (int, float), "Use numeric times")
            check(previous <= start < end <= seconds, f"{name}: invalid or overlapping times")
            spoken = row["spoken"].strip()
            check(
                spoken and not re.search(r"[\[\]【】]", spoken),
                f"{name}: separate speech and directions",
            )
            check(row["text"].strip(), f"{name}: no caption text")
            lines.append({"start": start, "end": end, "text": spoken})
            previous = end
            speed = len(re.sub(r"[\W_]", "", spoken)) / (end - start)
            if speed > 6.5:
                print(f"{name} {start:.2f}s: verify delivery, {speed:.1f} characters/s")
        check(lines, f"{name}: no spoken lines")
        direction = segment.get("direction", plan["direction"]).strip()
        check(direction, f"{name}: specify performance direction")
        requests[name] = {
            "voice_id": plan["voice_id"],
            "seconds": seconds,
            "caption": {"language": "zh", "description": direction},
            "transcript": lines,
        }
    return requests


def join(plan):
    cues, timings = [], []
    with tempfile.TemporaryDirectory(dir="audio") as folder:
        temp = Path(folder)
        with wave.open(str(temp / "joined.wav"), "wb") as out:
            out.setparams((1, 2, RATE, 0, "NONE", ""))
            for seg in plan["segments"]:
                name = seg["id"]
                path = Path("audio") / (name + ".wav")
                check(path.is_file(), f"Missing {path}")
                normalized = temp / f"input-{name}.wav"
                subprocess.run(
                    [
                        "ffmpeg",
                        "-nostdin",
                        "-v",
                        "error",
                        "-xerror",
                        "-i",
                        str(path),
                        "-vn",
                        "-ac",
                        "1",
                        "-ar",
                        str(RATE),
                        "-c:a",
                        "pcm_s16le",
                        str(normalized),
                    ],
                    check=True,
                )
                offset = out.tell() / RATE
                with wave.open(str(normalized), "rb") as take:
                    length = take.getnframes() / RATE
                    check(length > 0, f"{name}: empty take")
                    out.writeframes(take.readframes(take.getnframes()))
                timings.append({"id": name, "start": offset, "seconds": length})
                if abs(length - seg["seconds"]) > 0.1:
                    print(f"{name}: actual {length:.3f}s, re-align captions by ear")
                for line in seg["lines"]:
                    cues.append(
                        {
                            "start": round(offset + line["start"], 3),
                            "end": round(offset + line["end"], 3),
                            "text": line["text"],
                        }
                    )
        (temp / "joined.wav").replace("audio/narration.wav")
    write("audio/timings.json", timings)
    write("captions.planned.json", cues)
    print(f"audio/narration.wav: {offset + length:.3f}s, review joins and realign draft cues")


def main():
    plan = json.loads(Path("narration.json").read_text(encoding="utf-8-sig"))
    requests = prepare(plan)
    check("narration" not in {s.lower() for s in requests}, "Reserved id: narration")
    if sys.argv[1] == "join":
        return join(plan)
    check(plan["voice_id"].strip(), "Choose an authorized voice first")
    folder = Path("audio/requests")
    folder.mkdir(parents=True, exist_ok=True)
    for key, value in requests.items():
        write(folder / f"{key}.json", value)
    print("Prepared only, no external requests:", ", ".join(requests))


if __name__ == "__main__":
    try:
        main()
    except (
        ValueError,
        KeyError,
        OSError,
        TypeError,
        AttributeError,
        wave.Error,
        subprocess.CalledProcessError,
    ) as exc:
        sys.exit(f"Voice: {exc}")
