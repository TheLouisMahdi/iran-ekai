"""CLI for issued forecasts and recorded-vintage evaluation."""

from pathlib import Path

from . import forecast


def add_commands(commands):
    root = commands.add_parser("forecast", help="Issue, score and backtest daily point forecasts")
    actions = root.add_subparsers(dest="forecast_action", required=True)
    for action in ("issue", "score", "score-ready", "list", "backtest"):
        parser = actions.add_parser(action)
        parser.add_argument("--db", required=True, type=Path)
        if action in {"issue", "backtest"}:
            parser.add_argument("--series", required=True)
        if action == "issue":
            parser.add_argument("--target", required=True, help="UTC date of the full target day")
            parser.add_argument("--model", choices=forecast.MODELS, default=forecast.MODELS[0])
            parser.add_argument("--cutoff", help="Optional explicit historical RFC3339 input cutoff")
        elif action == "score":
            parser.add_argument("--id", required=True)
        elif action in {"list", "score-ready"}:
            parser.add_argument("--limit", type=int, default=30)
        else:
            parser.add_argument("--from", dest="first", required=True)
            parser.add_argument("--to", dest="last", required=True)
            parser.add_argument("--as-of")
            parser.add_argument("--retrospective", action="store_true",
                                help="Score descriptive ordering on latest snapshot, without historical vintage claims")


def run(args):
    if args.forecast_action == "issue":
        return forecast.issue(args.db, args.series, args.target, model=args.model, cutoff=args.cutoff)
    if args.forecast_action == "score":
        return forecast.score(args.db, args.id)
    if args.forecast_action == "score-ready":
        return forecast.score_ready(args.db, limit=args.limit)
    if args.forecast_action == "list":
        return forecast.recent(args.db, limit=args.limit)
    return forecast.backtest(args.db, args.series, args.first, args.last, as_of=args.as_of,
                             retrospective=args.retrospective)
