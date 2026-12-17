"""Remove cookie and authentication data from Lab traces before artifact upload."""
import json
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def clean_network(data):
    lines = []
    for line in data.splitlines():
        event = json.loads(line)
        for side in ("request", "response"):
            message = event["snapshot"][side]
            message["cookies"] = []
            message["headers"] = [
                header for header in message["headers"]
                if header["name"].lower() not in {
                    "cookie", "set-cookie", "authorization", "proxy-authorization"
                }
            ]
        lines.append(json.dumps(event, separators=(",", ":")).encode() + b"\n")
    return b"".join(lines)


for path in Path(sys.argv[1]).glob("*/traces/*.zip"):
    temporary = path.with_suffix(".tmp")
    with ZipFile(path) as source, ZipFile(temporary, "w", ZIP_DEFLATED) as dest:
        for name in source.namelist():
            data = source.read(name)
            dest.writestr(name, clean_network(data) if name.endswith(".network") else data)
    temporary.replace(path)
