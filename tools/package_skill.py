"""Build and re-read the independent website-regression skill for a GitHub release."""

import argparse
import hashlib
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skills/website-regression"
FILES = (
    "LICENSE",
    "SKILL.md",
    "agents/openai.yaml",
    "assets/catalog.json",
    "references/evidence.md",
    "scripts/guide.py",
    "skillcheck.json",
)


def package(out):
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    catalog = json.loads((SKILL / "assets/catalog.json").read_text(encoding="utf-8"))
    manifest = json.loads((SKILL / "skillcheck.json").read_text(encoding="utf-8"))
    if catalog["version"] != version:
        raise ValueError("the guide and library must use the same version")
    if set(FILES) != {"SKILL.md", "skillcheck.json", *manifest["required"]}:
        raise ValueError("review the file list and manifest")
    actual = {
        entry.relative_to(SKILL).as_posix()
        for entry in SKILL.rglob("*")
        if entry.is_file() and "__pycache__" not in entry.parts
    }
    if actual != set(FILES):
        raise ValueError("review unexpected or missing skill files")
    out.mkdir(parents=True, exist_ok=True)
    path = out / f"{SKILL.name}-{version}.zip"
    expected = {}
    for filename in FILES:
        source = SKILL / filename
        if source.is_symlink() or not source.resolve().is_relative_to(SKILL.resolve()):
            raise ValueError("each file must be an ordinary skill resource")
        expected[f"{SKILL.name}/{filename}"] = source.read_bytes()
    with zipfile.ZipFile(path, "w") as archive:
        for name, data in expected.items():
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data)
    with zipfile.ZipFile(path) as archive:
        if archive.namelist() != list(expected) or archive.testzip() is not None:
            raise ValueError("ZIP integrity failure")
        if any(archive.read(name) != content for name, content in expected.items()):
            raise ValueError("ZIP member differs from source")
    return path


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / "dist")
    built = package(parser.parse_args().out)
    print(hashlib.sha256(built.read_bytes()).hexdigest(), built.name)
