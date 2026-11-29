"""Command-line entry point."""

import argparse
import json
import logging
import sqlite3
from pathlib import Path

from . import domestic, forecast_cli, memory_cli, research_index, usdt_review, webapp
from .pipeline import DataError, RetrievalError, Settings, collect


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="iran-ekai")
    commands = parser.add_subparsers(required=True)
    get = commands.add_parser("collect", help="Collect the comparative World Bank annual CPI series for Iran")
    get.add_argument("--db", required=True, type=Path)
    get.add_argument("--start-year", required=True, type=int)
    get.add_argument("--end-year", required=True, type=int)
    get.add_argument("--config", type=Path)
    domestic.add_command(commands)
    memory_cli.add_commands(commands)
    forecast_cli.add_commands(commands)
    research_index.add_commands(commands)
    usdt_review.add_command(commands)
    webapp.add_command(commands)
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    try:
        if getattr(args, "serve", False):
            webapp.run(args)
            return 0
        if getattr(args, "forecast_action", None):
            result = forecast_cli.run(args)
        elif getattr(args, "research_action", None):
            result = research_index.run(args)
        elif getattr(args, "usdt_review", False):
            result = usdt_review.run(args)
        elif getattr(args, "memory_action", None):
            result = memory_cli.run(args)
        elif getattr(args, "domestic", False):
            result = domestic.run(args)
        else:
            settings = Settings.read(args.config)
            result = collect(args.db, settings, args.start_year, args.end_year)
    except (RetrievalError, DataError, sqlite3.Error, ValueError, TypeError, OSError, KeyError, ImportError) as exc:
        if isinstance(exc, RetrievalError):
            category = "retrieval_error"
        elif isinstance(exc, DataError):
            category = "invalid_data"
        elif isinstance(exc, sqlite3.Error):
            category = "storage_error"
        else:
            category = "configuration_error"
        logging.error("%s: %s", category, exc)
        print(json.dumps({"status": "failed", "category": category, "message": str(exc)}))
        return 2
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
