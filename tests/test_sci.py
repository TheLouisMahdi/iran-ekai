"""Explicit synthetic document fixtures followed by parser and failure regressions."""

import io
import json
from datetime import UTC, datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest import TestCase

from openpyxl import Workbook
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from iran_ekai import domestic
from iran_ekai.domestic_records import digest
from iran_ekai.pipeline import DataError, RetrievalError
from iran_ekai.sci import MEHR, SCI, parse_document, parse_mehr, publication_url

NOW = datetime(2026, 11, 29, 9, 30, tzinfo=UTC)
MEHR_URL = "https://www.mehrnews.com/news/123456/example"
SCI_ROOT = "https://amar.org.ir/Portals/0/Example/"
ARTICLE = f"""
<html><link rel="canonical" href="{MEHR_URL}">
<meta property="article:published_time" content="2026-10-28T12:18:02Z">
<meta property="article:modified" content="2026-10-28T12:19:53Z">
<li class="date">۶ آبان ۱۴۰۵، ۱۵:۴۸</li>
<div itemprop="articleBody">مرکز آمار ایران شاخص قیمت در مهر ماه ۱۴۰۵ را اعلام کرد که بر این اساس
شاخص قیمت مصرف‌کننده خانوارهای کشور به عدد ۱۲۳٫۴ رسیده است که نسبت به ماه قبل
۲٫۵ درصد افزایش، نسبت به ماه مشابه سال قبل ۹٫۲ درصد افزایش و در ۱۲ ماهه منتهی
به ماه جاری نسبت به دوره مشابه سال قبل ۸٫۲ درصد افزایش داشته است.</div></html>
""".encode()


def workbook_bytes(value):
    w = Workbook()
    w.active.title = "شاخص"
    w.active["B4"] = value
    result = io.BytesIO()
    w.save(result)
    w.close()
    return result.getvalue()


def pdf_bytes():
    writer = PdfWriter()
    page = writer.add_blank_page(width=400, height=300)
    font = DictionaryObject({NameObject("/Type"):NameObject("/Font"),
                             NameObject("/Subtype"):NameObject("/Type1"),
                             NameObject("/BaseFont"):NameObject("/Courier")})
    page[NameObject("/Resources")] = DictionaryObject({
        NameObject("/Font"):DictionaryObject({NameObject("/F1"):font})})
    content = DecodedStreamObject()
    content.set_data(b"BT /F1 12 Tf 45 250 Td (All items) Tj 120 0 Td (120.5) Tj ET")
    page[NameObject("/Contents")] = content
    output = io.BytesIO()
    writer.write(output)
    writer.close()
    return output.getvalue()


def manifest(raw, fmt):
    mapping = {"sheet":"شاخص","cell":"B4"} if fmt == "xlsx" else {"page":1,"label":"All items","column":1}
    return {
        "official_url":SCI_ROOT+"example."+fmt, "file_sha256":digest(raw), "format":fmt,
        "base_year_jalali":1400, "methodology_id":"test", "methodology":"Synthetic fixture",
        "publication_date_persian":"۱۴۰۵/۰۸/۰۶", "publication_timestamp":"2026-10-28T12:18:02Z",
        "source_evidence":"Synthetic mapping", "data_rights":"Test only",
        "rows":[{"period":"1405-07","group":"all_items","region":"IRN","metric":"index"}|mapping],
    }


