"""Build a checkpoint ZIP from a committed Git tree and verify its contents."""

import argparse
import io
import re
import subprocess
from hashlib import sha256
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

EXCLUDED_PARTS = {".git", ".venv", "__pycache__", ".wrangler", "build", "dist", "node_modules", "worker-dry-run"}
EXCLUDED_EXTENSIONS = {".pyc", ".zip", ".db", ".gguf", ".pem", ".pfx", ".log"}
REQUIRED = {"README.md", "LICENSE", "AGENTS.md", "FINAL_ACCEPTANCE_REPORT.md", "NEXT_ACTIONS.md",
            "SECURITY.md", "requirements/ACCEPTANCE_MATRIX.csv", "docs/SECURE_HANDOVER.md",
            "docs/MODEL_BENCHMARK.md", "docs/FORECAST_EVALUATION.md", "docs/INFRASTRUCTURE_COST.md",
            "src/iran_ekai/web/index.html", "evidence/checkpoint_verification.txt"}
SECRET_MARKERS = (
    re.compile(rb"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----"),
    re.compile(rb"\b(?:github_pat_[A-Za-z0-9_]{24,}|gh[pousr]_[A-Za-z0-9]{30,}|AIza[A-Za-z0-9_-]{35}|hf_[A-Za-z0-9]{30,})\b"),
    re.compile(rb"\b(?:cfk|cfut|cfat|cfoat)_[A-Za-z0-9_-]{40,}\b"),
    re.compile(rb"https?://[^\s/\"<>@:]+:[^\s/\"<>@]+@[^\s/\"<>]+"),
)


def validate(raw):
    with ZipFile(io.BytesIO(raw)) as bundle:
        if bundle.testzip() is not None:
            raise ValueError("ZIP validation failed")
        observed, names = set(), set()
        for entry in bundle.infolist():
            path = PurePosixPath(entry.filename)
            if (path.is_absolute() or path.parts[0] != "iran-ekai" or ".." in path.parts or
                    chr(92) in entry.filename or ":" in entry.filename):
                raise ValueError("unsafe archive path")
            if entry.is_dir():
                continue
            if (entry.filename.casefold() in names or EXCLUDED_PARTS.intersection(path.parts) or
                    path.suffix in EXCLUDED_EXTENSIONS or ".sqlite" in path.name or
                    path.name.startswith(".env") or path.name.endswith(".local.md")):
                raise ValueError(f"unexpected release entry: {entry.filename}")
            names.add(entry.filename.casefold())
            observed.add(PurePosixPath(*path.parts[1:]).as_posix())
            if any(marker.search(bundle.read(entry)) for marker in SECRET_MARKERS):
                raise ValueError(f"potential credential pattern in {entry.filename}")
        missing = REQUIRED.difference(observed)
        if missing:
            raise ValueError(f"missing required release entries: {sorted(missing)}")
    return len(observed)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    if args.out.name != "iran-ekai_LATEST_VERIFIED_CHECKPOINT.zip":
        raise ValueError("checkpoint archive must use the checkpoint designation")
    project = Path(__file__).resolve().parents[1]
    args.out = args.out.resolve()
    snapshot = subprocess.run(["git", "archive", "--format=zip", "--prefix=iran-ekai/", "HEAD"],
                              cwd=project, check=True, stdout=subprocess.PIPE).stdout
    count = validate(snapshot)
    with args.out.open("xb") as stream:
        stream.write(snapshot)
    print(f"{count} verified files. SHA-256 {sha256(snapshot).hexdigest()}")


if __name__ == "__main__":
    main()
