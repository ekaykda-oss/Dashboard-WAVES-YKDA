"""Annual document folders scoped to administrator-approved private Drive roots."""
import asyncio
import json
import re
import httpx
from pathlib import Path
from .workbook import check
from .config import FILE_ID
from .sync import DRIVE, FOLDER, info, list_folder, ok, Unavailable

KEY = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$")

def read_plan(path):
    if not path: return {"roots":{},"years":{}}
    p=Path(path)
    check(p.is_file() and p.stat().st_size<=256*1024,"Konfigurasi folder program tidak valid.")
    plan=json.loads(p.read_text(encoding="utf-8"))
    roots,years=plan.get("roots",{}),plan.get("years",{})
    check(isinstance(roots,dict) and isinstance(years,dict),"Format rencana folder tidak valid.")
    check(all(k in ("1","2","3","4") and (v=="" or FILE_ID.fullmatch(v)) for k,v in roots.items()),"ID root folder tidak valid.")
    check(len(set(v for v in roots.values() if v))==len([v for v in roots.values() if v]),"Root tiap tahun harus berbeda.")
    for year,items in years.items():
        check(year in ("1","2","3","4") and isinstance(items,list) and len(items)<=100,"Rencana tahun tidak valid.")
        keys,names=set(),set()
        for item in items:
            key,name=item.get("key",""),item.get("name","")
            check(KEY.fullmatch(key) and key not in keys and isinstance(name,str) and 0<len(name)<=240 and name==name.strip() and name not in names and not any(ord(c)<32 or c in "/\\" for c in name),"Nama atau kode folder tidak valid/duplikat.")
            keys.add(key); names.add(name)
    return {"roots":roots,"years":years}

def choices(plan,logframe,year):
    planned=list(plan["years"].get(year,[]))
    # Optional future folders, based on canonical activities; only created on request.
    if year in ("3","4"):
        planned += [{"key":a["code"],"name":a["code"][1:]+" "+a["title"].replace("/", "–").replace("\\", "–")[:195],"code":a["code"],"optional":True}
                    for a in (logframe or {}).get("activities",[]) if a["code"] not in {x["key"] for x in planned}]
    return planned

async def resolve_roots(http,auth,plan,main_root):
    # New program roots are discovered only as uniquely named immediate children.
    # Never overwrite the private plan or create/move any Google Drive folder implicitly.
    try:
        listing=await list_folder(http,auth,{"id":main_root})
    except (Unavailable,httpx.HTTPError):
        return {**plan,"roots":{}}
    from .team_upload import assert_under_root
    roots={}
    for year in ("1","2","3","4"):
        explicit=plan["roots"].get(year)
        if explicit:
            try:
                await assert_under_root(http,auth,explicit,main_root)
                roots[year]=explicit
            except (Unavailable,httpx.HTTPError):
                pass
        else:
            matches=[f for f in listing["folders"] if f["name"] in ("Tahun "+year,"Year "+year)]
            if len(matches)==1:roots[year]=matches[0]["id"]
    return {**plan,"roots":roots}

async def year_index(http,auth,plan,logframe,year,enabled,include_counts=False):
    root=plan["roots"].get(year)
    planned=choices(plan,logframe,year)
    base={"entries":[],"choices":[],"rootUrl":None,"canCreate":False,"error":False}
    def absent(item): return {**item,"state":"unmapped","folder":None}
    if not root or not auth:
        return {**base,"entries":[absent(x) for x in planned if not x.get("optional")],
                "choices":[absent(x) for x in planned if x.get("optional")]}
    try:
        listing=await list_folder(http,auth,{"id":root},enabled)
    except (Unavailable,httpx.HTTPError):
        return {**base,"entries":[absent(x) for x in planned if not x.get("optional")],"error":True}
    folders=listing["folders"]
    for item in planned:
        matches=[f for f in folders if f["name"]==item["name"]]
        entry={**item,"folder":matches[0] if len(matches)==1 else None,"state":"ready" if len(matches)==1 else "duplicate" if matches else "missing"}
        base["choices" if item.get("optional") and not matches else "entries"].append(entry)
    names={x["name"] for x in planned}
    for folder in folders:
        if folder["name"] not in names:
            base["entries"].append({"key":"existing-"+folder["id"],"name":folder["name"],"state":"ready","folder":folder})
    if include_counts:
        semaphore=asyncio.Semaphore(3)
        async def count(entry):
            if entry.get("optional") or entry["state"]!="ready" or entry["key"].startswith("existing-"):return
            async with semaphore:
                try:
                    result=await list_folder(http,auth,{"id":entry["folder"]["id"]})
                    entry["documentCount"]=len(result["files"])
                except (Unavailable,httpx.HTTPError):
                    entry["documentCount"]=None
        await asyncio.gather(*(count(e) for e in base["entries"]))
    return {**base,"rootUrl":listing["url"],"canCreate":listing["canUpload"]}

async def create_folder(http,auth,parent,name):
    response=await http.post(DRIVE,headers=auth,params={"supportsAllDrives":"true","fields":"id,name,mimeType,parents","ignoreDefaultVisibility":"true"},json={"name":name,"mimeType":FOLDER,"parents":[parent]})
    ok(response)
    item=response.json()
    check(FILE_ID.fullmatch(item.get("id","")) and item.get("name")==name and item.get("mimeType")==FOLDER and item.get("parents")==[parent],"Hasil pembuatan folder tidak terverifikasi.")
    return item
