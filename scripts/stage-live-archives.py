import hashlib, json, os, shutil, struct, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RES = Path(os.environ["LOCALAPPDATA"]) / "Programs/upcomputer/resources"
TMP = Path(os.environ["LOCALAPPDATA"]) / "Temp/opencode"
BLOCK = 4 * 1024 * 1024

def leaf(data):
    digest = hashlib.sha256(data).hexdigest()
    return {"offset": "0", "size": len(data), "integrity": {"algorithm": "SHA256", "hash": digest, "blockSize": BLOCK, "blocks": [hashlib.sha256(data[i:i+BLOCK]).hexdigest() for i in range(0, len(data), BLOCK)] or [digest]}}

def read_archive(path):
    f = path.open("rb")
    marker, hs, _, js = struct.unpack("<4I", f.read(16))
    assert marker == 4
    header = json.loads(f.read(js))
    return f, header, 8 + hs

def stage(source, output, replacements):
    old, original, start = read_archive(source)
    header = json.loads(json.dumps(original))
    for parts, data in replacements.items():
        node = header
        for part in parts[:-1]: node = node["files"][part]
        if parts[-1] in node["files"]: node["files"][parts[-1]] = leaf(data)
        else: raise KeyError("missing " + "/".join(parts))

    entries = []
    def collect(node, parts=()):
        for key, child in node.get("files", {}).items():
            q = parts + (key,)
            if "files" in child: collect(child, q)
            elif not child.get("unpacked") and "size" in child: entries.append((int(child["offset"]), q, int(child["size"])))
    collect(original)
    entries.sort()
    offset = 0
    for _, parts, _ in entries:
        node = header
        for part in parts: node = node["files"][part]
        node["offset"] = str(offset)
        offset += len(replacements[parts]) if parts in replacements else node["size"]
    encoded = json.dumps(header, ensure_ascii=False, separators=(",", ":")).encode()
    padding = (-len(encoded)) % 4
    new_hs = 8 + len(encoded) + padding
    with output.open("wb") as out:
        out.write(struct.pack("<4I", 4, new_hs, 4 + len(encoded) + padding, len(encoded)))
        out.write(encoded + b"\0" * padding)
        for old_pos, parts, size in entries:
            data = replacements.get(parts)
            if data is not None: out.write(data)
            else:
                old.seek(start + old_pos)
                remaining = size
                while remaining:
                    chunk = old.read(min(1024 * 1024, remaining)); assert chunk
                    out.write(chunk); remaining -= len(chunk)
    old.close()
    return hashlib.sha256(output.read_bytes()).hexdigest()

def files_under(directory, prefix):
    result = {}
    for path in directory.rglob("*"):
        if path.is_file(): result[tuple(prefix) + tuple(path.relative_to(directory).parts)] = path.read_bytes()
    return result

app_source = RES / "app.asar"
server_source = RES / "server.asar"
app_out = TMP / "live-new-app.asar"
server_out = TMP / "live-new-server.asar"
app_replacements = {
    ("apps", "desktop", "dist-electron", "main.cjs"): (ROOT / "apps/desktop/dist-electron/main.cjs").read_bytes(),
    ("apps", "desktop", "dist-electron", "preload.cjs"): (ROOT / "apps/desktop/dist-electron/preload.cjs").read_bytes(),
}
server_replacements = files_under(ROOT / "apps/server/dist", ("apps", "server", "dist"))
print("app", stage(app_source, app_out, app_replacements))
print("server replacements", len(server_replacements))
print("server", stage(server_source, server_out, server_replacements))
