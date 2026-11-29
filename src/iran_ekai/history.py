"""Bounded, source-specific historical adapters. All datasets are receipt-time vintages."""

import calendar
import csv
import io
import json
import re
import zipfile
from dataclasses import replace
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from urllib.parse import urlencode

from .memory import Point, Series, amount, day, ingest
from .pipeline import DataError, Settings, fetch_exact
from .timebase import utc

NERKHARA = "https://nerkhara.com/api/v1/history/"
NERKHARA_DOCS = "https://nerkhara.com/en/api/"
BRENT = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DCOILBRENTEU"
PINK = ("https://thedocs.worldbank.org/en/doc/74e8be41ceb20fa0da750cda2f6b9e4e-0050012026/"
        "related/CMO-Historical-Data-Monthly.xlsx")
WALLEX = "https://api.wallex.ir/v1/udf/history"
GOOD_SERIES = {
    "usd": ("USD_IR", "TOMAN/USD", "free_market_estimate"),
    "aed": ("AED_IR", "TOMAN/AED", "derived_fx_reference"),
    "gold-18k": ("GOLD_IR", "TOMAN/gram_18k", "open_market_estimate"),
    "coin-emami": ("COIN_IR", "TOMAN/Emami_coin", "open_market_estimate"),
    "usdt": ("USDT_IR", "TOMAN/USDT", "multi_venue_estimate"),
}
N_METHOD = "Vendor mean within a UTC calendar day. Historical component feeds and weights may vary."
N_RIGHTS = "NerkhAra permits API use with attribution, link and time. Underlying publisher redistribution rights open."
BRENT_RIGHTS = "EIA U.S. Government data. Cite EIA and FRED distribution."
PINK_RIGHTS = "World Bank dataset terms and original contributor rights apply. Do not republish the full vendor workbook."
W_RIGHTS = "Public chart read route observed. Exchange dataset redistribution and production entitlement unconfirmed."
JOBS = (*GOOD_SERIES, "wallex-usdt", "eia-brent", "global-gold", "pink-brent")


def at_midnight(d):
    return datetime.combine(d, datetime.min.time(), tzinfo=UTC).isoformat()


def daily(label: str, value, detail=None):
    d = day(label)
    return Point(label, at_midnight(d), at_midnight(d + timedelta(days=1)), value, detail)


def _loads(raw):
    def invalid(x):
        raise DataError(f"invalid numeric token {x}")
    return json.loads(raw, parse_float=Decimal, parse_constant=invalid)


def _positive(value):
    val = amount(value)
    if Decimal(val) <= 0:
        raise DataError("price must be positive")
    return val


def nerkhara(raw, job, received):
    body = _loads(raw)
    if (body["api"] != "nerkhara/v1" or body["documentation"] != NERKHARA_DOCS
            or body["id"] != job or body["unit"] != "toman"
            or "UTC day" not in body["point"]):
        raise DataError("NerkhAra history identity, unit or methodology changed")
    generated_text = body["generated_utc"]
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?", generated_text):
        generated_text += "Z"
    generated = utc(generated_text)
    if generated > utc(received):
        raise DataError("NerkhAra generated time is in the future")
    rows = body["points"]
    if not isinstance(rows, list) or not rows or len(rows) > 20000:
        raise DataError("unsupported history size")
    labels = [r[0] for r in rows]
    if labels != sorted(set(labels)) or labels[0] != body["first"] or labels[-1] != body["last"]:
        raise DataError("NerkhAra history coverage or order mismatch")
    points = []
    for label, value in rows:
        d = day(label)
        if d > generated.date():
            raise DataError("NerkhAra contains a future period")
        if d < generated.date():
            points.append(daily(label, _positive(value)))
    variable, unit, regime = GOOD_SERIES[job]
    series = Series(f"nerkhara.{job}.utc-daily", "nerkhara", variable, unit, "daily", regime,
                    "indicative_aggregate", N_METHOD, "NerkhAra https://nerkhara.com", N_RIGHTS)
    return series, points, {"publisher_generated_at": generated.isoformat(),
                            "skipped_partial_days": len(rows)-len(points)}


def wallex_url(first, last):
    start, end = day(first), day(last)
    if end < start or (end-start).days > 365:
        raise ValueError("Wallex windows must contain 1 to 366 UTC dates")
    ts = lambda d: int(datetime.combine(d, datetime.min.time(), tzinfo=UTC).timestamp())
    query = urlencode({"symbol":"USDTTMN","resolution":"D","from":ts(start),"to":ts(end)})
    return f"{WALLEX}?{query}"


def wallex(raw, first, last, received):
    body = _loads(raw)
    series = Series("wallex.usdt.ohlcv.utc-daily", "wallex", "USDT_IR", "TOMAN/USDT",
                    "daily", "domestic_venue", "observed_candle",
                    "Publisher daily OHLCV. Value is close. No publication or matching status inferred.",
                    "Wallex public USDTTMN history", W_RIGHTS)
    if body["s"] == "no_data":
        return series, [], {"publisher_state": "no_data", "skipped_partial_days": 0}
    if body["s"] != "ok":
        raise DataError("Wallex history reports an API error")
    columns = [body[name] for name in ("t","o","h","l","c","v")]
    if not all(isinstance(values, list) for values in columns) or len(columns[0]) > 366:
        raise DataError("Wallex response exceeds the bounded window")
    points = []
    skipped = 0
    off_grid = []
    previous = None
    for ts,o,h,l,c,v in zip(*columns,strict=True):
        if type(ts) is not int or (previous is not None and ts <= previous):
            raise DataError("Wallex history timestamps must increase")
        previous = ts
        d = datetime.fromtimestamp(ts,UTC).date()
        if not day(first) <= d <= day(last):
            raise DataError("Wallex candle falls outside request window")
        if ts % 86400:
            off_grid.append(datetime.fromtimestamp(ts,UTC).isoformat())
            continue
        o,h,l,c,v = _positive(o),_positive(h),_positive(l),_positive(c),amount(v)
        if (Decimal(l)>min(Decimal(o),Decimal(c)) or Decimal(h)<max(Decimal(o),Decimal(c))
                or Decimal(v)<0):
            raise DataError("inconsistent Wallex candle bounds or volume")
        if d >= utc(received).date():
            skipped += 1
            continue
        points.append(daily(d.isoformat(),c,{"open":o,"high":h,"low":l,"provider_volume":v,"volume_unit":None,
                                           "trading_status":"unknown"}))
    return series, points, {"publisher_state": "ok", "skipped_partial_days":skipped,
                            "quarantined_off_grid_timestamps":off_grid}


