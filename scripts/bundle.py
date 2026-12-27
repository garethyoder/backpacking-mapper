"""Write the whole map as one HTML file that opens with a double click.

    python scripts/bundle.py pennsylvania-trails.html
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
read = lambda name: (ROOT / name).read_text(encoding="utf-8")
page = read("index.html")
page = re.sub(r'<link rel="stylesheet" href="([^"]+)">',
              lambda m: f"<style>{read(m[1])}</style>", page)
# A single file cannot be installed, so it has no use for these.
page = re.sub(r'<link rel="(?:manifest|icon|apple-touch-icon)"[^>]*>\n', "", page)
page = re.sub(r'<script src="([^"]+)"></script>',
              lambda m: "<script>" + read(m[1]).replace("</script", "<\\/script") + "</script>", page)
Path(sys.argv[1]).write_text(page, encoding="utf-8")
