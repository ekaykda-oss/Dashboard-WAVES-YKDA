"""Per-session snapshots. A failed read never advances the successful sync clock."""
import asyncio
import hashlib
import json
import time
from datetime import datetime, timezone

import httpx

from .google import Denied, access
from .workbook import LIMIT, check, parse

DRIVE = "https://www.googleapis.com/drive/v3/files"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
SHEET = "application/vnd.google-apps.spreadsheet"
FOLDER = "application/vnd.google-apps.folder"
SHORTCUT = "application/vnd.google-apps.shortcut"


class Unavailable(Exception):
    pass


def ok(response):
    if response.status_code==401:
        raise Denied()
    if response.status_code in (403,404):
        raise Unavailable()
    response.raise_for_status()


async def info(http, auth, key):
    resp = await http.get(DRIVE+"/"+key, headers=auth,
                          params=dict(supportsAllDrives="true",
                                      fields="id,name,version,modifiedTime,mimeType,trashed,driveId,parents,capabilities(canDownload,canAddChildren)"))
    ok(resp)
    meta = resp.json()
    if meta.get("trashed"):
        raise Unavailable()
    return meta


async def download(http, auth, cfg, meta):
    url=DRIVE+"/"+cfg.book
    if meta["mimeType"] == SHEET:
        url+="/export"
        params={"mimeType":XLSX}
    else:
        check(meta["mimeType"]==XLSX, "ID sumber harus menunjuk XLSX atau Google Sheets.")
        params={"alt":"media","supportsAllDrives":"true"}
    chunks=bytearray()
    async with http.stream("GET",url,headers=auth,params=params) as response:
        ok(response)
        async for piece in response.aiter_bytes():
            chunks.extend(piece)
            check(len(chunks)<=LIMIT, "Unduhan melebihi batas.")
    return bytes(chunks)


async def list_folder(http, auth, spec, upload_enabled=False):
    key=spec["id"]
    meta=await info(http,auth,key)
    if meta["mimeType"]!=FOLDER:
        raise Unavailable()
    params=dict(q=f"'{key}' in parents and trashed = false",pageSize="500",spaces="drive",
                supportsAllDrives="true",includeItemsFromAllDrives="true",
                fields="nextPageToken,incompleteSearch,files(id,name,mimeType,modifiedTime,version)")
    if meta.get("driveId"):
        params.update(corpora="drive",driveId=meta["driveId"])
    files=[]
    folders=[]
    for _page in range(10):
        response=await http.get(DRIVE,headers=auth,params=params)
        ok(response)
        page=response.json()
        if page.get("incompleteSearch"):
            raise Unavailable()
        for item in page.get("files",[]):
            if item["mimeType"] == FOLDER:
                folders.append({**item,"url":"https://drive.google.com/drive/folders/"+item["id"]})
            elif item["mimeType"] != SHORTCUT:
                files.append({**item,"url":"https://drive.google.com/open?id="+item["id"]})
        if not page.get("nextPageToken"):
            break
        params["pageToken"]=page["nextPageToken"]
    else:
        raise Unavailable()
    required=spec.get("required",[])
    names={x["name"] for x in files}
    return dict(folders=sorted(folders,key=lambda x:(x["name"],x["id"])),files=sorted(files,key=lambda x:(x["name"],x["id"])),required=required,
                missing=[x for x in required if x not in names],
                url="https://drive.google.com/drive/folders/"+key,
                canUpload=upload_enabled and meta.get("capabilities",{}).get("canAddChildren") is True)


async def documents(http,auth,cfg,book):
    titles={str(g["id"]):g["title"] for g in book["groups"]}
    semaphore=asyncio.Semaphore(4)

    async def one(row,spec):
        if titles.get(row)!=spec["title"]:
            return row,{"error":True}
        async with semaphore:
            try:
                return row,await list_folder(http,auth,spec,cfg.upload_enabled)
            except (Unavailable,httpx.HTTPError):
                return row,{"error":True}

    return dict(await asyncio.gather(*(one(row,spec) for row,spec in cfg.folders.items())))


def diff(previous, book, docs):
    if not previous:
        return "Pembacaan pertama sesi ini."
    old=previous["master"]
    new=book["master"]
    changes=sum(old.get(k)!=new.get(k) for k in old.keys()|new.keys())
    notes=[]
    if previous["digest"]!=book["digest"]:
        notes.append(f"Sumber diperbarui. {changes} baris kalender berubah.")
    for k,doc in docs.items():
        before=previous["documents"].get(k)
        if doc.get("error") or not before or before.get("error"):
            continue
        left={f["id"]:f for f in before["files"]}
        right={f["id"]:f for f in doc["files"]}
        added=len(right.keys()-left.keys())
        gone=len(left.keys()-right.keys())
        edited=sum(left[x]!=right[x] for x in left.keys()&right.keys())
        if added or gone or edited:
            notes.append(f"D{k} · {added} baru, {edited} berubah, {gone} tidak lagi terlihat.")
    return " ".join(notes) or "Tidak ada perubahan terdeteksi."


def read_local(path):
    with path.open("rb") as f:
        return parse(f.read(LIMIT+1))


async def synchronize(http, cfg, session):
    from .logframe import read_logframe
    from .program import read_plan, year_index, resolve_roots
    previous=session.get("result")
    auth=None
    docs={}
    if cfg.mode=="local":
        stat=cfg.path.stat()
        filename=cfg.path.name
        revision=(stat.st_mtime_ns,stat.st_size)
        book=previous if previous and revision==session.get("revision") else await asyncio.to_thread(read_local,cfg.path)
    else:
        auth={"Authorization":"Bearer "+await access(http,cfg,session)}
        meta=await info(http,auth,cfg.book)
        if meta.get("capabilities",{}).get("canDownload") is not True:
            raise Unavailable()
        filename=meta["name"]
        revision=meta.get("version") or meta.get("modifiedTime")
        if previous and revision and revision==session.get("revision"):
            book=previous
        else:
            buf=await download(http,auth,cfg,meta)
            book=await asyncio.to_thread(parse,buf)
        docs=await documents(http,auth,cfg,book)
    logframe=await asyncio.to_thread(read_logframe,cfg.logframe_path) if cfg.logframe_path else None
    plan=await asyncio.to_thread(read_plan,cfg.program_plan_path)
    if cfg.main_root and auth: plan=await resolve_roots(http,auth,plan,cfg.main_root)
    program_docs=await asyncio.gather(*(year_index(http,auth,plan,logframe,str(y),cfg.upload_enabled,include_counts=True) for y in range(1,5))) if cfg.program_plan_path else []
    digest=hashlib.sha256(json.dumps([docs,logframe,program_docs],sort_keys=True).encode()).hexdigest()
    partial=any(d.get("error") for d in docs.values())
    changes=diff(previous,book,docs)
    if partial:
        changes="Sebagian folder tidak dapat diperiksa. "+changes
    result={**book, "filename":filename, "mode":cfg.mode,"email":session.get("email"),
            "synced":datetime.now(timezone.utc).isoformat(),"years":cfg.years,
            "interval":cfg.interval,"documents":docs,"docDigest":digest,"partial":partial,
            "changes":changes,"logframe":logframe,"programDocuments":dict(zip(("1","2","3","4"),program_docs)),"upload":{"enabled":cfg.upload_enabled,"maxBytes":cfg.upload_max_bytes}}
    session.update(revision=revision,result=result,last=time.monotonic())
    return result
