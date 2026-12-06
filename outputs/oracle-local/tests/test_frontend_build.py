"""The served app.js / style.css must be the build of static/src/ (no hand edits drifting apart)."""

import sys, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import build_frontend


class FrontendBuild(unittest.TestCase):
    def test_built_files_match_sources(self):
        for name in build_frontend.TARGETS:
            self.assertEqual(
                (ROOT / 'static' / name).read_text(),
                build_frontend.build(name),
                name + ' is out of date: run python build_frontend.py',
            )


if __name__ == '__main__':
    unittest.main()
