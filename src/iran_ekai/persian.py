"""Persian parsing and Iran calendar primitives for source adapters."""

import re
import unicodedata
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_LETTERS = str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک", "\u200c": " ", "\u200d": "",
                          "\u200e": "", "\u200f": "", "\u061c": "", "\ufeff": ""})
MONTHS = ("فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
          "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند")
TERMS = {
    "شاخص قیمت مصرف کننده": "cpi_index",
    "تورم ماهانه": "cpi_mom",
    "تورم نقطه به نقطه": "cpi_yoy",
    "تورم سالانه": "cpi_12m_average",
    "ریال": "IRR",
    "تومان": "TOMAN",
    "شهری": "urban",
    "روستایی": "rural",
    "خوراکی ها، آشامیدنی ها و دخانیات": "food_beverages_tobacco",
}


def ascii_digits(value: str) -> str:
    return value.translate(_DIGITS)


def text(value: str) -> str:
    value = unicodedata.normalize("NFKC", value).translate(_LETTERS)
    return " ".join(ascii_digits(value).split())


def number(value: str, *, percent: bool = False, slash_decimal: bool = False) -> Decimal:
    normalized = text(value).translate(str.maketrans({"−": "-", "٫": ".", "٬": ","}))
    if percent:
        normalized = normalized.removesuffix("%").removesuffix("٪").strip()
    if slash_decimal:
        normalized = normalized.replace("/", ".")
    if len(normalized) > 60 or not re.fullmatch(
        r"[+-]?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.[0-9]+)?", normalized
    ):
        raise ValueError("invalid localized number or thousands grouping")
    return Decimal(normalized.replace(",", ""))


def gregorian(jalali: str) -> date:
    from persiantools.jdatetime import JalaliDate

    value = text(jalali)
    matched = re.fullmatch(r"(1[2345][0-9]{2})([-/])([0-9]{1,2})\2([0-9]{1,2})", value)
    if matched is None:
        raise ValueError("expected supported Solar Hijri YYYY-MM-DD or YYYY/MM/DD")
    return JalaliDate(int(matched[1]), int(matched[3]), int(matched[4])).to_gregorian()


def solar_hijri(day: date) -> str:
    from persiantools.jdatetime import JalaliDate

    return JalaliDate(day).isoformat()


def month_period(year: int, month: int) -> tuple[date, date]:
    if not 1 <= month <= 12:
        raise ValueError("invalid Solar Hijri month")
    start = gregorian(f"{year}-{month}-01")
    year, month = (year + 1, 1) if month == 12 else (year, month + 1)
    return start, gregorian(f"{year}-{month}-01") - timedelta(days=1)


def iran_year_period(year: int) -> tuple[date, date]:
    """Iran Solar Hijri year boundaries, used for fiscal/statistical year labels."""
    return gregorian(f"{year}-01-01"), gregorian(f"{year + 1}-01-01") - timedelta(days=1)


def tehran_day(moment: datetime) -> date:
    if moment.utcoffset() is None:
        raise ValueError("timestamp needs an explicit offset")
    return moment.astimezone(ZoneInfo("Asia/Tehran")).date()


def tehran_timestamp(jalali: str, clock: str) -> datetime:
    """Convert a published Tehran wall time, rejecting repeated or nonexistent DST times."""
    local = datetime.fromisoformat(f"{gregorian(jalali)}T{ascii_digits(clock)}")
    if local.tzinfo is not None:
        raise ValueError("expected an unzoned clock")
    zone = ZoneInfo("Asia/Tehran")
    earlier, later = local.replace(tzinfo=zone), local.replace(tzinfo=zone, fold=1)
    if earlier.utcoffset() != later.utcoffset():
        raise ValueError("ambiguous or nonexistent Tehran wall time")
    return earlier.astimezone(UTC)
