"""Explicit domestic commands. Failed retrievals never switch authorities."""

import json
from dataclasses import replace
from datetime import UTC, datetime
from pathlib import Path

from .domestic_records import store_domestic
from .iran_market import VENUES, parse_usdt
from . import nerkhara
from .pipeline import DataError, Settings, fetch_exact
from .sci import MAX_DOCUMENT, MEHR, SCI, parse_document, parse_mehr, publication_url, read_manifest
from .source_policy import Policy


def add_command(commands):
    args = commands.add_parser("collect-domestic", help="Collect explicit Iranian statistical or market data")
    args.set_defaults(domestic=True)
    args.add_argument("--source", choices=(SCI, MEHR, *VENUES, nerkhara.SOURCE), default=SCI)
    args.add_argument("--db", required=True, type=Path)
    args.add_argument("--url", help="Full approved HTTPS publication URL for SCI or Mehr")
    args.add_argument("--manifest", type=Path, help="Reviewed SCI document and table mapping")
    args.add_argument("--file", type=Path, help="Authorized local copy of the specified SCI original")
    args.add_argument("--instrument", choices=tuple(nerkhara.INSTRUMENTS))
    args.add_argument("--halt-notice", type=Path, help="Optional JSON of an independently reviewed applicable venue restriction")
    args.add_argument("--allow-republication", action="store_true")
    args.add_argument("--policy", type=Path)
    args.add_argument("--config", type=Path)


def run(args, *, fetcher=fetch_exact, clock=lambda: datetime.now(UTC)):
    config = Settings.read(args.config)
    policy = Policy.read(args.policy)
    source = args.source
    scope = "domestic_market" if source in VENUES or source == nerkhara.SOURCE else "domestic_statistics"
    if not policy.eligible(scope, source, allow_republication=args.allow_republication):
        raise ValueError("source prohibited by D-019 policy or republication requires explicit opt-in")
    instrument = getattr(args, "instrument", None)
    if instrument and source != nerkhara.SOURCE:
        raise ValueError("--instrument applies only to NerkhAra indicative estimates")
    if source == nerkhara.SOURCE:
        if args.url or args.manifest or args.file or args.halt_notice or args.allow_republication:
            raise ValueError("NerkhAra estimates use fixed, documented URLs")
        url = nerkhara.url_for(instrument)
        raw = fetcher(url, config, ("application/json",))
        received = clock()
        records, context = nerkhara.parse_estimate(raw, instrument, received, policy.indicative_max_seconds)
    elif source in VENUES:
        if args.url or args.manifest or args.file or args.allow_republication:
            raise ValueError("market routes use fixed, documented URLs")
        _, _, _, url, trade_url = VENUES[source]
        notice = read_manifest(args.halt_notice) if args.halt_notice else None
        book = fetcher(url, config, ("application/json",))
        book_received = clock()
        trades = fetcher(trade_url, config, ("application/json",))
        received = clock()
        raw, records, context = parse_usdt(book, trades, source, book_received=book_received,
                                            trade_received=received, policy=policy, notice=notice)
    elif source == MEHR:
        if args.manifest or args.file or args.halt_notice:
            raise ValueError("Mehr source only accepts a publication URL and acknowledgment")
        url = publication_url(args.url, source)
        raw = fetcher(url, config, ("text/html",))
        received = clock()
        records, context = parse_mehr(raw, url, received, policy.cpi_period_max_days)
    else:
        if args.halt_notice or args.allow_republication or not args.manifest:
            raise ValueError("SCI requires a reviewed PDF/XLSX manifest. No substitute is selected.")
        manifest = read_manifest(args.manifest)
        fmt = manifest.get("format")
        if fmt not in {"pdf", "xlsx"}:
            raise DataError("unsupported SCI document format")
        url = publication_url(args.url or manifest.get("official_url"), SCI, file_ext=f".{fmt}")
        if args.file:
            with args.file.open("rb") as stream:
                raw = stream.read(MAX_DOCUMENT + 1)
        else:
            content_type = "application/pdf" if fmt == "pdf" else "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            raw = fetcher(url, replace(config, max_bytes=MAX_DOCUMENT), (content_type, "application/octet-stream"))
        received = clock()
        records, context = parse_document(raw, url, manifest, received, policy.cpi_period_max_days,
                                          acquired_directly=args.file is None)
    return store_domestic(args.db, raw, url, received, records, context)
