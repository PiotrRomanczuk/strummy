"""Remove the preview server's injected tags (data-omelette-injected) so the HTML equals the project source."""
import re, sys
from pathlib import Path
RX = re.compile(r"<(style|script)[^>]*data-omelette-injected[^>]*>.*?</\1>", re.S)
n = 0
for p in Path(sys.argv[1]).rglob("*.html"):
    s = p.read_text(encoding="utf-8", errors="surrogateescape")
    t = RX.sub("", s)
    if t != s:
        p.write_text(t, encoding="utf-8", errors="surrogateescape"); n += 1
print("stripped", n)
