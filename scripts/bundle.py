"""Write the whole map as one HTML file that opens with a double click.

    python scripts/bundle.py pennsylvania-trails.html
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
page = (ROOT / "index.html").read_text()
page = re.sub(r'<link rel="stylesheet" href="([^"]+)">',
              lambda m: f"<style>{(ROOT / m[1]).read_text()}</style>", page)
page = re.sub(r'<script src="([^"]+)"></script>',
              lambda m: "<script>" + (ROOT / m[1]).read_text().replace("</script", "<\\/script") + "</script>", page)
Path(sys.argv[1]).write_text(page)
