"""Compare by default. Pass --apply and an unused backup path to update an unpacked copy."""
import argparse
import json
import os
import subprocess
from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import ZipFile

source = Path(__file__).resolve().parents[1]


def replace(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(data)
    os.replace(tmp.name, path)


def update(target, backup):
    if target.is_symlink() or not target.is_dir() or target.resolve() == source:
        raise ValueError("Choose a separate unpacked extension folder")
    target = target.resolve()
    manifest = "manifest.json"
    if (target / manifest).is_symlink():
        raise ValueError("Unexpected manifest link")
    old = json.loads((target / manifest).read_bytes())
    new = json.loads((source / manifest).read_bytes())
    if old["name"] != new["name"] or old["manifest_version"] != new["manifest_version"]:
        raise ValueError("Wrong extension")
    subprocess.run(["node", "tools/package.mjs"], cwd=source, check=True)
    with ZipFile(source / "dist" / ("job-form-filler-" + new["version"] + ".zip")) as z:
        files = {f.filename: z.read(f) for f in z.infolist() if not f.is_dir()}
    files.pop(manifest)
    new["host_permissions"] = list(dict.fromkeys(new["host_permissions"] + old["host_permissions"]))
    files[manifest] = (json.dumps(new, indent=2) + chr(10)).encode()
    changes = {}
    for name, data in files.items():
        dest = target / name
        if not dest.is_relative_to(target) or dest.resolve() != dest or ".." in Path(name).parts:
            raise ValueError("Unexpected path or link")
        existing = dest.read_bytes() if dest.exists() else None
        if existing != data:
            changes[name] = existing
    print(len(changes), "runtime changes")
    if not changes or not backup:
        return
    if backup.resolve().is_relative_to(target):
        raise ValueError("Choose a backup folder outside the unpacked copy")
    backup.mkdir(mode=0o700, exist_ok=False)
    for name in files:
        if (target / name).is_file():
            replace(backup / name, (target / name).read_bytes())
    written = []
    try:
        for name in changes:
            replace(target / name, files[name])
            written.append(name)
        for name, data in files.items():
            if (target / name).read_bytes() != data:
                raise ValueError("Copy verification failed")
            if name.endswith(".js"):
                subprocess.run(["node", "--check", str(target / name)], check=True)
    except BaseException:
        for name in reversed(written):
            if changes[name] is None:
                (target / name).unlink()
            else:
                replace(target / name, changes[name])
        raise
    print("Verified", len(files), "runtime files including preserved permissions. Reload the unpacked extension.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", type=Path)
    parser.add_argument("--apply", metavar="BACKUP", type=Path)
    args = parser.parse_args()
    update(args.target, args.apply)
