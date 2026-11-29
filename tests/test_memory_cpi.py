import hashlib
from datetime import UTC,datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from iran_ekai.cpi_memory import remember_cpi
from iran_ekai.memory import observations
from iran_ekai.pipeline import persist

DATA=b"fixture document bytes"
DIGEST=hashlib.sha256(DATA).hexdigest()
URL="https://www.mehrnews.com/news/123456/example"
NOW=datetime(2026,11,29,10,tzinfo=UTC)


class LegacyCpiTests(TestCase):
    def test_read_only_bridge_preserves_secondary_original_provenance_and_cutoff(self):
        with TemporaryDirectory() as td:
            db=Path(td)/"test.sqlite"
            records=[
                {"kind":"source_citation","id":"citation","payload":{"url":URL,"content_sha256":DIGEST,
                    "publisher":"Iranian secondary","license":"facts only"}},
                {"kind":"economic_observation","id":"observation","payload":{
                    "source_id":"mehr-sci-cpi","metric_id":"sci.cpi.r.mom","geography":"IRN",
                    "period_start":"2026-09-23","period_end":"2026-10-22","unit":"percent",
                    "value":"4.4","citations":["citation"],"available_at":"2026-10-28T12:19:53Z",
                    "revision":"2026-10-28"}},
            ]
            ctx={"observations":[{"record_id":"observation","method":"month over month","period_jalali":"1405-07"}],
                 "base_year_jalali":None,"methodology_id":"headline_republished"}
            n=persist(db,digest=DIGEST,raw=DATA,url=URL,observed=NOW.isoformat(),records=records,context=ctx)
            r=remember_cpi(db,n)["series"][0]
            output=observations(db,r["series"],NOW)[0]
            self.assertEqual(output["value"],"4.4")
            self.assertEqual(output["detail"]["period_jalali"],"1405-07")
            self.assertEqual(output["period_start"],"2026-09-22T20:30:00.000000Z")
            self.assertEqual(observations(db,r["series"],"2026-10-28T12:19:54Z"),[])
            self.assertEqual(remember_cpi(db,n)["series"][0]["unchanged"],1)

    def test_comparative_cpi_does_not_enter_domestic_import_implicitly(self):
        with TemporaryDirectory() as td:
            db=Path(td)/"test.sqlite"
            records=[
                {"kind":"source_citation","id":"citation","payload":{"url":URL,"content_sha256":DIGEST,
                    "publisher":"WDI","license":"CC BY"}},
                {"kind":"economic_observation","id":"wdi","payload":{"source_id":"worldbank-wdi",
                    "metric_id":"FP.CPI.TOTL.ZG","geography":"IRN","period_start":"2025-01-01",
                    "period_end":"2025-12-31","unit":"percent","value":"42","citations":["citation"],
                    "available_at":None,"revision":"2026-01-01"}},
            ]
            n=persist(db,digest=DIGEST,raw=DATA,url=URL,observed=NOW.isoformat(),records=records)
            with self.assertRaisesRegex(ValueError,"eligible"):
                remember_cpi(db,n)
            self.assertTrue(remember_cpi(db,n,comparative=True)["series"][0]["series"].startswith("worldbank-wdi"))
