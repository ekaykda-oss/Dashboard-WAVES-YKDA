"""Validation for private annual activities and calendar dates."""
import re
from datetime import date
from .manual_progress import ProgressInvalid

CUSTOM_KEY = re.compile(r"custom-[a-f0-9]{32}")

def normalize_schedule(value, year_range=None):
    fields = {"name", "code", "program", "pic", "start", "end"}
    if not isinstance(value, dict) or set(value) != fields:
        raise ProgressInvalid("Format aktivitas tidak valid.")
    clean = {}
    for field, limit in (("name", 240), ("code", 80), ("program", 160), ("pic", 120)):
        item = value[field]
        if not isinstance(item, str) or len(item) > limit or re.search(r"[\x00-\x1f\x7f]", item):
            raise ProgressInvalid("Nama, kode, program atau PIC tidak valid.")
        clean[field] = item.strip()
    if not clean["name"]:
        raise ProgressInvalid("Nama aktivitas wajib diisi.")
    for field in ("start", "end"):
        item = value[field]
        if not isinstance(item, str):
            raise ProgressInvalid("Tanggal tidak valid.")
        if item:
            try:
                parsed = date.fromisoformat(item)
                if parsed.isoformat() != item or not 1900 <= parsed.year <= 2100:
                    raise ValueError()
            except ValueError:
                raise ProgressInvalid("Tanggal tidak valid.") from None
        clean[field] = item
    start, end = clean["start"], clean["end"]
    if bool(start) != bool(end) or start > end:
        raise ProgressInvalid("Isi kedua tanggal dan pastikan akhir tidak sebelum mulai.")
    if start and year_range and (start < year_range[0] or end > year_range[1]):
        raise ProgressInvalid("Jadwal di luar periode resmi tahun program.")
    return clean
