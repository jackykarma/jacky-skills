"""Run with python -m unittest discover -s skills/video-creation/tests."""

import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
import wave
from pathlib import Path

ENTRY = Path(__file__).resolve().parents[1] / "scripts" / "studio.py"


class ProjectTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name) / "剪辑 project"
        self.step("init")

    def step(self, name, *args, fail=False):
        result = subprocess.run(
            [sys.executable, str(ENTRY), name, str(self.root), *args],
            check=False,
            capture_output=True,
            text=True,
            errors="replace",
        )
        self.assertEqual(result.returncode == 0, not fail, result.stdout + result.stderr)
        self.assertNotIn("Traceback", result.stderr)
        return result.stderr if fail else result.stdout

    def read(self, name):
        return json.loads((self.root / name).read_text(encoding="utf-8"))

    def write(self, name, value):
        (self.root / name).write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")

    def voice(self):
        return {
            "voice_id": "fixture",
            "direction": "Pause before the question.",
            "segments": [
                {
                    "id": key,
                    "seconds": 1,
                    "lines": [{"spoken": "百分之三", "text": "3%", "start": 0.1, "end": 0.9}],
                }
                for key in ["one", "two"]
            ],
        }

    def test_prepare_separates_words_from_cues(self):
        plan = self.voice()
        self.write("narration.json", plan)
        self.step("init", fail=True)
        self.step("prepare")
        req = self.read("audio/requests/one.json")
        self.assertEqual(req["transcript"][0]["text"], "百分之三")
        self.assertEqual(req["caption"]["description"], plan["direction"])
        plan["segments"][0]["lines"] *= 2
        self.write("narration.json", plan)
        self.assertIn("overlapping", self.step("prepare", fail=True))
        plan = self.voice()
        plan["voice_id"] = ""
        self.write("narration.json", plan)
        self.step("prepare", fail=True)

    def test_profit_missing_inputs_and_duplicate_windows(self):
        csv = self.root / "metrics.csv"
        header = csv.read_text(encoding="utf-8").strip() + "\n"
        row = "A,w1,CNY,2400,4,340,20,100,3,50\n"
        csv.write_text(header + row + "B,w1,CNY,1600,2,180,0,80,2,60\n", encoding="utf-8")
        self.step("report")
        report = self.read("output/earnings.json")
        self.assertEqual(report["cash_surplus"], "320.00")
        self.assertEqual(report["after_labor"], "50.00")
        self.assertEqual(report["metrics_sha256"], hashlib.sha256(csv.read_bytes()).hexdigest())
        csv.write_text(header + "A,w1,CNY,0,0,0,0,30,0,\n", encoding="utf-8")
        self.step("report")
        report = self.read("output/earnings.json")
        for field in ["cash_per_1000_views", "cash_per_hour", "after_labor"]:
            self.assertIsNone(report[field])
        self.assertEqual(report["cash_surplus"], "-30.00")
        for extra in [row, "B,w1,USD,1,0,0,0,0,1,2\n", "B,w2,CNY,1,0,NaN,0,0,1,2\n"]:
            csv.write_text(header + row + extra, encoding="utf-8")
            self.assertIn("No new report", self.step("report", fail=True))

    def test_subtitle_bounds_and_overlap(self):
        plan = self.read("plan.json")
        plan["shots"] = [{"frames": 30}]
        self.write("plan.json", plan)
        cues = [{"text": "一", "start": 0, "end": 0.5}, {"text": "二", "start": 0.5, "end": 1}]
        self.write("captions.json", cues)
        self.step("captions")
        self.assertIn(
            "00:00:00,500", (self.root / "output/captions.srt").read_text(encoding="utf-8")
        )
        for bad in [{"start": 0.4}, {"end": 1.1}, {"text": "{format}"}, {"text": "字" * 50}]:
            self.write("captions.json", [cues[0], {**cues[1], **bad}])
            self.step("captions", fail=True)

    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "media tools required")
    def test_render_blockers_and_local_release(self):
        def generate(src, *args):
            subprocess.run(
                ["ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i", src, *args],
                cwd=self.root,
                check=True,
            )

        generate("color=red:s=320x180", "-frames:v", "1", "cover.png")
        generate("testsrc2=s=320x180:r=25:d=1", "-c:v", "libx264", "assets/test.mp4")
        generate("sine=d=0.8:r=44100", "audio/one.wav")
        generate("sine=d=1.2:r=24000", "audio/two.wav")
        self.write("narration.json", self.voice())
        self.step("join")
        self.assertEqual(self.read("audio/timings.json")[1]["start"], 0.8)
        self.assertEqual(self.read("captions.planned.json")[1]["start"], 0.9)
        plan = self.read("plan.json")
        plan.update(
            width=360,
            height=640,
            fps=25,
            font_size=26,
            bottom=65,
            shots=[
                {"source": "assets/test.mp4", "frames": 26, "fit": "cover"},
                {"source": "cover.png", "frames": 25},
            ],
            tracks=[{"source": "audio/one.wav", "gain_db": -25, "seconds": 0.7}],
        )
        self.write("captions.json", self.read("captions.planned.json"))
        self.write("plan.json", plan)
        self.assertIn("too short", self.step("render", fail=True))
        plan["shots"][0]["frames"] = 25
        plan["shots"][1]["frames"] = 24
        self.write("plan.json", plan)
        self.assertIn("cut off", self.step("render", fail=True))
        plan["shots"][1]["frames"] = 25
        plan["tracks"][0]["seconds"] = 1
        self.write("plan.json", plan)
        self.assertIn("Track 1 too short", self.step("render", fail=True))
        plan["tracks"][0]["seconds"] = 0.7
        self.write("plan.json", plan)
        self.step("render")
        self.step("listen", "--start", ".6", "--seconds", ".5", "--mix")
        for name in ["dry", "mix"]:
            sample = next((self.root / "output/listen").glob(f"*/{name}.wav"))
            with wave.open(str(sample), "rb") as audio:
                self.assertEqual(audio.getnframes(), 12000)
        self.assertIn("clearance", self.step("release", fail=True))
        # Simulated attestations only in a disposable test directory.
        self.write(
            "rights.json",
            {
                key: {"status": "cleared", "evidence": "test fixture"}
                for key in ("cover.png", "assets/test.mp4", "audio/narration.wav", "audio/one.wav")
            },
        )
        (self.root / "publish.md").write_text("test", encoding="utf-8")
        self.step("inspect")
        self.assertEqual(self.read("output/technical.json")["seconds"], 2)
        path = next((self.root / "output").glob("review-*.json"))
        form = self.read(path)
        self.assertTrue(all(not entry["pass"] for entry in form["checks"].values()))
        form["reviewer"] = "synthetic test fixture"
        for entry in form["checks"].values():
            entry.update({"pass": True, "evidence": "fixture only"})
        for key in ["dry_voice", "voice_in_mix"]:
            form["checks"][key]["pass"] = False
            self.write(path, form)
            self.assertIn(key, self.step("release", fail=True))
            form["checks"][key]["pass"] = True
        self.write(path, form)
        self.step("release")
        package = next((self.root / "output").glob("release-*"))
        self.assertEqual(
            {p.name for p in package.iterdir()},
            {"final.mp4", "cover.png", "captions.srt", "publish.md"},
        )
        (self.root / "publish.md").write_text("change", encoding="utf-8")
        self.assertIn("Inspect this version", self.step("release", fail=True))
        (self.root / "audio/narration.wav").write_bytes(b"changed")
        self.assertIn("Changed since render", self.step("inspect", fail=True))


if __name__ == "__main__":
    unittest.main()
