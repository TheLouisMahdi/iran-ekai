"""SCI CPI originals, authorized local files, and an explicitly secondary Mehr report."""

import io
import json
import re
import zipfile
from datetime import datetime, timedelta
from decimal import Decimal
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

from . import persian
from .domestic_records import canonical, canonical_bytes, citation, digest, record_id
from .pipeline import DataError
from .timebase import iso, utc

SCI = "statistical-center-iran"
MEHR = "mehr-sci-cpi"
METRICS = {"index": "index", "mom": "percent", "yoy": "percent", "avg12": "percent"}
METHODS = {
    "index": "CPI level relative to the published base period",
    "mom": "Percent change against the prior month",
    "yoy": "Percent change against the same month of the previous Solar Hijri year",
    "avg12": "Percent change of the trailing 12-month mean against the preceding 12-month mean",
}
MAX_DOCUMENT = 8_000_000
MEHR_RIGHTS = "Publisher article rights reserved; attributed numeric facts only in shared evidence."


def publication_url(url: str, source: str, *, file_ext=None) -> str:
    if not isinstance(url, str) or not url.isascii() or any(x.isspace() for x in url):
        raise ValueError("encode publication URL as HTTPS with ASCII percent escapes")
    parsed = urlsplit(url)
    path = unquote(parsed.path)
    if (parsed.scheme != "https" or parsed.query or parsed.fragment
            or ".." in path.split("/") or "\\" in path or "//" in path):
        raise ValueError("invalid publication URL")
    if source == MEHR and parsed.netloc == "www.mehrnews.com" and re.fullmatch(
        r"/news/[0-9]{5,12}/[^/]+", path
    ):
        return url
    if source == SCI and parsed.netloc in {"amar.org.ir", "www.amar.org.ir"} and re.fullmatch(
        r"/Portals/[0-9]+/(?:[^/]+/)+[^/]+\.(?:pdf|xlsx)", path, flags=re.I
    ) and Path(path).suffix.lower() == file_ext:
        return url
    raise ValueError("source URL is outside the approved publication route")