class SCITests(TestCase):
    def test_mehr_republication_not_the_original(self):
        records, meta = parse_mehr(ARTICLE, MEHR_URL, NOW, 45)
        self.assertEqual(len(records),5)
        self.assertEqual(meta["classification"], "official_statistics_republication")
        self.assertEqual(meta["upstream_id"], SCI)
        self.assertEqual(meta["secondary_published_display"], "۶ آبان ۱۴۰۵، ۱۵:۴۸")
        self.assertEqual(meta["secondary_pub_date_jalali"],"1405-08-06")
        self.assertIsNone(meta["base_year_jalali"])
        self.assertIsNone(meta["official_published_at"])
        self.assertEqual(records[1]["payload"]["value"],"123.4")
        self.assertEqual(records[1]["payload"]["available_at"],"2026-10-28T12:19:53Z")

    def test_mehr_checks_attribution_url_and_freshness(self):
        _, ctx = parse_mehr(ARTICLE, MEHR_URL, NOW, 20)
        self.assertEqual(ctx["observations"][0]["freshness"],"stale")
        with self.assertRaises(DataError):
            parse_mehr(ARTICLE, MEHR_URL.replace("123456","123457"), NOW, 45)
        with self.assertRaises(DataError):
            parse_mehr(ARTICLE.replace("مرکز آمار ایران".encode(),b"unknown"), MEHR_URL, NOW, 45)

    def test_xlsx_mappings_keep_provenance_and_base_year(self):
        raw=workbook_bytes("۱۲۳٫۴")
        m=manifest(raw,"xlsx")
        rows, meta=parse_document(raw,m["official_url"],m,NOW,45,acquired_directly=False)
        self.assertEqual(rows[-1]["payload"]["value"],"123.4")
        self.assertIn(".1400.",rows[-1]["payload"]["metric_id"])
        self.assertEqual(meta["distribution"],"user_assisted_import")
        self.assertEqual(meta["official_date_persian"],"۱۴۰۵/۰۸/۰۶")
        self.assertEqual(meta["official_date_gregorian"],"2026-10-28")
        self.assertEqual(meta["observations"][0]["locator"],"شاخص!B4")
        rebased,_=parse_document(raw,m["official_url"],m|{"base_year_jalali":1395},NOW,45,acquired_directly=False)
        self.assertNotEqual(rows[-1]["id"],rebased[-1]["id"])

    def test_pdf_exact_reviewed_layout(self):
        raw=pdf_bytes()
        m=manifest(raw,"pdf")
        rows, meta=parse_document(raw,m["official_url"],m,NOW,45,acquired_directly=True)
        self.assertEqual(rows[-1]["payload"]["value"],"120.5")
        self.assertEqual(meta["official_published_at"],"2026-10-28T12:18:02Z")
        self.assertEqual(meta["observations"][0]["locator"],"PDF page 1, All items, column 1")

    def test_checksum_and_calendar_are_enforced(self):
        raw=workbook_bytes(120.0)
        m=manifest(raw,"xlsx")
        for changed in [{"file_sha256":"0"*64},{"publication_date_persian":"۱۴۰۵/۰۸/۰۷"},
                        {"publication_date_persian":"۱۴۰۵/۰۷/۰۱","publication_timestamp":None}]:
            with self.subTest(changed=changed), self.assertRaises(DataError):
                parse_document(raw,m["official_url"],m|changed,NOW,45,acquired_directly=False)

    def test_malicious_or_unapproved_publication_urls_declined(self):
        for wrong in ("https://amar.org.ir.evil.example/Portals/0/X/y.pdf",
                      "https://amar.org.ir/Portals/0/X/%2e%2e/y.pdf",
                      "https://amar.org.ir@other/Portals/0/X/y.pdf",
                      "https://amar.org.ir/Portals/0/X/y.pdf#fragment"):
            with self.subTest(wrong=wrong), self.assertRaises(ValueError):
                publication_url(wrong,SCI,file_ext=".pdf")

    def test_sci_retrieval_failure_does_not_touch_irrelevant_sources(self):
        with TemporaryDirectory() as tmp:
            args=SimpleNamespace(config=None,policy=None,source=SCI,allow_republication=False,
                file=None,url=None,halt_notice=None,manifest=Path(tmp)/"manifest.json",db=Path(tmp)/"db.sqlite")
            m=manifest(workbook_bytes("100"),"xlsx")
            args.manifest.write_text(json.dumps(m),encoding="utf-8")
            called=[]
            def fail(url,*_):
                called.append(url)
                raise RetrievalError("HTTP 503")
            with self.assertRaisesRegex(RetrievalError,"503"):
                domestic.run(args,fetcher=fail)
            self.assertEqual(called,[m["official_url"]])
            self.assertFalse(args.db.exists())

    def test_secondary_needs_explicit_opt_in(self):
        args = SimpleNamespace(config=None,policy=None,source=MEHR,allow_republication=False)
        with self.assertRaisesRegex(ValueError,"explicit opt-in"):
            domestic.run(args)
