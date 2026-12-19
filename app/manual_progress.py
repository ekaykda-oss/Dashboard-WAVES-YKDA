"""Optional private progress registry; never alters the workbook or logframe."""
import json
import math
import re
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from contextlib import closing


class ProgressInvalid(ValueError):
    pass


class ProgressConflict(ValueError):
    pass


def normalize(value):
    if value is None:
        return None
    if not isinstance(value, dict) or set(value) != {"mode", "target", "actual", "unit"}:
        raise ProgressInvalid("Format progres tidak valid.")
    mode, target, actual, unit = (value[k] for k in ("mode", "target", "actual", "unit"))
    def number(n, minimum):
        return type(n) in (int, float) and minimum <= n <= 1e9 and math.isfinite(n)
    if mode not in ("percent", "quantity") or not number(target, .001) or not number(actual, 0):
        raise ProgressInvalid("Target dan realisasi tidak valid.")
    if not isinstance(unit, str) or not 1 <= len(unit.strip()) <= 60 or re.search(r"[\x00-\x1f\x7f]", unit):
        raise ProgressInvalid("Satuan tidak valid.")
    unit = unit.strip()
    if mode == "percent" and (target != 100 or unit != "%" or actual > 100 or actual % 10 != 0):
        raise ProgressInvalid("Pilih kelipatan 10% (0–100%).")
    if mode == "quantity" and unit == "%":
        raise ProgressInvalid("Gunakan metode persentase untuk satuan %.")
    return dict(mode=mode, target=target, actual=actual, unit=unit)


def allowed_keys(plan):
    return {f"{y}:{item['key']}" for y in ("1", "2", "3", "4") for item in plan["years"].get(y, [])
            if not item.get("optional") and not item["key"].startswith("existing-")}


class ProgressStore:
    def __init__(self, path):
        self.path = Path(path)
        if not self.path.parent.is_dir():
            raise ProgressInvalid("Direktori progres privat belum tersedia.")
        with closing(self.connection()) as con, con:
            con.execute("""CREATE TABLE IF NOT EXISTS activity_progress (
                activity TEXT PRIMARY KEY, value TEXT NOT NULL, revision INTEGER NOT NULL,
                updated_at TEXT NOT NULL)""")
            con.execute("""CREATE TABLE IF NOT EXISTS activity_schedule (
                activity TEXT PRIMARY KEY, value TEXT NOT NULL, revision INTEGER NOT NULL,
                updated_at TEXT NOT NULL)""")
    def connection(self):
        return sqlite3.connect(self.path, timeout=5)

    @staticmethod
    def record(row):
        return dict(value=json.loads(row[0]), revision=row[1], updatedAt=row[2])

    def records(self, keys):
        with closing(self.connection()) as con:
            return {row[0]:self.record(row[1:]) for row in con.execute(
                "SELECT activity,value,revision,updated_at FROM activity_progress") if row[0] in keys}

    def write(self, key, value, expected):
        value = normalize(value)
        if type(expected) is not int or expected < 0 or expected >= 2**53-1:
            raise ProgressInvalid("Revisi tidak valid.")
        with closing(self.connection()) as con, con:
            con.execute("BEGIN IMMEDIATE")
            current = con.execute("SELECT revision FROM activity_progress WHERE activity=?", (key,)).fetchone()
            revision = current[0] if current else 0
            if revision != expected:
                raise ProgressConflict("Progres sudah diperbarui pengguna lain. Muat ulang sebelum mengubah.")
            stamp = datetime.now(timezone.utc).isoformat()
            con.execute("""INSERT INTO activity_progress VALUES(?,?,?,?)
                ON CONFLICT(activity) DO UPDATE SET value=excluded.value, revision=excluded.revision,
                updated_at=excluded.updated_at""", (key, json.dumps(value, allow_nan=False), revision+1, stamp))
            return dict(value=value, revision=revision+1, updatedAt=stamp)

    def schedules(self, keys):
        from .program_schedule import CUSTOM_KEY
        with closing(self.connection()) as con:
            return {row[0]: self.record(row[1:]) for row in con.execute(
                "SELECT activity,value,revision,updated_at FROM activity_schedule")
                if row[0] in keys or (row[0][:2] in ("1:", "2:", "3:", "4:") and
                                     CUSTOM_KEY.fullmatch(row[0][2:]))}

    def write_schedule(self, key, value, expected):
        if type(expected) is not int or not 0 <= expected < 2**53-1:
            raise ProgressInvalid("Revisi tidak valid.")
        with closing(self.connection()) as con, con:
            con.execute("BEGIN IMMEDIATE")
            row = con.execute("SELECT revision FROM activity_schedule WHERE activity=?", (key,)).fetchone()
            revision = row[0] if row else 0
            if revision != expected:
                raise ProgressConflict("Jadwal sudah diubah pengguna lain. Muat ulang sebelum mengubah.")
            stamp = datetime.now(timezone.utc).isoformat()
            con.execute("""INSERT INTO activity_schedule VALUES(?,?,?,?)
                ON CONFLICT(activity) DO UPDATE SET value=excluded.value, revision=excluded.revision,
                updated_at=excluded.updated_at""", (key, json.dumps(value, allow_nan=False), revision+1, stamp))
            return dict(value=value, revision=revision+1, updatedAt=stamp)
