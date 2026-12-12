"""Builds a game's download pack (a zip) the same way every time, so its size and sha256 can be recorded in games.json."""
import hashlib, io, os, zipfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
GAMES = os.path.join(ROOT, "games")


def build_pack(game_id: str) -> bytes:
    """Zip of games/<id>/ with the files at the zip root (index.html, ...), fixed timestamps, sorted names."""
    src = os.path.join(GAMES, game_id)
    names = []
    for base, _, files in os.walk(src):
        for f in files:
            names.append(os.path.relpath(os.path.join(base, f), src).replace(os.sep, "/"))
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for n in sorted(names):
            info = zipfile.ZipInfo(n, date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            with open(os.path.join(src, n), "rb") as fh:
                z.writestr(info, fh.read())
    return buf.getvalue()


def fingerprint(data: bytes):
    return len(data), hashlib.sha256(data).hexdigest()
