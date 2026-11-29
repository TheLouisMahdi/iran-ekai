import json
from datetime import UTC,datetime
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from iran_ekai import history, memory
from iran_ekai.pipeline import DataError

NOW=datetime(2026,11,29,10,tzinfo=UTC)
N={"api":"nerkhara/v1","documentation":history.NERKHARA_DOCS,
   "id":"usd","unit":"toman","point":"mean of readings in UTC day",
   "first":"2026-11-27","last":"2026-11-29","generated_utc":"2026-11-29T09:50:00",
   "points":[["2026-11-27",100.1],["2026-11-29",120]]}

def raw(o):
    return json.dumps(o).encode()

def ts(day):
    return int(datetime.fromisoformat(day).replace(tzinfo=UTC).timestamp())


class HistoryTests(TestCase):
    def test_finite_toman_history_drops_partial_day_and_does_not_fill_gap(self):
        s,p,info=history.nerkhara(raw(N),"usd",NOW)
        self.assertEqual(s.unit,"TOMAN/USD")
        self.assertEqual(s.classification,"indicative_aggregate")
        self.assertEqual(len(p),1)
        self.assertEqual(p[0].value,"100.1")
        self.assertEqual(info["skipped_partial_days"],1)

    def test_publisher_unit_and_identity_are_verified(self):
        for bad in ({"unit":"rial"},{"id":"usd-else"},{"generated_utc":"2026-11-30T00:00:00"}):
            with self.subTest(bad=bad),self.assertRaises(DataError):
                history.nerkhara(raw(N|bad),"usd",NOW)

    def test_wallex_quarantines_off_grid_timestamps_and_stores_native_close(self):
        data={"s":"ok","t":[ts("2026-11-22"),ts("2026-11-23")+3600],
              "o":["100","100"],"h":["103","103"],"l":["98","98"],"c":["101","101"],"v":["20","25"]}
        s,p,extra=history.wallex(raw(data),"2026-11-22","2026-11-23",NOW)
        self.assertEqual(s.unit,"TOMAN/USDT")
        self.assertEqual(p[0].value,"101")
        self.assertEqual(p[0].detail["trading_status"],"unknown")
        self.assertEqual(extra["quarantined_off_grid_timestamps"],["2026-11-23T01:00:00+00:00"])
        self.assertEqual(len(p),1)

    def test_wallex_range_is_bounded_and_candle_identity_checks(self):
        with self.assertRaises(ValueError):
            history.wallex_url("2021-01-01","2024-01-01")
        self.assertIn("symbol=USDTTMN",history.wallex_url("2020-01-01","2020-12-31"))
        data={"s":"ok","t":[ts("2026-11-22")],"o":["100"],"h":["98"],"l":["98"],"c":["101"],"v":["20"]}
        with self.assertRaisesRegex(DataError,"bounds"):
            history.wallex(raw(data),"2026-11-22","2026-11-23",NOW)

    def test_eia_nulls_remain_null_and_are_attributed(self):
        s,p,_=history.eia(b"observation_date,DCOILBRENTEU\n2026-11-25,71.2\n2026-11-26,\n",NOW)
        self.assertIn("U.S. Energy Information Administration",s.attribution)
        self.assertEqual([r.value for r in p],["71.2",None])

    def test_normal_entrypoint_persists_actual_fixed_route_and_known_at(self):
        with TemporaryDirectory() as td:
            db=Path(td)/"test.sqlite"
            urls=[]
            def fake(url,*_):
                urls.append(url)
                return raw(N)
            data=history.collect(db,"usd",fetcher=fake,clock=lambda:NOW)
            self.assertEqual(urls,[history.NERKHARA+"usd.json"])
            self.assertEqual(data["inserted"],1)
            self.assertEqual(memory.observations(db,data["series"],NOW)[0]["value"],"100.1")
