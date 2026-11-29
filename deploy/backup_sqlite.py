"""Make or restore a checked SQLite snapshot without overwriting an existing file."""

import argparse
import hashlib
import json
import os
import sqlite3
from contextlib import closing
from pathlib import Path
from shutil import copyfileobj
from tempfile import NamedTemporaryFile
from time import monotonic


def copy_checked(source: Path, destination: Path, *, expected_sha256: str | None = None) -> dict:
    source = source.resolve(strict=True)
    destination = destination.parent.resolve(strict=True) / destination.name
    if destination.exists():
        raise FileExistsError("Snapshot destination already exists")
    with NamedTemporaryFile(prefix=".sqlite-snapshot-", dir=destination.parent, delete=False) as file:
        staged = Path(file.name)
    try:
        if expected_sha256 is None:
            expires = monotonic() + 120

            def stop_if_timed_out(_status, _remaining, _total):
                if monotonic() > expires:
                    raise TimeoutError("SQLite copy did not finish within 120 seconds")

            with (
                closing(sqlite3.connect(f"{source.as_uri()}?mode=ro", uri=True)) as live,
                closing(sqlite3.connect(staged)) as stored,
            ):
                live.backup(stored, pages=256, progress=stop_if_timed_out, sleep=0.05)
                stored.execute("PRAGMA journal_mode=DELETE")
        else:
            with source.open("rb") as backup, staged.open("wb") as restore:
                copyfileobj(backup, restore)
        with staged.open("rb+") as handle:
            sha256 = hashlib.file_digest(handle, "sha256").hexdigest()
            os.fsync(handle.fileno())
        if expected_sha256 is not None and sha256 != expected_sha256:
            raise ValueError("Supplied backup does not match its recorded SHA-256")
        with closing(sqlite3.connect(f"{staged.as_uri()}?mode=ro&immutable=1", uri=True)) as stored:
            if stored.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise ValueError("SQLite integrity check failed")
            if stored.execute("PRAGMA foreign_key_check").fetchone() is not None:
                raise ValueError("SQLite foreign-key check failed")
            tables = stored.execute("SELECT count(*) FROM sqlite_schema WHERE type = 'table'").fetchone()[0]
        # The staged file is on the destination volume. A hard link publishes it
        # atomically without replacing a concurrent snapshot at the same path.
        os.link(staged, destination)
        return {"sha256": sha256, "tables": tables, "integrity": "ok", "foreign_keys": "ok"}
    finally:
        staged.unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--expected-sha256", help="Verify the recorded digest before restoring")
    args = parser.parse_args()
    try:
        result = copy_checked(args.source, args.destination, expected_sha256=args.expected_sha256)
    except (OSError, ValueError, sqlite3.Error) as error:
        parser.exit(1, f"Snapshot failed: {error}\n")
    print(json.dumps(result))


if __name__ == "__main__":
    main()
