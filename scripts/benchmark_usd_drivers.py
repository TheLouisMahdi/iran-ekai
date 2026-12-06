"""Offline paired screen of possible leading indicators for Tehran free-market USD."""
from bisect import bisect_right
from datetime import date, datetime, timezone
from hashlib import sha256
import json
from math import exp, log
from pathlib import Path
import re
from statistics import mean, pstdev
import sys
import xml.etree.ElementTree as ET
from zipfile import ZipFile

HISTORY = "https://nerkhara.com/api/v1/history/"
SOURCES = {
    "usd": (HISTORY + "usd.json", "usd.json"),
    "usdt": (HISTORY + "usdt.json", "usdt.json"),
    "gold-18k": (HISTORY + "gold-18k.json", "gold-18k.json"),
    "coin-emami": (HISTORY + "coin-emami.json", "coin-emami.json"),
    "aed-remittance": ("https://api.tgju.org/v1/market/indicator/summary-table-data/"
                       "transfer_aed?lang=fa&order_dir=asc", "tgju-aed.json"),
    "fed-dollar": ("https://www.federalreserve.gov/datadownload/Output.aspx?rel=H10&filetype=zip", "h10.zip"),
    "eia-brent": ("https://www.eia.gov/dnav/pet/hist/rbrted.htm", "eia-brent.html"),
}
PERIODS = (
    ("2022-01-01", "2024-01-01"),
    ("2024-01-01", "2026-01-01"),
    ("2026-01-01", None),
)
RELEASE_BUFFER_DAYS = 10


def ordinal(value):
    return date.fromisoformat(value.replace("/", "-")).toordinal()


def named_day(value):
    return date.fromordinal(value).isoformat()


def read_nerkhara(raw, name):
    archive = json.loads(raw)
    assert archive["api"] == "nerkhara/v1" and archive["id"] == name
    assert archive["unit"] == "toman" and "UTC day" in archive["point"]
    generated = ordinal(archive["generated_utc"][:10])
    return {ordinal(day): number for day, number in archive["points"]
            if ordinal(day) < generated and number > 0}


def read_global_dollar(path):
    with ZipFile(path) as source:
        release = ET.fromstring(source.read("H10_data.xml"))
    series = next(x for x in release.iter() if x.get("SERIES_NAME") == "JRXWTFB_N.B")
    return {ordinal(x.attrib["TIME_PERIOD"]): float(x.attrib["OBS_VALUE"])
            for x in series if x.get("OBS_STATUS") == "A" and float(x.attrib["OBS_VALUE"]) > 0}


def read_brent(raw):
    weeks = re.findall(
        rb"<td class='B6'>&nbsp;&nbsp;(\d{4} [A-Za-z]{3}-\s*\d+) to [^<]+</td>\s*"
        rb"((?:<td class='B3'>[\d.]*</td>\s*){5})", raw
    )
    prices = {}
    for day, cells in weeks:
        monday = datetime.strptime(day.decode("ascii").replace("-", " "), "%Y %b %d").date()
        prices.update({monday.toordinal() + i: float(value)
                       for i, value in enumerate(re.findall(rb">([\d.]*)</td>", cells)) if value})
    return prices


def read_remittance(raw):
    archive = json.loads(raw)
    assert len(archive["data"]) == archive["recordsTotal"]
    return {ordinal(row[6]): float(row[3].replace(",", "")) / 10
            for row in archive["data"] if float(row[3].replace(",", "")) > 0}


def capture(directory):
    observations, receipts = {}, {}
    for name, (url, filename) in SOURCES.items():
        path = directory / filename
        raw = path.read_bytes()
        if name == "fed-dollar":
            series = read_global_dollar(path)
        elif name == "eia-brent":
            series = read_brent(raw)
        elif name == "aed-remittance":
            series = read_remittance(raw)
        else:
            series = read_nerkhara(raw, name)
        if len(series) < 1000:
            raise ValueError(f"Unexpected coverage for {name}: {len(series)}")
        observations[name] = series
        receipts[name] = {
            "url": url,
            "snapshot_saved_utc": datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat(),
            "sha256": sha256(raw).hexdigest(),
            "n": len(series),
            "first": named_day(min(series)),
            "last": named_day(max(series)),
        }
    return observations, receipts


def asof(series, delay, grace):
    days = sorted(series)

    def last(day):
        cutoff = day - delay
        index = bisect_right(days, cutoff) - 1
        return series[days[index]] if index >= 0 and cutoff - days[index] <= grace else None

    return last


def returns(current, earlier):
    return log(current / earlier)


def market_features(read, day):
    today, yesterday, week_ago = (read(day - lag) for lag in (0, 1, 7))
    return (returns(today, yesterday), returns(today, week_ago)) if all((today, yesterday, week_ago)) else None