class MehrArticle(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = {}
        self.parts = []
        self.body_depth = 0
        self.in_time = False
        self.display = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta" and attrs.get("property") in {"article:published_time", "article:modified"}:
            self.meta[attrs["property"]] = attrs.get("content")
        if tag == "link" and attrs.get("rel") == "canonical":
            self.meta["canonical"] = attrs.get("href")
        if tag == "div":
            if self.body_depth:
                self.body_depth += 1
            elif attrs.get("itemprop") == "articleBody":
                self.body_depth = 1
        if tag == "li" and attrs.get("class") == "date" and not self.display:
            self.in_time = True

    def handle_endtag(self, tag):
        if tag == "div" and self.body_depth:
            self.body_depth -= 1
        if tag == "li":
            self.in_time = False

    def handle_data(self, data):
        if self.body_depth:
            self.parts.append(data)
        if self.in_time:
            self.display.append(data)


def stats_records(cit, rows, published, retrieved, metadata, max_days):
    records, series = [cit], []
    now_day = persian.tehran_day(utc(retrieved))
    for row in rows:
        match = re.fullmatch(r"(1[2345][0-9]{2})-(0[1-9]|1[0-2])", row["period"])
        if not match:
            raise DataError("period must be Solar Hijri YYYY-MM")
        start, end = persian.month_period(int(match[1]), int(match[2]))
        metric, value, group, region = (row[k] for k in ("metric", "value", "group", "region"))
        if end > now_day or (published is not None and end > persian.tehran_day(utc(published))):
            raise DataError("completed CPI month is newer than publication or retrieval")
        if metric not in METRICS or not all(re.fullmatch(r"[a-zA-Z0-9_.:-]{1,45}", x) for x in (group, region)):
            raise DataError("invalid metric, group or geography")
        val = persian.number(str(value))
        base = metadata["base_year_jalali"]
        if (metric == "index" and val <= 0) or (metric != "index" and val <= -100) or abs(val) > 100000:
            raise DataError("implausible CPI value")
        dataset = f"sci.cpi.{metadata['methodology_id']}.{base or 'unconfirmed'}.{metric}.{group}.{region}"
        key = record_id(cit["id"], dataset, row["period"])
        records.append(canonical(
            "economic_observation", key, metric_id=dataset, geography=region,
            period_start=start.isoformat(), period_end=end.isoformat(), unit=METRICS[metric],
            value=format(val, "f"), missing_reason=None,
            availability_status="contemporaneous" if published else "latest_only",
            available_at=published, revision=metadata["revision_date"],
            source_id=cit["payload"]["source_id"], retrieved_at=cit["payload"]["retrieved_at"],
            citations=[cit["id"]],
        ))
        age = (now_day - end).days
        series.append({"record_id": key, "period_jalali": row["period"], "group": group, "region": region,
                       "metric": metric, "method": METHODS[metric], "locator": row["locator"],
                       "freshness": "fresh" if age <= max_days else "stale", "period_end_age_days": age})
    if not series:
        raise DataError("no CPI data found")
    metadata["observations"] = series
    metadata["period_max_age_days"] = max_days
    return records, metadata


def parse_mehr(raw: bytes, url: str, retrieved, max_days: int):
    publication_url(url, MEHR)
    a = MehrArticle()
    a.feed(raw.decode("utf-8"))
    expected = unquote(urlsplit(url).path)
    canonical_url = urlsplit(a.meta.get("canonical") or "")
    if (canonical_url.scheme != "https" or canonical_url.netloc != "www.mehrnews.com"
            or unquote(canonical_url.path) != expected):
        raise DataError("Mehr page canonical URI mismatch")
    body = persian.text(" ".join(a.parts))
    pattern = (
        r"مرکز آمار ایران شاخص قیمت در (\S+) ماه (1[34]\d{2}) را اعلام کرد که بر این اساس "
        r"شاخص قیمت مصرف کننده خانوارهای کشور به عدد ([\d.٫]+) رسیده است که نسبت به ماه قبل "
        r"([\d.٫]+) درصد افزایش، نسبت به ماه مشابه سال قبل ([\d.٫]+) درصد افزایش و "
        r"در 12 ماهه منتهی به ماه جاری نسبت به دوره مشابه سال قبل ([\d.٫]+) درصد افزایش"
    )
    m = re.search(pattern, body)
    if not m or m[1] not in persian.MONTHS:
        raise DataError("unsupported or missing SCI-attributed headline in Mehr")
    published = utc(a.meta["article:published_time"])
    modified = utc(a.meta.get("article:modified") or published)
    if not published <= modified <= utc(retrieved):
        raise DataError("secondary publication timestamps are out of order")
    period = f"{m[2]}-{persian.MONTHS.index(m[1]) + 1:02}"
    _, month_end = persian.month_period(int(m[2]), persian.MONTHS.index(m[1]) + 1)
    if persian.tehran_day(published) < month_end:
        raise DataError("release precedes the observation period")
    fields = {"index": m[3], "mom": m[4], "yoy": m[5], "avg12": m[6]}
    rows = [{"period": period, "group": "all_items", "region": "IRN", "metric": name,
             "value": value, "locator": "Paragraph 1 of articleBody"} for name, value in fields.items()]
    group_match = re.search(
        r"تورم ماهانه برای گروه های عمده «خوراکی ها، آشامیدنی ها و دخانیات» ([\d.٫]+) درصد "
        r"و برای گروه عمده «کالاهای غیرخوراکی و خدمات» ([\d.٫]+) درصد", body)
    if group_match:
        for group, value in zip(("food_beverages_tobacco", "nonfood_services"), group_match.groups(), strict=True):
            rows.append({"period": period, "group": group, "region": "IRN", "metric": "mom", "value": value,
                         "locator": "Monthly inflation groups in articleBody"})
    cit = citation(MEHR, "Mehr News Agency, citing the Statistical Center of Iran", url, digest(raw),
                   retrieved, "SCI release reproduced as attributed figures", MEHR_RIGHTS)
    metadata = {
        "source_id": MEHR, "upstream_id": SCI, "classification": "official_statistics_republication",
        "distribution": "publisher_article", "base_year_jalali": None,
        "methodology_id": "headline_republished", "official_source_url": None,
        "official_published_at": None, "official_date_persian": None,
        "secondary_published_at": iso(published), "secondary_modified_at": iso(modified),
        "secondary_pub_date_gregorian": persian.tehran_day(published).isoformat(),
        "secondary_pub_date_jalali": persian.solar_hijri(persian.tehran_day(published)),
        "secondary_published_display": " ".join(" ".join(a.display).split()) or None,
        "revision_date": persian.tehran_day(modified).isoformat(), "data_rights": MEHR_RIGHTS,
    }
    # The latest article body is known at modification time. The original SCI vintage remains unknown.
    return stats_records(cit, rows, iso(modified), retrieved, metadata, max_days)


def _input_spec(manifest: dict, raw: bytes, url: str, acquired_directly: bool) -> dict:
    required = {"official_url", "file_sha256", "base_year_jalali", "methodology_id",
                "methodology", "publication_date_persian", "publication_timestamp", "format",
                "source_evidence", "data_rights", "rows"}
    if not required <= manifest.keys() or manifest["format"] not in {"xlsx", "pdf"}:
        raise DataError("incomplete or unsupported SCI document manifest")
    publication_url(url, SCI, file_ext="." + manifest["format"])
    if url != manifest["official_url"] or manifest["file_sha256"] != digest(raw):
        raise DataError("SCI URL or reviewed file checksum mismatch")
    base = manifest["base_year_jalali"]
    if type(base) is not int or not 1200 <= base <= 1500:
        raise DataError("SCI document requires an explicit base year")
    if (not isinstance(manifest["methodology_id"], str)
        or not re.fullmatch(r"[a-zA-Z0-9_.-]{1,32}", manifest["methodology_id"])
        or not all(isinstance(manifest[key], str) and manifest[key].strip()
                   for key in ("methodology", "source_evidence", "data_rights"))):
        raise DataError("SCI methodology, evidence and usage rights are required")
    day = persian.gregorian(manifest["publication_date_persian"])
    display = manifest["publication_timestamp"]
    at = None if display is None else utc(display)
    if at is not None and persian.tehran_day(at) != day:
        raise DataError("document timestamp and original publication date disagree")
    rows = manifest["rows"]
    if not isinstance(rows, list) or not 1 <= len(rows) <= 5000:
        raise DataError("SCI document must map between one and 5000 observed cells")
    return {
        "source_id": SCI, "upstream_id": SCI, "classification": "official_statistics",
        "distribution": "direct_origin" if acquired_directly else "user_assisted_import",
        "official_source_url": url, "official_published_at": iso(at) if at else None,
        "official_date_persian": manifest["publication_date_persian"],
        "official_date_gregorian": day.isoformat(), "base_year_jalali": base,
        "revision_date": day.isoformat(), "methodology_id": manifest["methodology_id"],
        "methodology": manifest["methodology"], "source_evidence": manifest["source_evidence"],
        "file_sha256": manifest["file_sha256"], "data_rights": manifest["data_rights"],
    }


def _xlsx_rows(raw, selections):
    from openpyxl import load_workbook
    with zipfile.ZipFile(io.BytesIO(raw)) as zipped:
        info = zipped.infolist()
        if len(info) > 4000 or sum(i.file_size for i in info) > 64_000_000 or any(
            "vbaproject" in i.filename.lower() or i.filename.startswith("xl/externalLinks/") for i in info
        ):
            raise DataError("workbook complexity, macro or external link rejected")
    book = load_workbook(io.BytesIO(raw), read_only=True, data_only=True, keep_links=False)
    try:
        for r in selections:
            sheet, cell = r["sheet"], r["cell"]
            if not re.fullmatch(r"[A-Z]{1,3}[1-9][0-9]{0,4}", cell):
                raise DataError("invalid workbook cell coordinate")
            value = book[sheet][cell].value
            if type(value) not in {int, float, str, Decimal}:
                raise DataError("missing or nonnumeric workbook value")
            yield r | {"value": value, "locator": f"{sheet}!{cell}"}
    finally:
        book.close()


def _pdf_rows(raw, selections):
    from pypdf import PdfReader
    from pypdf.errors import PyPdfError
    try:
        doc = PdfReader(io.BytesIO(raw), strict=True)
    except PyPdfError as exc:
        raise DataError("invalid CPI PDF structure") from exc
    if doc.is_encrypted or len(doc.pages) > 250:
        raise DataError("encrypted or oversized PDF")
    pages = {}
    for r in selections:
        page, label, column = r["page"], persian.text(r["label"]), r["column"]
        if type(page) is not int or not 1 <= page <= len(doc.pages) or type(column) is not int or column < 1:
            raise DataError("invalid one-based PDF page or numeric column")
        if page not in pages:
            pages[page] = doc.pages[page - 1].extract_text(extraction_mode="layout").splitlines()
        matching = []
        for line in pages[page]:
            cells = re.split(r"\s{2,}", line.strip())
            labels = [i for i, value in enumerate(cells) if persian.text(value) == label]
            if len(labels) == 1:
                matching.append([c for i, c in enumerate(cells) if i != labels[0]])
        if len(matching) != 1 or column > len(matching[0]):
            raise DataError("ambiguous or missing PDF row; select a reviewed workbook or inspect layout")
        yield r | {"value": matching[0][column - 1], "locator": f"PDF page {page}, {label}, column {column}"}


def parse_document(raw, url, manifest, retrieved: datetime, max_days: int, *, acquired_directly: bool):
    if len(raw) > MAX_DOCUMENT:
        raise DataError("document exceeds the maximum import size")
    metadata = _input_spec(manifest, raw, url, acquired_directly)
    published = metadata["official_published_at"]
    if (metadata["revision_date"] > persian.tehran_day(retrieved).isoformat()
            or (published is not None and utc(published) > utc(retrieved))):
        raise DataError("SCI publication date is in the future")
    metadata["manifest_sha256"] = digest(canonical_bytes(manifest))
    cit = citation(SCI, "Statistical Center of Iran", url, digest(raw), retrieved,
                   f"CPI {manifest['format']} / {metadata['manifest_sha256']}", manifest["data_rights"])
    parser = _xlsx_rows if manifest["format"] == "xlsx" else _pdf_rows
    try:
        rows = list(parser(raw, manifest["rows"]))
    except (ValueError, KeyError, IndexError, TypeError, ArithmeticError, zipfile.BadZipFile) as exc:
        if isinstance(exc, DataError):
            raise
        raise DataError("SCI file failed to match the reviewed mapping") from exc
    for row in rows:
        if not isinstance(row["period"], str) or not re.fullmatch(r"1[2345]\d{2}-(?:0[1-9]|1[0-2])", row["period"]):
            raise DataError("SCI manifest period requires YYYY-MM")
        year, month = map(int, row["period"].split("-"))
        if persian.month_period(year, month)[1].isoformat() > metadata["revision_date"]:
            raise DataError("SCI period ends after the published date")
    return stats_records(cit, rows, metadata["official_published_at"], retrieved, metadata, max_days)


def read_manifest(path):
    with path.open("rb") as stream:
        raw = stream.read(1_000_001)
    if len(raw) > 1_000_000:
        raise DataError("manifest exceeds the byte limit")
    document = json.loads(raw)
    if not isinstance(document, dict):
        raise DataError("expected a JSON object")
    return document
