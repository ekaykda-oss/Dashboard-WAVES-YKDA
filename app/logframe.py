"""Private EU logframe importer, without treating empty Current value as zero."""
import io
import re
import math
from openpyxl import load_workbook
from .workbook import inspect_package, check

CODE = re.compile(r"^(?:IMP-\d+|OC\d+[a-z]?|OP\d+\.\d+[a-z]?)$")
ACT = re.compile(r"^A\d+\.\d+\.\d+$")
NUMBER = re.compile(r"^\s*[≥>=~]*\s*([+-]?\d[\d,]*(?:\.\d+)?)\s*(%|ha\b)?", re.I)

def txt(v):
    return "" if v is None else str(v).strip()

def metric(v):
    m = NUMBER.match(txt(v))
    if not m:
        return None
    n = float(m[1].replace(",", ""))
    return {"value": n, "unit": "%" if m[2]=="%" else "ha" if m[2] else "count"}

def parse_logframe(buf):
    inspect_package(buf)
    wb = load_workbook(io.BytesIO(buf), read_only=True, data_only=True, keep_links=False)
    try:
        check(all(s in wb.sheetnames for s in ("Logframe (EU format)", "Activity matrix", "Annual targets")), "Logframe: tiga lembar wajib tidak ditemukan.")
        def rows(name,start,width):
            return wb[name].iter_rows(min_row=start,max_col=width,values_only=True)
        levels, indicators, activities, annual = {}, {}, {}, {}
        level = None
        for a,b,c,d,e,f,g,h,i in rows("Logframe (EU format)",5,9):
            if not c: continue
            c = txt(c)
            check(CODE.fullmatch(c) and c not in indicators,"Kode indikator logframe tidak valid atau duplikat.")
            if a:
                label=txt(a).split("\n")[0]
                m=re.match(r"(Outcome|Output)\s+(\d+(?:\.\d+)?)",label)
                level = "impact" if label.lower().startswith("impact") else m[2] if m else None
                check(level is not None and level not in levels and txt(b),"Level logframe tidak valid.")
                levels[level]={"id":level, "label":label, "title":txt(b),"assumptions":txt(i),"indicators":[]}
            check(level is not None and txt(d),"Indikator tanpa level atau uraian.")
            levels[level]["indicators"].append(c)
            indicators[c]={"code":c,"level":level,"title":txt(d),"baseline":txt(e),"target":txt(f),"current":None if g is None else txt(g),"source":txt(h),"annual":{},"actuals":{}}
        linked=[]
        for a,b,c,d,e,f in rows("Activity matrix",5,6):
            if not b: continue
            b=txt(b)
            check(ACT.fullmatch(b) and b not in activities,"Kode aktivitas logframe tidak valid atau duplikat.")
            out=b[1:].rsplit(".",1)[0]
            check(out in levels and txt(c),"Aktivitas tidak memiliki output atau uraian.")
            if a:
                check(txt(a).startswith("Output "+out+":"),"Output activity matrix tidak cocok.")
                linked=[x.strip() for x in txt(d).split(",") if x.strip()]
            elif d:
                linked=[x.strip() for x in txt(d).split(",") if x.strip()]
            check(all(x in indicators and indicators[x]["level"]==out for x in linked),"Rujukan indikator aktivitas tidak cocok.")
            activities[b]={"code":b,"output":out,"title":txt(c),"indicators":list(linked),"means":txt(e),"assumptions":txt(f)}
        for a,b,c,d,e,f,g,h in rows("Annual targets",4,8):
            a=txt(a)
            if not CODE.fullmatch(a): continue
            check(a in indicators and a not in annual,"Kode target tahunan tidak dikenal atau duplikat.")
            annual[a]=True
            indicators[a]["annualSource"]=txt(h)
            indicators[a]["annualTitle"]=txt(b)
            for year,v in enumerate((d,e,f,g),1):
                if v is not None:
                    indicators[a]["annual"][str(year)]={"label":txt(v),"metric":metric(v)}
        # Optional actuals: explicit unit prevents comparing percentages with counts.
        if "Annual actuals" in wb.sheetnames:
            for code,year,value,unit,note in rows("Annual actuals",2,5):
                if all(v is None for v in (code,year,value,unit,note)): continue
                code,year,unit=txt(code),txt(year),txt(unit)
                check(code in indicators and year in ("1","2","3","4"),"Kode/tahun Annual actuals tidak valid.")
                if value is None: continue
                check(type(value) in (int,float) and math.isfinite(value) and unit in ("count","%","ha") and (unit=="%" or value>=0),"Nilai/unit Annual actuals tidak valid.")
                check(year not in indicators[code]["actuals"],"Realisasi tahunan duplikat.")
                indicators[code]["actuals"][year]={"value":value,"unit":unit,"note":txt(note)}
        return {"levels":list(levels.values()),"indicators":list(indicators.values()),"activities":list(activities.values())}
    finally:
        wb.close()

def read_logframe(path):
    return parse_logframe(path.read_bytes())
