"""Check an exact set of flat SHA256 manifests in a dedicated staging directory."""
import argparse
import hashlib
import re
from pathlib import Path


def verify(root, manifests):
    expected = set(manifests)
    if len(expected) != len(manifests) or not expected:
        raise ValueError("Specify each manifest once")
    files = {p.name: p for p in root.iterdir()}
    for path in files.values():
        if not path.is_file() or path.is_symlink() or path.resolve().parent != root.resolve():
            raise ValueError(f"Expected a regular file: {path.name}")
    for name in manifests:
        if name not in files:
            raise ValueError(f"Missing manifest: {name}")
        lines = files[name].read_text(encoding="utf-8-sig").splitlines()
        if not lines:
            raise ValueError(f"Empty manifest: {name}")
        for line in lines:
            match = re.fullmatch(r"([a-fA-F0-9]{64}) [ *](.+)", line)
            if not match:
                raise ValueError(f"Invalid SHA256 line in {name}")
            digest, target = match.groups()
            if target not in files or target in expected:
                raise ValueError(f"Missing or duplicate entry: {target}")
            expected.add(target)
            h = hashlib.sha256()
            with files[target].open("rb") as stream:
                for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                    h.update(chunk)
            if h.hexdigest() != digest.lower():
                raise ValueError(f"SHA256 mismatch: {target}")
    if set(files) != expected:
        raise ValueError(f"Unlisted assets: {sorted(set(files) - expected)}")
    print("SHA256 OK:", sorted(expected))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("manifests", nargs="+")
    args = parser.parse_args()
    verify(args.root, args.manifests)
