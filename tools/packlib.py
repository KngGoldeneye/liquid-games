"""Builds a game's download pack reproducibly across platforms."""
import hashlib
import io
import os
import zipfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
GAMES = os.path.join(ROOT, "games")

TEXT_EXTENSIONS = {
    ".html", ".htm", ".js", ".mjs", ".cjs", ".css",
    ".json", ".txt", ".svg", ".xml", ".md",
    ".webmanifest", ".yaml", ".yml", ".csv",
    ".glsl", ".vert", ".frag",
}


def build_pack(game_id: str) -> bytes:
    """Zip a game's files with stable ordering, timestamps, and line endings."""
    src = os.path.join(GAMES, game_id)
    names = []

    for base, _, files in os.walk(src):
        for filename in files:
            names.append(
                os.path.relpath(os.path.join(base, filename), src).replace(os.sep, "/")
            )

    buf = io.BytesIO()

    with zipfile.ZipFile(buf, "w", zipfile.ZIP_STORED) as z:
        for name in sorted(names):
            info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_STORED
            info.create_system = 3  # Use Unix ZIP metadata on every platform.
            info.external_attr = 0o644 << 16

            with open(os.path.join(src, name), "rb") as fh:
                data = fh.read()

            if os.path.splitext(name)[1].lower() in TEXT_EXTENSIONS:
                data = data.replace(bytes([13, 10]), bytes([10]))
                data = data.replace(bytes([13]), bytes([10]))

            z.writestr(info, data)

    return buf.getvalue()


def fingerprint(data: bytes):
    return len(data), hashlib.sha256(data).hexdigest()
