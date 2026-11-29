from datetime import UTC,datetime,timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from iran_ekai import scheduler
from iran_ekai.pipeline import RetrievalError

NOW=datetime(2026,11,29,10,0,tzinfo=UTC)


class SchedulerTests(TestCase):
    def setUp(self):
        tmp=TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db=Path(tmp.name)/"scheduled.sqlite"
        self.now=NOW

    def run_tick(self,cfg,fn):
        return scheduler.tick(self.db,cfg,collector=fn,clock=lambda:self.now)

    def test_retry_recovers_and_does_not_advance_failed_cursor(self):
        cfg=scheduler.Config((scheduler.Job("wallex-usdt",86400,4,start="2024-01-01",window_days=2),),8,1,60,120)
        calls=[]
        def collect(_,source,settings,**window):
            calls.append(window)
            self.assertEqual(settings.attempts,1)
            if len(calls)==1:
                raise RetrievalError("HTTP 503")
            return {"status":"stored","rows":1,"last":window["first"]}
        self.assertEqual(self.run_tick(cfg,collect)["jobs"][0]["status"],"failed")
        self.assertEqual(self.run_tick(cfg,collect)["attempted"],0)
        self.now+=timedelta(seconds=60)
        success=self.run_tick(cfg,collect)["jobs"][0]
        self.assertEqual(calls[0],calls[1])
        self.assertEqual(success["missing_requested_days"],1)
        self.now+=timedelta(seconds=60)
        self.run_tick(cfg,collect)
        self.assertEqual(calls[-1]["first"],"2024-01-03")
        self.assertEqual(scheduler.health(self.db,cfg,self.now)["jobs"][0]["freshness"],"stale")

    def test_daily_budget_is_shared_and_resets(self):
        cfg=scheduler.Config((scheduler.Job("usd",60,4),scheduler.Job("aed",60,4)),1,2,60,120)
        def collect(*_args,**_kwargs):
            return {"status":"stored","rows":3,"last":"2026-11-28"}
        first=self.run_tick(cfg,collect)
        self.assertEqual(first["attempted"],1)
        self.assertEqual(first["jobs"][1]["reason"],"daily_quota")
        self.now+=timedelta(days=1)
        self.assertEqual(self.run_tick(cfg,collect)["attempted"],1)

    def test_lease_prevents_parallel_call_and_expires(self):
        cfg=scheduler.Config((scheduler.Job("usd",3600,4),),10,1,60,120)
        scheduler._init(self.db)
        claim,_=scheduler._claim(self.db,cfg.jobs[0],cfg,self.now)
        self.assertIsNotNone(claim)
        first=self.run_tick(cfg,lambda *_:self.fail("leased job unexpectedly launched"))
        self.assertEqual(first["attempted"],0)
        self.now+=timedelta(seconds=121)
        found=self.run_tick(cfg,lambda *_args,**_kw:{"status":"stored","rows":2,"last":"2026-11-28"})
        self.assertEqual(found["attempted"],1)

    def test_quota_response_does_not_immediately_retry(self):
        cfg=scheduler.Config((scheduler.Job("usd",60,4),),10,1,60,120)
        def refused(*_args,**_kw):
            raise RetrievalError("HTTP 429")
        result=self.run_tick(cfg,refused)["jobs"][0]
        self.assertTrue(result["next_due"].startswith("2026-11-29T11:00:00"))

    def test_one_day_window_reaches_latest(self):
        job=scheduler.Job("wallex-usdt",3600,10,start="2024-01-01",window_days=1)
        self.assertEqual(scheduler._window(job,{"cursor":"2026-11-27"},NOW),
                         {"first":"2026-11-28","last":"2026-11-28"})