def candidate_columns(series):
    usd = series["usd"].get
    usdt = series["usdt"].get
    gold = series["gold-18k"].get
    coin = series["coin-emami"].get
    remittance = asof(series["aed-remittance"], 0, 3)
    read_gap = {
        "tether_gap": (usdt, usd),
        "coin_relative_to_gold": (coin, gold),
        "aed_remittance_gap": (remittance, usd),
    }

    def gap(day, legs):
        numerator, denominator = (read(day) for read in legs)
        return returns(numerator, denominator) if numerator and denominator else None

    candidates = {
        "tether_move": lambda day: market_features(usdt, day),
        "gold_move": lambda day: market_features(gold, day),
        "aed_remittance_move": lambda day: market_features(remittance, day),
    }
    for name, index in (("aed_remittance_daily_move", 0), ("aed_remittance_weekly_move", 1)):
        def columns(day, index=index):
            pair = market_features(remittance, day)
            return (pair[index], 0.0) if pair is not None else None
        candidates[name] = columns
    for name, legs in read_gap.items():
        def columns(day, legs=legs):
            latest, earlier = gap(day, legs), gap(day - 7, legs)
            return (latest - earlier, latest) if latest is not None and earlier is not None else None
        candidates[name] = columns
    for name in ("fed-dollar", "eia-brent"):
        read = asof(series[name], RELEASE_BUFFER_DAYS, 4)

        def columns(day, read=read):
            today, recent, older = (read(day - lag) for lag in (0, 7, 28))
            return (returns(today, recent), returns(today, older)) if all((today, recent, older)) else None
        candidates[name] = columns
    return candidates


def rows_for(prices, read, lead):
    rows = []
    for day in sorted(prices):
        window = [prices.get(day - i) for i in range(28, -1, -1)]
        actual = prices.get(day + lead)
        if not actual or not all(window):
            continue
        external = read(day)
        if external is None:
            continue
        past = [returns(b, a) for a, b in zip(window, window[1:])]
        own = (mean(past[-7:]), past[-1], pstdev(past))
        rows.append((day, day + lead, window[-1], actual, own + external))
    return rows


def fit(rows, count):
    columns = list(zip(*(r[4][:count] for r in rows)))
    centers = [mean(col) for col in columns]
    spreads = [pstdev(col) or 1 for col in columns]

    def design(row):
        return [1, *(min(6, max(-6, (x - c) / s))
                     for x, c, s in zip(row[4], centers, spreads))]

    size = count + 1
    matrix = [[0.0] * (size + 1) for _ in range(size)]
    for row in rows:
        inputs = design(row)
        outcome = returns(row[3], row[2])
        for i, a in enumerate(inputs):
            for j, b in enumerate(inputs):
                matrix[i][j] += a * b
            matrix[i][-1] += a * outcome
    for i in range(1, size):
        matrix[i][i] += 1

    for i in range(size):
        pivot = matrix[i][i]
        matrix[i] = [x / pivot for x in matrix[i]]
        for j in range(size):
            if j != i:
                multiplier = matrix[j][i]
                matrix[j] = [a - multiplier * b for a, b in zip(matrix[j], matrix[i])]
    coefficients = [line[-1] for line in matrix]
    return lambda row: sum(a * b for a, b in zip(coefficients, design(row)))


def evaluate(rows, lead):
    output = []
    for first, stop in PERIODS:
        start = ordinal(first)
        end = ordinal(stop) if stop else float("inf")
        train = [r for r in rows if r[1] < start]
        holdout = []
        after = start
        for row in rows:
            if row[0] >= after and row[1] < end:
                holdout.append(row)
                after = row[0] + lead
        if len(train) < 200 or len(holdout) < 10:
            continue
        base_log, new_log = fit(train, 3), fit(train, 5)
        mae = {key: [] for key in ("unchanged", "usd_only", "with_driver")}
        direction = {key: [] for key in ("always_up", "usd_only", "with_driver")}
        for row in holdout:
            _, _, level, actual, _ = row
            old, new = base_log(row), new_log(row)
            for name, predicted in (("unchanged", level), ("usd_only", level * exp(old)),
                                    ("with_driver", level * exp(new))):
                mae[name].append(abs(predicted - actual))
            if actual != level:
                direction["always_up"].append(actual > level)
                direction["usd_only"].append((old > 0) == (actual > level))
                direction["with_driver"].append((new > 0) == (actual > level))
        output.append({
            "first_origin": named_day(holdout[0][0]), "last_outcome": named_day(holdout[-1][1]),
            "train_n": len(train), "n": len(holdout),
            "mae_toman": {key: round(mean(values), 2) for key, values in mae.items()},
            "direction_n": len(direction["always_up"]),
            "direction_pct": {key: round(100 * mean(values), 2) if values else None
                              for key, values in direction.items()},
        })
    return output


def main(directory):
    series, receipts = capture(directory)
    candidates = candidate_columns(series)
    results = {name: {lead: evaluate(rows_for(series["usd"], read, lead), lead)
                      for lead in (1, 2, 7, 30)}
               for name, read in candidates.items()}
    report = {
        "dataset": "tehran-usd-free-market",
        "vintage": "latest-vintage-research-only",
        "target": "NerkhAra full UTC daily mean in toman",
        "lead": "calendar days after the last observed full UTC day",
        "global_release_buffer_days": RELEASE_BUFFER_DAYS,
        "test": "fixed forward periods, expanding past-only training, disjoint outcomes per period",
        "sources": receipts, "results": results,
    }
    (directory / "results.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print("driver                 days | period  n    flat     USD-only   augmented  vs better base")
    for name, horizons in results.items():
        for lead, periods in horizons.items():
            for row in periods:
                mae = row["mae_toman"]
                baseline = min(mae["unchanged"], mae["usd_only"])
                gain = 100 * (1 - mae["with_driver"] / baseline)
                print(f"{name:23} {lead:>2}  | {row['first_origin'][:4]} {row['n']:>4} "
                      f"{mae['unchanged']:>9.0f} {mae['usd_only']:>10.0f} "
                      f"{mae['with_driver']:>11.0f} {gain:>+10.2f}%")


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "build/usd-driver-research"))
