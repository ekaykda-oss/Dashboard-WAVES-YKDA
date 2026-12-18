"""Importer for the monitoring workbook contract. Never evaluate spreadsheet code."""
import hashlib
import io
import math
import posixpath
import re
from collections import Counter
from datetime import date, datetime
from zipfile import ZipFile

from lxml import etree
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

MONTHS = "januari februari maret april mei juni juli agustus september oktober november desember".split()
LIMIT = 12 * 1024 * 1024
COLS = [get_column_letter(n) for n in range(1, 34)]


class Invalid(ValueError):
    pass


def check(test, message):
    if not test:
        raise Invalid(message)


def xml(buf):
    return etree.fromstring(buf, parser=etree.XMLParser(resolve_entities=False, no_network=True))


def inspect_package(data):
    """Bound inputs before parsing. Extract visibility & actual link relationships."""
    check(len(data) <= LIMIT, "Berkas melebihi 12 MiB.")
    hidden, links = {}, []
    with ZipFile(io.BytesIO(data)) as z:
        parts = z.infolist()
        check(len(parts) <= 500 and sum(p.file_size for p in parts) <= 64 * 1024**2,
              "Paket XLSX melampaui batas pemrosesan.")
        for p in parts:
            check(not p.filename.lower().endswith(".bin"), "Gunakan XLSX tanpa makro.")
            if p.filename.endswith((".xml", ".rels")):
                buf = z.read(p)
                check(b'<!DOCTYPE' not in buf.upper() and b'\x00' not in buf, "XML ditolak.")
        rels = {r.get("Id"): r.get("Target") for r in xml(z.read("xl/_rels/workbook.xml.rels"))}
        for sheet in xml(z.read("xl/workbook.xml")).findall(".//{*}sheet"):
            name = sheet.get("name")
            target = rels[sheet.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id")]
            part = posixpath.normpath(posixpath.join("xl", target)).lstrip("/")
            raw = z.read(part)
            check(all(int(n) <= 5000 for n in re.findall(rb'<(?:\w+:)?row\b[^>]*?\br="(\d+)"', raw)),
                  "Lembar melebihi 5.000 baris.")
            hidden[name] = [int(k) for k in re.findall(
                rb'<(?:\w+:)?row\b(?=[^>]*hidden="(?:1|true)")(?=[^>]*\br="(\d+)")', raw)]
            path = posixpath.join(posixpath.dirname(part), "_rels", posixpath.basename(part)+".rels")
            if path in z.namelist() and b"hyperlink" in raw:
                targets = {r.get("Id"): r.get("Target") for r in xml(z.read(path))
                           if r.get("Type", "").endswith("/hyperlink")}
                for link in xml(raw).findall(".//{*}hyperlink"):
                    url = targets.get(link.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"), "")
                    if url.startswith("https://"):
                        links.append(dict(sheet=name, cell=link.get("ref"), url=url))
    return hidden, links


def serial(val):
    if isinstance(val, datetime):
        return val.date().isoformat()
    if isinstance(val, date):
        return val.isoformat()
    return val if isinstance(val, (str, int, float, bool)) else str(val)


def read_rows(ws):
    # read_only avoids materialising the hundreds of thousands of styled empty cells
    ws.reset_dimensions()
    return {n: {col: serial(v) for col, v in zip(COLS, vals) if v is not None and v != ""}
            for n, vals in enumerate(ws.iter_rows(max_col=33, values_only=True), 1)
            if any(v is not None and v != "" for v in vals)}


def day(value):
    if not isinstance(value, str):
        return None
    value = value.strip().lower()
    try:
        if re.fullmatch(r"\d{4}-\d\d-\d\d", value):
            return date.fromisoformat(value).isoformat()
        d, m, y = value.split()
        return date(int(y), MONTHS.index(m)+1, int(d)).isoformat()
    except ValueError:
        return None


def numeric(value):
    return type(value) in (float, int) and math.isfinite(value)


def formula(value):
    return str(value).replace("$", "").replace(";", ",").replace(" ", "").upper()


def references(expr, row, master_name):
    # Only the task AC references of the dashboard SUM define membership.
    ref = rf"'?{re.escape(formula(master_name))}'?!AC(\d+)"
    s = formula(expr)
    pattern = rf"=SUM\({ref}(?:,{ref})*\)/D{row}"
    check(re.fullmatch(pattern, s), f"Periksa rumus Dashboard!F{row}.")
    return [int(n) for n in re.findall(ref, s)]


def summarize(groups):
    return {
        "progress": sum(g["progress"] for g in groups) / len(groups),
        "reporting": sum(g["reported"]/len(g["refs"]) for g in groups)/len(groups),
        "target": 1, "count": len(groups),
    }


def build(master, dash, master_name):
    check(master[3].get("AB") == "Input realisasi (%)" and master[3].get("Z") == "Jenis baris"
          and dash[10].get("F") == "Capaian", "Header kalender atau Dashboard berubah.")
    groups, tasks, used, issues = [], [], set(), []
    rows = [n for n in dash if n >= 11 and dash[n].get("A")]
    check(rows and rows == list(range(11, 11+len(rows))), "Baris aktivitas Dashboard tidak berurutan.")
    check(formula(dash[4]["B"]).lstrip("=") in (str(len(rows)), str(float(len(rows))))
          and formula(dash[4]["C"]).lstrip("=") in ("1", "1.0")
          and formula(dash[4]["D"]) == "=SUM("+",".join(f"F{k}" for k in rows)+")/B4"
          and formula(dash[4]["E"]) == "=SUM("+",".join(f"G{k}" for k in rows)+")/B4",
          "Kontrak ringkasan konsorsium berubah.")
    for n in rows:
        r = dash[n]
        refs = references(r.get("F"), n, master_name)
        check(r.get("D") == len(refs) and r.get("E") == 1 and
              formula(r.get("G")) == formula(r["F"]).replace("SUM(", "COUNT("),
              f"Jumlah, target atau rumus pelaporan tidak cocok di Dashboard!D{n}:G{n}.")
        code = re.search(r"\d+\.\d+\.\d+", str(r.get("A")))
        check(code, f"Kode aktivitas Dashboard!A{n} tidak terbaca.")
        code = code.group()
        prev = min(refs)-1
        parent = master.get(prev, {})
        if parent.get("Z") != "Activity":
            check("support" in r["A"].lower(), f"Induk aktivitas D{n} tidak ditemukan.")
            prev, parent = None, {}
        else:
            check(code in parent.get("A", "") and parent.get("Y") == r["B"],
                  f"Induk D{n} tidak cocok dengan kalender.")
        group = dict(id=n, title=r["C"], label=r["A"], code=code, outcome=code.split(".")[0],
                     output=code.rsplit(".", 1)[0], partner=r["B"], parent=prev, refs=refs,
                     target=r["E"], progress=0, reported=0, completed=0)
        groups.append(group)
        phase = ""
        for k in refs:
            t = master.get(k, {})
            check(k not in used and t.get("Z") == "Task" and t.get("Y") == r["B"],
                  f"Rujukan tugas ganda atau salah pada Kalender!{k}.")
            used.add(k)
            check(t.get("AA") == 1 and formula(t.get("AC")) == f'=IF(ISNUMBER(AB{k}),AB{k},"")',
                  f"Periksa target dan rumus capaian baris {k}.")
            value = t.get("AB")
            check(value is None or numeric(value) and 0 <= value <= 1,
                  f"AB{k} harus kosong atau persentase Excel 0–100%.")
            if value is not None:
                group["progress"] += value
                group["reported"] += 1
                group["completed"] += value >= 1
            phase = t.get("A") or phase
            title = t.get("B", "")
            match = re.match(r"^\s*(\d+\.\d+\.\d+\.\d+)\b", title)
            start, end = day(t.get("E")), day(t.get("F"))
            if any(t.get(col) and not v for col, v in (("E", start), ("F", end))) or (
                    start and end and start > end):
                issues.append([k, "Tanggal tidak valid. Dikecualikan dari jadwal."])
                start = end = None
            if start and end:
                days = (date.fromisoformat(end)-date.fromisoformat(start)).days+1
                duration = re.fullmatch(r"(\d+)\s*hari", str(t.get("G", "")).strip(), re.I)
                if duration and int(duration[1]) != days:
                    issues.append([k, f"Durasi tertulis {t['G']}, selisih inklusif {days} hari."])
            if not end:
                issues.append([k, "Tanggal akhir kosong."])
            tasks.append(dict(row=k, group=n, title=title, phase=phase, code=match[1] if match else "",
                              pic=t.get("H", ""), owner=t.get("C", ""), start=start, end=end,
                              value=value, target=t["AA"]))
        group["progress"] /= len(refs)
    check(used == {k for k,t in master.items() if t.get("Z")=="Task"},
          "Ada tugas yang tidak tercakup dalam ringkasan.")
    duplicates = Counter(t["code"] for t in tasks if t["code"])
    issues.extend([t["row"], "Kode tugas berulang. Gunakan nomor baris."] for t in tasks
                  if duplicates[t["code"]] > 1)
    return dict(groups=groups, tasks=tasks, summary=summarize(groups), issues=issues)


def partner_rows(rows, master, hidden, master_name):
    result = []
    ref_pattern = re.compile(rf"'?{re.escape(master_name)}'?!\$?([A-Z]+)\$?(\d+)", re.I)
    for n, fields in rows.items():
        if n < 4:
            continue
        resolved, changed, refs = {}, [], set()
        direct = {}
        for c, val in fields.items():
            if isinstance(val, str) and val.startswith("="):
                ref = ref_pattern.search(val)
                if ref:
                    col, idx = ref[1], int(ref[2])
                    refs.add(idx)
                    val = master.get(idx, {}).get(col)
            else:
                direct[c] = val
            if val is not None:
                resolved[c] = val
        key = next(iter(refs)) if len(refs)==1 else None
        if key:
            changed = [c for c,v in direct.items() if master.get(key, {}).get(c) != v]
        if resolved:
            result.append(dict(row=n, source=key, mixed=sorted(refs) if len(refs)>1 else [],
                               hidden=n in hidden, fields=resolved, changes=changed))
    return result


def parse(data):
    try:
        hidden, links = inspect_package(data)
        book = load_workbook(io.BytesIO(data), read_only=True, keep_links=False)
        try:
            sheets = {name: read_rows(book[name]) for name in book.sheetnames}
        finally:
            book.close()
        masters = [n for n, rows in sheets.items()
                   if rows.get(3, {}).get("AB") == "Input realisasi (%)"
                   and rows.get(3, {}).get("Z") == "Jenis baris"
                   and any(r.get("Z") == "Task" for r in rows.values())]
        summaries = [n for n, rows in sheets.items() if rows.get(10, {}).get("F") == "Capaian"
                     and str(rows.get(4, {}).get("D", "")).startswith("=SUM(")]
        check(len(masters) == len(summaries) == 1 and masters[0] != summaries[0],
              "Lembar kalender utama dan ringkasan tidak dapat diidentifikasi secara unik.")
        master_name, dashboard_name = masters[0], summaries[0]
        master, dashboard = sheets[master_name], sheets[dashboard_name]
        result = build(master, dashboard, master_name)
        # The browser receives field roles and source labels from the adapter at runtime.
        layout = dict(names=dict(master=master_name, dash=dashboard_name),
                      headers=dict(master=master[3], dash=dashboard[10]),
                      dataStart=4, roles=dict(code="A", title="B", start="E", end="F",
                          pic="H", note="AG", reference="AF", kind="Z"),
                      titleFields=["B","I","K","D"],
                      indicatorFields=["D","I","J","K","L"],
                      activityFields=["C","H","E","F","D","I","J","K","L"])
        partners = {name: partner_rows(rows, master, hidden[name], master_name)
                    for name, rows in sheets.items() if name not in (master_name, dashboard_name)}
        result.update(master=master, dashboard=dashboard, links=links, layout=layout,
                      digest=hashlib.sha256(data).hexdigest(), hidden=hidden, partners=partners)
        return result
    except Invalid:
        raise
    except Exception as exc:
        raise Invalid("Struktur XLSX tidak dapat dibaca. Periksa format dan rumus sumber.") from exc