def eia(raw, received):
    series = Series("eia.brent.daily", "eia-fred-brent", "OIL_GLOBAL", "USD/barrel",
                    "daily", "europe_brent_spot_fob", "external_observed_reference",
                    "Published EIA observation date, latest retrieval vintage. UTC day boundary is a storage convention.",
                    "U.S. Energy Information Administration, via FRED DCOILBRENTEU", BRENT_RIGHTS)
    rows = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))
    if rows.fieldnames != ["observation_date","DCOILBRENTEU"]:
        raise DataError("unexpected EIA/FRED CSV columns")
    result = []
    for row in rows:
        label = row["observation_date"]
        if day(label) >= utc(received).date():
            continue
        v = row["DCOILBRENTEU"]
        result.append(daily(label, None if v in {"",".","NA"} else _positive(v)))
    return series, result, {}


def pink(raw, job, received):
    from openpyxl import load_workbook

    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        if len(z.infolist()) > 200 or sum(x.file_size for x in z.infolist()) > 25_000_000:
            raise DataError("Pink Sheet file exceeds workbook budget")
    label, unit, displayed, variable = (("Gold","USD/troy_oz","($/troy oz)","GOLD_GLOBAL")
        if job == "global-gold" else ("Crude oil, Brent","USD/barrel","($/bbl)","OIL_GLOBAL"))
    series = Series(f"worldbank.pink.{job}.monthly", "worldbank-pink-sheet", variable, unit,
                    "monthly", "international_commodity_reference", "external_benchmark",
                    "Published nominal USD monthly mean. Latest edition, no historical availability inferred.",
                    "World Bank Commodity Price Data (The Pink Sheet)", PINK_RIGHTS)
    book=load_workbook(io.BytesIO(raw),read_only=True,data_only=True,keep_links=False)
    try:
        rows=iter(book["Monthly Prices"].iter_rows(values_only=True))
        header=[next(rows) for _ in range(6)]
        cols=[i for i,value in enumerate(header[4]) if value==label]
        if len(cols)!=1 or header[5][cols[0]]!=displayed or not str(header[3][0]).startswith("Updated on "):
            raise DataError("Pink Sheet title or unit mismatch")
        index=cols[0]
        result=[]
        for row in rows:
            if not row[0]:
                continue
            m=re.fullmatch(r"(\d{4})M(0[1-9]|1[0-2])",str(row[0]))
            if not m:
                raise DataError("unknown Pink Sheet monthly period")
            d=date(int(m[1]),int(m[2]),1)
            end=d+timedelta(days=calendar.monthrange(d.year,d.month)[1])
            if end>utc(received).date():
                continue
            val=row[index]
            val=None if val in {None,"…","...",""} else _positive(str(val))
            result.append(Point(d.isoformat(),at_midnight(d),at_midnight(end),val))
        return series,result,{"workbook_edition":header[3][0]}
    finally:
        book.close()


def collect(db, job, *, first=None, last=None, settings=None, fetcher=fetch_exact, clock=lambda: datetime.now(UTC)):
    if job not in JOBS:
        raise ValueError("unknown historical source")
    settings=settings or Settings.read()
    if job=="wallex-usdt":
        if first is None or last is None:
            raise ValueError("Wallex requires a bounded --from and --to date")
        if day(last)>=utc(clock()).date():
            raise ValueError("Wallex --to must be a completed UTC day")
        url=wallex_url(first,last)
    else:
        if first or last:
            raise ValueError("from/to only apply to the bounded Wallex endpoint")
        url=f"{NERKHARA}{job}.json" if job in GOOD_SERIES else BRENT if job=="eia-brent" else PINK
    mime=("text/csv","application/csv","text/plain") if job=="eia-brent" else (
        ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","application/octet-stream")
        if job in {"global-gold","pink-brent"} else ("application/json",))
    raw=fetcher(url,replace(settings,max_bytes=max(settings.max_bytes,1_100_000)),mime)
    received=utc(clock())
    try:
        if job in GOOD_SERIES:
            series,points,extra=nerkhara(raw,job,received)
        elif job=="wallex-usdt":
            series,points,extra=wallex(raw,first,last,received)
        elif job=="eia-brent":
            series,points,extra=eia(raw,received)
        else:
            series,points,extra=pink(raw,job,received)
        if not points and not (job=="wallex-usdt" and extra.get("publisher_state")=="no_data"):
            raise DataError("source yielded no eligible observations")
        outcome=ingest(db,series,points,source_url=url,received_at=received,raw=raw)
    except (TypeError,KeyError,IndexError,ArithmeticError,ValueError,zipfile.BadZipFile) as exc:
        if isinstance(exc,DataError):
            raise
        raise DataError(f"invalid {job} historical data: {exc}") from exc
    return outcome | extra | {"status":"stored","job":job,"request_first":first,"request_last":last,
                              "null_values":sum(p.value is None for p in points)}
