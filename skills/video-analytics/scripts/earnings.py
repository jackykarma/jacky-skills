"""Aggregate distinct, non-cumulative settlement windows without filling missing values."""

import csv
import hashlib
import io
import json
import sys
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from pathlib import Path


def fmt(value):
    if value is None:
        return None
    return str(value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def calculate(rows):
    fields = ("views", "orders", "settled", "refunds", "cash_cost", "hours", "hourly_rate")
    seen, records, currency = set(), [], None
    for row in rows:
        if None in row:
            raise ValueError("Unexpected CSV columns")
        token = (row["id"].strip(), row["period"].strip())
        if not all(token) or token in seen:
            raise ValueError(f"Empty or duplicate project/period: {token}")
        seen.add(token)
        unit = row["currency"].strip().upper()
        if not unit or (currency and unit != currency):
            raise ValueError("Use one currency per report")
        currency = unit
        values = {}
        for name in fields:
            text = row[name].strip()
            x = Decimal(text) if text else None
            if x is not None and (
                not x.is_finite() or x < 0 or (name in ("views", "orders") and x != int(x))
            ):
                raise ValueError(f"Invalid {name} for {token}")
            values[name] = x
        if all(values[k] is not None for k in ("hours", "hourly_rate")):
            values["labor"] = values["hours"] * values["hourly_rate"]
        else:
            values["labor"] = None
        records.append(values)
    if not records:
        raise ValueError("No observations")
    totals = {
        k: sum(row[k] for row in records) if all(row[k] is not None for row in records) else None
        for k in (*fields[:-1], "labor")
    }
    net = result = hourly = per_k = None
    if all(totals[k] is not None for k in ("settled", "refunds", "cash_cost")):
        net = totals["settled"] - totals["refunds"] - totals["cash_cost"]
        if totals["labor"] is not None:
            result = net - totals["labor"]
        if totals["hours"]:
            hourly = net / totals["hours"]
        if totals["views"]:
            per_k = net * 1000 / totals["views"]
    return {
        "currency": currency,
        "observations": len(records),
        **{k: fmt(v) for k, v in totals.items()},
        "cash_surplus": fmt(net),
        "after_labor": fmt(result),
        "cash_per_hour": fmt(hourly),
        "cash_per_1000_views": fmt(per_k),
    }


if __name__ == "__main__":
    try:
        raw = Path("metrics.csv").read_bytes()
        records = csv.DictReader(io.StringIO(raw.decode("utf-8-sig"), newline=""), strict=True)
        if not records.fieldnames or len(set(records.fieldnames)) != len(records.fieldnames):
            raise ValueError("Missing or duplicate column names")
        report = calculate(records)
        report["metrics_sha256"] = hashlib.sha256(raw).hexdigest()
        data = json.dumps(report, ensure_ascii=False, indent=2)
        Path("output/earnings.json").write_text(data + "\n", encoding="utf-8")
        print(data)
    except (OSError, ValueError, KeyError, AttributeError, InvalidOperation, csv.Error) as exc:
        sys.exit(f"Metrics: {exc}. No new report. Ignore any previous earnings.json.")
