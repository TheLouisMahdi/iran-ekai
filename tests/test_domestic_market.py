"""Synthetic exchange data for regression tests, never operational evidence."""

import json
from datetime import UTC, datetime, timedelta
from unittest import TestCase

from iran_ekai.iran_market import VENUES, parse_usdt
from iran_ekai.pipeline import DataError
from iran_ekai.source_policy import Policy

NOW = datetime(2026, 11, 29, 9, 30, 6, tzinfo=UTC)
FRESH_MS = int((NOW - timedelta(seconds=10)).timestamp() * 1000)
STALE_MS = int((NOW - timedelta(minutes=60)).timestamp() * 1000)


def run(book, trades, source="nobitex", notice=None):
    return parse_usdt(json.dumps(book).encode(), json.dumps(trades).encode(), source,
                      book_received=NOW, trade_received=NOW, policy=Policy.read(), notice=notice)


def nbook(timestamp=FRESH_MS):
    return {"status":"ok", "lastUpdate":timestamp, "lastTradePrice":"999999",
            "bids":[["3010","5"],["3005","3"]], "asks":[["3020","6"],["3025","1"]]}


def ntrades(timestamp=FRESH_MS):
    return {"status":"ok","trades":[{"time":timestamp,"price":"3010","volume":"2","type":"sell"}]}


class MarketTests(TestCase):
    def test_fresh_trade_has_separate_clock_and_rial(self):
        _, records, meta = run(nbook(), ntrades())
        self.assertEqual(meta["trade_activity"], "recent_execution_observed")
        self.assertEqual(meta["trading_status"], "unknown")
        self.assertEqual(meta["spread_original"], "10")
        trade, book = (r["payload"] for r in records[-2:])
        self.assertEqual(trade["value"], "3010")
        self.assertEqual(trade["iranian_denomination"], "IRR")
        self.assertEqual(book["price_type"], "indicative")

    def test_stale_trade_survives_fresh_book_without_freshening(self):
        _, records, meta = run(nbook(), ntrades(STALE_MS))
        self.assertEqual(meta["trade_activity"], "no_recent_execution_verified")
        self.assertEqual(records[-2]["payload"]["freshness"], "stale")
        self.assertEqual(records[-1]["payload"]["freshness"], "fresh")

    def test_halted_market_protects_cached_prices(self):
        notice = {"source_id":"nobitex","symbol":"USDTIRT","status":"halted",
                  "url":"https://t.me/nobitexmarket/100",
                  "effective_from":(NOW - timedelta(seconds=5)).isoformat()}
        _, records, meta = run(nbook(), ntrades(), notice=notice)
        self.assertEqual(meta["trade_activity"], "published_restriction")
        self.assertEqual(meta["trading_status"], "halted")
        self.assertEqual([r["payload"]["freshness"] for r in records[-2:]], ["stale","stale"])

    def test_notice_conflict_is_visible(self):
        notice = {"source_id":"nobitex","symbol":"USDTIRT","status":"halted",
                  "url":"https://t.me/nobitexmarket/100",
                  "effective_from":(NOW - timedelta(minutes=1)).isoformat()}
        self.assertIn("conflicts", run(nbook(),ntrades(),notice=notice)[2]["trade_activity"])
        with self.assertRaises(DataError):
            run(nbook(),ntrades(),notice=notice|{"url":"https://t.me/another/100"})

    def test_empty_or_crossed_book_has_no_executable_signal(self):
        book = nbook()
        book["bids"] = [["4000","1"]]
        _, records, meta = run(book,ntrades())
        self.assertEqual(meta["book_condition"], "one_sided_or_crossed")
        self.assertIsNone(meta["spread_original"])
        self.assertEqual(len(records), 3)

    def test_future_timestamp_is_rejected(self):
        with self.assertRaisesRegex(DataError, "future"):
            run(nbook(), ntrades(int(NOW.timestamp() * 1000) + 20))

    def test_wallex_toman_and_no_book_clock(self):
        book = {"success":True,"result":{"bid":[{"price":"100","quantity":"2"}],
                                          "ask":[{"price":"101","quantity":"5"}]}}
        trade = {"symbol":"USDTTMN", "quantity":"3", "price":"100",
                 "timestamp":(NOW-timedelta(seconds=5)).isoformat()}
        trades = {"success":True,"result":{"latestTrades":[trade]}}
        _, records, meta = run(book,trades,"wallex")
        self.assertEqual(len(records),3)
        self.assertEqual(records[-1]["payload"]["iranian_denomination"],"TOMAN")
        self.assertIsNone(meta["book_timestamp"])
        self.assertEqual(meta["book_freshness"],"unknown")
        with self.assertRaisesRegex(DataError, "symbol"):
            run(book,{"success":True,"result":{"latestTrades":[trade|{"symbol":"USDTUSD"}]}},"wallex")

    def test_routes_are_read_only_and_fixed(self):
        self.assertTrue(all(book.startswith("https://") and trades.startswith("https://")
                            for _, _, _, book, trades in VENUES.values()))

    def test_tabdeal_public_trade_and_original_toman(self):
        book={"bids":[["100","1"]],"asks":[["102","2"]]}
        trades=[{"time":FRESH_MS,"qty":"3","price":"101","quoteQty":"uninterpreted"}]
        _, records, meta=run(book,trades,"tabdeal")
        self.assertEqual(records[-1]["payload"]["iranian_denomination"],"TOMAN")
        self.assertEqual(meta["sample_trade_quantity_usdt"],"3")
        self.assertEqual(meta["book_freshness"],"unknown")
        self.assertEqual(meta["trade_activity"],"recent_execution_observed")
