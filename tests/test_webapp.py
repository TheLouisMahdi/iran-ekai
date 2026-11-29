import base64
import io
import json
import tempfile
import unittest
from datetime import UTC, datetime
from pathlib import Path

from iran_ekai.events import import_events
from iran_ekai.memory_cli import _import_eia
from iran_ekai.webapp import Application

ROOT = Path(__file__).resolve().parents[1]
CLOCK = datetime(2026, 11, 30, tzinfo=UTC)


class WebTests(unittest.TestCase):
    def setUp(self):
        workspace = tempfile.TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.db = Path(workspace.name) / "dashboard.sqlite"
        self.token = "test_owner_token_value_012345678901"
        self.auth = "Basic " + base64.b64encode(f"owner:{self.token}".encode("ascii")).decode("ascii")

    def call(self, application, path, *, method="GET", query="", body=b"", headers=None):
        result = {}
        environ = {
            "PATH_INFO": path, "REQUEST_METHOD": method, "QUERY_STRING": query, "wsgi.url_scheme": "http",
            "REMOTE_ADDR": "127.0.0.1", "CONTENT_LENGTH": str(len(body)), "wsgi.input": io.BytesIO(body),
            **(headers or {}),
        }

        def start(status, response_headers):
            result.update(status=status, headers=dict(response_headers))

        result["body"] = b"".join(application(environ, start))
        return result

    def test_public_missing_store_is_explicit_and_leaves_disk_unchanged(self):
        application = Application(self.db, clock=lambda: CLOCK)
        result = self.call(application, "/api/overview")
        self.assertEqual(result["status"], "200 OK")
        self.assertIsNone(json.loads(result["body"])["brent"])
        self.assertFalse(self.db.exists())
        self.assertEqual(self.call(application, "/owner")["status"], "404 Not Found")
        self.assertEqual(self.call(application, "/api/market", query="days=366")["status"], "400 Bad Request")

    def test_source_citations_and_real_brent_market_bounds(self):
        _import_eia(self.db, ROOT / "data/phase02/eia-brent-via-fred.csv",
                    ROOT / "evidence/phase02/brent_archive.json", CLOCK)
        events = json.loads((ROOT / "data/phase02/iran-events.json").read_text(encoding="utf-8"))
        import_events(self.db, events, CLOCK)
        application = Application(self.db, clock=lambda: CLOCK)
        result = json.loads(self.call(application, "/api/overview")["body"])
        self.assertEqual(result["brent"]["period"], "2026-11-24")
        self.assertEqual(result["brent"]["age_days"], 6)
        self.assertEqual(len(result["events"]), 12)
        self.assertTrue(result["events"][0]["links"][0]["url"].startswith("https://"))
        history = json.loads(self.call(application, "/api/market", query="days=30")["body"])
        self.assertEqual(history["series"], "eia.brent.daily")
        self.assertLessEqual(len(history["points"]), 30)
        self.assertEqual(history["from"], "2026-11-01")

    def test_owner_credentials_and_secure_transport_required(self):
        application = Application(self.db, owner_token=self.token)
        failed = self.call(application, "/owner", headers={"HTTP_AUTHORIZATION": self.auth})
        self.assertEqual(failed["status"], "403 Forbidden")
        self.assertNotIn("WWW-Authenticate", failed["headers"])
        allowed = self.call(application, "/owner", headers={"HTTP_AUTHORIZATION": self.auth, "wsgi.url_scheme": "https"})
        self.assertEqual(allowed["status"], "200 OK")
        self.assertEqual(allowed["headers"]["Cache-Control"], "no-store")
        self.assertIn("frame-ancestors 'none'", allowed["headers"]["Content-Security-Policy"])

    def test_private_calculation_requires_custom_header_and_leaves_no_database(self):
        application = Application(self.db, owner_token=self.token, loopback=True)
        fields = dict(amount="1000", inflation_percent="25", essential_monthly_expenses="100", upfront_cost="125")
        headers = {"HTTP_AUTHORIZATION": self.auth, "CONTENT_TYPE": "application/json"}
        body = json.dumps(fields).encode()
        denied = self.call(application, "/api/owner/scenario", method="POST", headers=headers, body=body)
        self.assertEqual(denied["status"], "415 Unsupported Media Type")
        headers["HTTP_X_IRAN_EKAI_REQUEST"] = "owner"
        result = self.call(application, "/api/owner/scenario", method="POST", headers=headers, body=body)
        self.assertEqual(result["status"], "200 OK")
        scenario = json.loads(result["body"])
        self.assertEqual(scenario["real_balance_no_purchase"], "800.00")
        self.assertEqual(scenario["real_balance_after_cost"], "700.00")
        self.assertEqual(scenario["months_of_essentials_after_cost"], "8.75")
        self.assertFalse(self.db.exists())

    def test_failed_authentication_rate_limit(self):
        application = Application(self.db, owner_token=self.token, loopback=True)
        for _ in range(12):
            failed = self.call(application, "/owner", headers={"HTTP_AUTHORIZATION": "Basic invalid"})
            self.assertEqual(failed["status"], "401 Unauthorized")
        held = self.call(application, "/owner", headers={"HTTP_AUTHORIZATION": "Basic invalid"})
        self.assertEqual(held["status"], "429 Too Many Requests")

    def test_research_and_forecast_api_are_owner_only_and_read_only(self):
        application = Application(self.db, owner_token=self.token, loopback=True, clock=lambda: CLOCK)
        research_path = "/api/owner/research"
        forecasts_path = "/api/owner/forecasts"
        body = json.dumps({"query": "تورم"}, ensure_ascii=False).encode()
        self.assertEqual(self.call(application, research_path, method="POST", body=body)["status"], "401 Unauthorized")
        self.assertEqual(self.call(application, forecasts_path)["status"], "401 Unauthorized")
        headers = {"HTTP_AUTHORIZATION": self.auth, "CONTENT_TYPE": "application/json", "HTTP_X_IRAN_EKAI_REQUEST": "owner"}
        self.assertEqual(json.loads(self.call(application, research_path, method="POST", headers=headers, body=body)["body"])["results"], [])
        self.assertEqual(json.loads(self.call(application, forecasts_path, headers=headers)["body"])["records"], [])
        self.assertFalse(self.db.exists())
