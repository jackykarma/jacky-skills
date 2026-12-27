"""Transcribe locally to a draft or validate and export reviewed time codes."""

import argparse
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path


def transcribe():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", default="small")
    parser.add_argument("--language", default="zh")
    parser.add_argument("--device", default="cpu", choices=("cpu", "cuda"))
    args = parser.parse_args(sys.argv[2:])
    try:
        import numpy as np
        from faster_whisper import WhisperModel
    except ImportError:
        sys.exit("Install faster-whisper in the current Python environment")
    model = WhisperModel(
        args.model, device=args.device, compute_type="int8" if args.device == "cpu" else "float16"
    )
    # Decoding with the same FFmpeg as the editor also avoids PyAV version differences.
    pcm = subprocess.check_output(
        [
            "ffmpeg",
            "-nostdin",
            "-v",
            "error",
            "-xerror",
            "-i",
            "audio/narration.wav",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-f",
            "f32le",
            "-",
        ]
    )
    segments, _ = model.transcribe(
        np.frombuffer(pcm, dtype="<f4"),
        language=args.language,
        word_timestamps=True,
        vad_filter=True,
    )
    rows = [
        {
            "start": s.start,
            "end": s.end,
            "text": s.text.strip(),
            "words": [{"start": w.start, "end": w.end, "word": w.word} for w in (s.words or [])],
        }
        for s in segments
        if s.text.strip()
    ]
    if not rows:
        sys.exit("No speech recognized. Check the input by ear.")
    Path("captions.asr.json").write_text(
        json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print("Draft only: captions.asr.json")


def clock(ticks, ass=False):
    seconds, fraction = divmod(ticks, 100 if ass else 1000)
    hours, seconds = divmod(seconds, 3600)
    minutes, seconds = divmod(seconds, 60)
    if ass:
        return f"{hours}:{minutes:02}:{seconds:02}.{fraction:02}"
    return f"{hours:02}:{minutes:02}:{seconds:02},{fraction:03}"


def export():
    plan = json.loads(Path("plan.json").read_text(encoding="utf-8-sig"))
    cues = json.loads(Path("captions.json").read_text(encoding="utf-8-sig"))
    width, height, size, margin = (plan[key] for key in ("width", "height", "font_size", "bottom"))
    font = plan["font"].strip()
    if (
        not font
        or re.search(r"[,\\{}\r\n]", font)
        or not all(type(n) is int and n > 0 for n in (width, height, size, margin))
        or margin + 2.5 * size >= height
    ):
        raise ValueError("Invalid font or margins")
    total = sum(s["frames"] for s in plan["shots"]) / plan["fps"]
    if not cues:
        raise ValueError("Empty captions")
    ass = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {width}
PlayResY: {height}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Speech,{font},{size},&H00FFFFFF,&H00FFFFFF,&H00151515,&H80000000,0,0,0,0,100,100,0,0,1,{max(1, round(size * 0.055))},0,2,0,0,{margin},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    previous, srt = 0, []
    for i, row in enumerate(cues, 1):
        start, end = (round(float(row[k]) * 1000) for k in ("start", "end"))
        a, b = (round(n / 10) for n in (start, end))
        text = row["text"].strip()
        if not previous <= start < end <= round(total * 1000) or b <= a:
            raise ValueError(f"Cue {i}: times overlap, too short or outside cut")
        lines = text.split("\n")
        if (
            len(lines) > 2
            or not all(line.strip() for line in lines)
            or re.search(r"[{}\\\r<>]", text)
        ):
            raise ValueError(f"Cue {i}: use one or two plain lines without format tags")
        for line in lines:
            em = sum(1 if unicodedata.east_asian_width(c) in "WF" else 0.56 for c in line)
            if em * size > width * 0.9:
                raise ValueError(f"Cue {i}: split long line or resize font")
        if len(text) * 1000 > 10 * (end - start):
            print(f"Cue {i}: check reading speed")
        srt.append(f"{i}\n{clock(start)} --> {clock(end)}\n{text}\n\n")
        ass += (
            f"Dialogue: 0,{clock(a, True)},{clock(b, True)},Speech,,0,0,0,,"
            + r"\N".join(lines)
            + "\n"
        )
        previous = end
    Path("output/captions.srt").write_text("".join(srt), encoding="utf-8")
    Path("output/captions.ass").write_text(ass, encoding="utf-8")
    print(f"Exported {len(cues)} cues")


if __name__ == "__main__":
    try:
        transcribe() if sys.argv[1] == "transcribe" else export()
    except (
        OSError,
        KeyError,
        TypeError,
        ValueError,
        ZeroDivisionError,
        OverflowError,
        subprocess.CalledProcessError,
    ) as exc:
        sys.exit(f"Captions: {exc}")
