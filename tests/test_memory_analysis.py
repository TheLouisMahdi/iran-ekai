from datetime import date,timedelta
from unittest import TestCase

from iran_ekai import analysis


def dates(values,offset=0):
    base=date(2026,1,1)+timedelta(days=offset)
    return {(base+timedelta(days=i)).isoformat():x for i,x in enumerate(values)}


class AnalysisTests(TestCase):
    def test_return_does_not_cross_closed_or_missing_day(self):
        rows=[{"period":k,"value":v} for k,v in dates([100,110,None,120,132]).items()]
        self.assertEqual(analysis.daily_returns(rows),{"2026-01-02":0.1,"2026-01-05":0.1})
        with self.assertRaisesRegex(ValueError,"duplicate"):
            analysis.daily_returns(rows+[rows[0]])

    def test_positive_lag_means_left_leads(self):
        x=[1.0,5.0,-2.0,9.0,8.0,3.0]
        assoc=analysis.lead_lag(dates(x),dates(x,offset=2),3)["results"]
        line=next(v for v in assoc if v["lag_calendar_days"]==2)
        self.assertEqual((line["n"],line["pearson"]),(6,1.0))

    def test_pearson_reports_sample_and_undefined_variance(self):
        one=analysis.lead_lag(dates([1,1,1,1]),dates([2,3,4,5]),0)["results"][0]
        self.assertEqual(one["n"],4)
        self.assertIsNone(one["pearson"])

    def test_rolling_windows_require_contiguous_dates(self):
        returns=dates([0,.1,.2,.3,.4])
        del returns["2026-01-03"]
        windows=analysis.rolling_volatility(returns,2)
        self.assertEqual(len(windows),2)
        self.assertAlmostEqual(windows[0]["volatility"],.1/(2**.5))

    def test_event_window_excludes_event_from_baseline_and_benchmark_aligns(self):
        obs=dates([.04,.04,.04,.04,.10,.15])
        benchmark=dates([.02,.02,.02,.02,.02,.02])
        result=analysis.event_window(obs,obs,"2026-01-05",pre=4,post=1,
                                     benchmark=benchmark,baseline_benchmark=benchmark)
        self.assertEqual((result["baseline_n"],result["post_n"]),(4,2))
        self.assertAlmostEqual(result["baseline_mean"],.02)
        self.assertAlmostEqual(result["cumulative_abnormal_return_sum"],.17)

    def test_insufficient_pre_event_vintage_abstains(self):
        data=dates([.04,.04,.04,.10])
        result=analysis.event_window(data,{},"2026-01-04",pre=3,post=0)
        self.assertEqual(result["status"],"insufficient_sample")
        self.assertEqual(result["baseline_n"],0)

    def test_regime_reference_uses_only_earlier_windows(self):
        data=dates([0,0,0,0,0,0,.1,-.1,.1,-.1])
        result=analysis.regime_changes(data,window=2,reference=3)
        highs=[r for r in result["changes"] if r["regime"]=="high"]
        self.assertEqual(highs[0]["last"],"2026-01-07")
        self.assertEqual(highs[0]["reference_mean"],0)

    def test_analogues_exclude_current_window_and_its_future(self):
        sample=dates([.01,.02,-.01,.06,.01,-.02]*8)
        limited={k:v for k,v in sample.items() if k<="2026-02-01"}
        a=analysis.analogues(sample,"2026-02-01",window=5,k=3)
        self.assertEqual(a,analysis.analogues(limited,"2026-02-01",window=5,k=3))
        self.assertEqual(a["status"],"descriptive")
        self.assertTrue(all(r["last"]<"2026-01-28" for r in a["nearest"]))
