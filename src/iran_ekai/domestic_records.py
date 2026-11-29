"""Shared record construction and atomic persistence for domestic adapters."""

import hashlib
import json

from .pipeline import DataError, persist
from .timebase import iso


def digest(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def canonical_bytes(value) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def canonical(kind, key, **payload):
    return {"schema_version": 1, "kind": kind, "id": key, "payload": payload}


def citation(source, publisher, url, raw_hash, observed, locator, rights):
    key = f"ir:{digest(canonical_bytes([source, url, raw_hash, locator]))}:citation"
    return canonical("source_citation", key, source_id=source, publisher=publisher,
                     url=url, locator=locator, retrieved_at=iso(observed),
                     content_sha256=raw_hash, license=rights)


def record_id(citation_id, *details):
    return "ir:" + digest(canonical_bytes([citation_id, *details]))


def store_domestic(db, raw, url, observed, records, context):
    if not records or len({r["id"] for r in records}) != len(records):
        raise DataError("missing or duplicate domestic records")
    checksum = digest(raw)
    received = iso(observed)
    run_id = persist(db, digest=checksum, raw=raw, url=url, observed=received,
                     records=records, context=context)
    return {"status": "persisted", "run_id": run_id, "retrieved_at": received,
            "snapshot_sha256": checksum, "context": context, "records": records}
