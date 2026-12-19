"""One ASGI worker per instance. OAuth flows, grants and data never leave session RAM."""
import asyncio
import time
import json
import sqlite3
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from urllib.parse import urlsplit

import httpx
import jwt
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .config import Config
from .google import Denied, access, finish, random_id, start
from .sync import Unavailable, synchronize, list_folder, info, FOLDER
from .program import read_plan, year_index, create_folder, resolve_roots
from .manual_progress import ProgressStore, ProgressInvalid, ProgressConflict, allowed_keys
from .program_schedule import CUSTOM_KEY, normalize_schedule
from .logframe import read_logframe
from .workbook import Invalid
from .upload import UploadInvalid, UploadUnknown, create_document, filename, verify_content
from .team_upload import CodeGate, assert_under_root

WEB=Path(__file__).resolve().parents[1]/"web"


def create_app(config=None, transport=None):
    cfg=config or Config.from_env()
    local=cfg.mode=="local"
    flows,sessions={},{}
    offline={"lock":asyncio.Lock()}
    sid="__Host-waves" if cfg.secure else "waves"
    flow_cookie=sid+"-flow"
    cookie_options=dict(httponly=True,secure=cfg.secure,samesite="lax",path="/")
    throttle=asyncio.Semaphore(3)
    upload_slots=asyncio.Semaphore(2)
    program_write_lock=asyncio.Lock()
    progress_store=ProgressStore(cfg.manual_progress_db) if cfg.manual_progress_db else None
    code_gate=CodeGate(cfg.upload_code_hash)
    owner_link={"key":None}

    def check_code(request):
        code_gate.check(request.headers.get("x-waves-upload-code",""),request.client.host if request.client else "unknown")

    def owner_session():
        key=owner_link["key"]
        session=sessions.get(key)
        if not session or session.get("email")!=cfg.team_owner or session["expires"]<=time.time():
            return None,None
        return key,session

    def team_status(session):
        return {"enabled":bool(cfg.team_owner),"connected":bool(owner_session()[1]),
                "canConnect":bool(cfg.team_owner and session.get("email")==cfg.team_owner),
                "codeRequired":bool(cfg.upload_enabled)}


    def purge():
        for store in (flows,sessions):
            for key in list(store):
                if store[key]["expires"]<=time.time():
                    store.pop(key,None)

    async def expire():
        while True:
            await asyncio.sleep(60)
            purge()

    @asynccontextmanager
    async def lifespan(app):
        async with httpx.AsyncClient(transport=transport,timeout=httpx.Timeout(25,connect=6),
                                     follow_redirects=False,trust_env=False) as http:
            app.state.http=http
            cleaner=asyncio.create_task(expire())
            try:
                yield
            finally:
                cleaner.cancel()
                with suppress(asyncio.CancelledError):
                    await cleaner
                sessions.clear()
                flows.clear()
                offline.clear()

    app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None,lifespan=lifespan)
    app.add_middleware(TrustedHostMiddleware,allowed_hosts=[urlsplit(cfg.origin).hostname])

    @app.middleware("http")
    async def safety(req: Request,call_next):
        origin=req.headers.get("origin")
        protected=req.url.path.startswith("/api/") or req.method not in ("GET","HEAD")
        loopback=req.client and req.client.host in ("127.0.0.1","::1")
        if local and not loopback or protected and (
                req.headers.get("x-waves")!="1" or origin and origin!=cfg.origin
                or req.headers.get("sec-fetch-site","same-origin") not in ("same-origin","none")):
            return JSONResponse({"detail":"Akses ditolak."},status_code=403)
        res=await call_next(req)
        res.headers.update({"Cache-Control":"private, no-store","X-Frame-Options":"DENY",
                            "X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",
                            "Permissions-Policy":"camera=(), microphone=(), geolocation=()",
                            "Cross-Origin-Resource-Policy":"same-origin",
                            "Content-Security-Policy":"default-src 'self'; script-src 'self'; "
                            "style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; "
                            "base-uri 'none'; form-action 'self'; frame-ancestors 'none'"})
        if cfg.secure:
            res.headers["Strict-Transport-Security"]="max-age=31536000"
        return res

    @app.get("/healthz")
    async def health():
        return {"status":"ok"}

    @app.get("/drive/open")
    async def open_drive():
        # Drive's Open with can grant per-file access. Never follow arbitrary state/IDs.
        return RedirectResponse("/",status_code=303)

    @app.get("/auth/login")
    async def login(request:Request):
        if local:
            raise HTTPException(404)
        purge()
        if len(flows)>=300 or len(sessions)>=100:
            raise HTTPException(429,"Kapasitas sesi penuh.")
        key=random_id()
        flow,url=start(cfg)
        flows.pop(request.cookies.get(flow_cookie),None)
        flows[key]=flow
        res=RedirectResponse(url,status_code=303)
        res.set_cookie(flow_cookie,key,max_age=600,**cookie_options)
        return res

    @app.get("/auth/callback")
    async def callback(request:Request,code:str="",state:str=""):
        flow=flows.pop(request.cookies.get(flow_cookie),None)
        try:
            session=await finish(app.state.http,cfg,flow,code,state)
        except (Denied,jwt.PyJWTError,httpx.HTTPError,KeyError,ValueError,TypeError):
            res=RedirectResponse("/?denied",status_code=303)
        else:
            sessions.pop(request.cookies.get(sid),None)
            key=random_id()
            sessions[key]={**session,"lock":asyncio.Lock()}
            res=RedirectResponse("/",status_code=303)
            res.set_cookie(sid,key,max_age=28800,**cookie_options)
        res.delete_cookie(flow_cookie,**cookie_options)
        return res

    @app.post("/auth/logout")
    async def logout(request:Request):
        sessions.pop(request.cookies.get(sid),None)
        flows.pop(request.cookies.get(flow_cookie),None)
        res=JSONResponse({"ok":True})
        res.delete_cookie(sid,**cookie_options)
        res.delete_cookie(flow_cookie,**cookie_options)
        res.headers["Clear-Site-Data"]='"cache", "storage"'
        return res

    async def with_progress(result, session):
        status={"enabled":bool(progress_store),"canEdit":False,"records":{},"schedules":{}}
        if progress_store:
            try:
                plan=await asyncio.to_thread(read_plan,cfg.program_plan_path)
                keys=allowed_keys(plan)
                status["schedules"]=await asyncio.to_thread(progress_store.schedules,keys)
                status["records"]=await asyncio.to_thread(progress_store.records,keys | set(status["schedules"]))
                status["canEdit"]=session.get("email") in cfg.manual_progress_editors
            except (Invalid,sqlite3.Error,OSError,ValueError):
                # A broken optional registry must not make the official tracker unavailable.
                status.update(enabled=False,canEdit=False,records={},schedules={})
        return {**result,"manualProgress":status,"teamUpload":team_status(session)}

    @app.get("/api/data")
    async def data(request:Request):
        purge()
        key=request.cookies.get(sid)
        session=offline if local else sessions.get(key)
        if not session:
            raise HTTPException(401,"Silakan masuk.")
        async with session["lock"]:
            if not local and sessions.get(key) is not session:
                raise HTTPException(401)
            if session.get("last") and time.monotonic()-session["last"]<5:
                return JSONResponse(await with_progress(session["result"],session))
            try:
                async with throttle, asyncio.timeout(90):
                    result=await synchronize(app.state.http,cfg,session)
            except (Denied,Unavailable) as exc:
                sessions.pop(key,None)
                raise HTTPException(401 if isinstance(exc,Denied) else 403,"Akses Google diperlukan.") from None
            except Invalid as exc:
                raise HTTPException(422,str(exc)) from None
            except (httpx.HTTPError,OSError,KeyError,ValueError,TimeoutError):
                raise HTTPException(503,"Sumber belum bisa dibaca. Coba lagi.") from None
            if not local and (sessions.get(key) is not session or session["expires"]<=time.time()):
                raise HTTPException(401)
            return JSONResponse(await with_progress(result,session))


    @app.post("/api/activities/{activity_id}/documents", status_code=201)
    async def upload_document(activity_id:int, request:Request):
        purge()
        key=request.cookies.get(sid)
        session=sessions.get(key)
        if local or not cfg.upload_enabled:
            raise HTTPException(403,"Upload belum diaktifkan pada server.")
        if not session:
            raise HTTPException(401,"Silakan masuk.")
        check_code(request)
        if request.headers.get("content-type") != "application/octet-stream":
            raise HTTPException(415,"Gunakan pengiriman berkas biner.")
        spec=cfg.folders.get(str(activity_id))
        if not spec:
            raise HTTPException(404,"Folder aktivitas belum dipetakan.")
        try:
            name=filename(request.headers.get("x-waves-filename",""))
            declared=request.headers.get("content-length")
            if declared is not None and not (0 < int(declared) <= cfg.upload_max_bytes):
                raise HTTPException(413,"Ukuran berkas melampaui batas atau kosong.")
        except UploadInvalid as exc:
            raise HTTPException(415,str(exc)) from None
        except ValueError:
            raise HTTPException(400,"Ukuran berkas tidak valid.") from None
        if upload_slots.locked():
            raise HTTPException(429,"Unggahan sedang penuh. Coba lagi nanti.")
        async with upload_slots, session["lock"]:
            if sessions.get(key) is not session or session["expires"]<=time.time():
                raise HTTPException(401,"Silakan masuk kembali.")
            try:
                async with asyncio.timeout(180):
                    # Re-read workbook/folder metadata before accepting data.
                    async with throttle:
                        current=await synchronize(app.state.http,cfg,session)
                    if request.headers.get("x-waves-source") != current["digest"]:
                        raise HTTPException(409,"Versi sumber berubah. Sinkronkan sebelum mengunggah.")
                    doc=current["documents"].get(str(activity_id))
                    if not doc or doc.get("error") or not doc.get("canUpload"):
                        raise HTTPException(403,"Akun tidak memiliki izin upload pada folder aktivitas ini.")
                    if any(item["name"] == name for item in doc["files"]):
                        raise HTTPException(409,"Nama berkas sudah terlihat dalam folder. Ubah nama sebelum upload.")
                    payload=bytearray()
                    async for chunk in request.stream():
                        if len(payload)+len(chunk)>cfg.upload_max_bytes:
                            raise HTTPException(413,"Ukuran berkas melampaui batas.")
                        payload.extend(chunk)
                    if not payload:
                        raise HTTPException(400,"Berkas kosong.")
                    content=bytes(payload)
                    mime=verify_content(name,content)
                    if sessions.get(key) is not session or session["expires"]<=time.time():
                        raise HTTPException(401,"Silakan masuk kembali.")
                    auth={"Authorization":"Bearer "+await access(app.state.http,cfg,session)}
                    if cfg.main_root:await assert_under_root(app.state.http,auth,spec["id"],cfg.main_root)
                    # Invalidate the session cache even if the final response is uncertain.
                    session["last"]=0
                    created=await create_document(app.state.http,auth,spec["id"],name,mime,content)
                    return JSONResponse({"file":created,"message":"Dokumen berhasil disimpan di Google Drive."},status_code=201)
            except UploadInvalid as exc:
                raise HTTPException(415,str(exc)) from None
            except Denied:
                sessions.pop(key,None)
                raise HTTPException(401,"Akses Google berakhir. Masuk kembali.") from None
            except Unavailable:
                raise HTTPException(403,"Google Drive menolak izin. Periksa akses folder.") from None
            except Invalid as exc:
                raise HTTPException(422,str(exc)) from None
            except (UploadUnknown,httpx.HTTPError,TimeoutError,OSError,KeyError,ValueError):
                session["last"]=0
                raise HTTPException(503,"Hasil unggahan belum dapat dikonfirmasi. Periksa Google Drive sebelum mengulang.") from None

    async def program_target(request, year, key, session):
        if year not in ("1","2","3","4") or len(key)>250:
            raise HTTPException(404,"Folder tidak ditemukan.")
        plan=await asyncio.to_thread(read_plan,cfg.program_plan_path)
        logframe=await asyncio.to_thread(read_logframe,cfg.logframe_path) if cfg.logframe_path else None
        auth={"Authorization":"Bearer "+await access(app.state.http,cfg,session)}
        if cfg.main_root:plan=await resolve_roots(app.state.http,auth,plan,cfg.main_root)
        index=await year_index(app.state.http,auth,plan,logframe,year,cfg.upload_enabled)
        matches=[x for x in index["entries"]+index["choices"] if x["key"]==key]
        if len(matches)!=1 or index["error"]:
            raise HTTPException(404,"Folder belum dipetakan atau tidak dapat diperiksa.")
        return auth,plan,index,matches[0]

    @app.put("/api/manual-progress/{year}/{key}")
    async def save_progress(year:str,key:str,request:Request):
        purge()
        s_key=request.cookies.get(sid)
        session=sessions.get(s_key)
        if local or not session:
            raise HTTPException(401,"Masuk dengan Google.")
        if not progress_store or session.get("email") not in cfg.manual_progress_editors:
            raise HTTPException(403,"Anda tidak memiliki izin mengubah progres manual.")
        if request.headers.get("content-type")!="application/json":
            raise HTTPException(415,"Gunakan format JSON.")
        payload=bytearray()
        async for chunk in request.stream():
            if len(payload)+len(chunk)>2048:
                raise HTTPException(413,"Data terlalu besar.")
            payload.extend(chunk)
        try:
            body=json.loads(payload)
            if not isinstance(body,dict) or set(body)!={"value","expectedRevision"}:
                raise ProgressInvalid("Format pengisian tidak valid.")
            async with session["lock"]:
                if sessions.get(s_key) is not session or session["expires"]<=time.time():
                    raise HTTPException(401,"Masuk kembali.")
                plan=await asyncio.to_thread(read_plan,cfg.program_plan_path)
                activity=f"{year}:{key}"
                keys=allowed_keys(plan)
                if activity not in keys and activity not in await asyncio.to_thread(progress_store.schedules,keys):
                    raise HTTPException(404,"Aktivitas tidak terdaftar untuk pengisian manual.")
                # Require current access to the program workbook; no Drive write is performed.
                auth={"Authorization":"Bearer "+await access(app.state.http,cfg,session)}
                meta=await info(app.state.http,auth,cfg.book)
                if meta.get("capabilities",{}).get("canDownload") is not True:
                    raise Unavailable()
                return await asyncio.to_thread(progress_store.write,activity,body["value"],body["expectedRevision"])
        except ProgressConflict as exc:
            raise HTTPException(409,str(exc)) from None
        except (ProgressInvalid,json.JSONDecodeError,UnicodeDecodeError):
            raise HTTPException(422,"Target, realisasi, satuan atau revisi tidak valid.") from None
        except Denied:
            sessions.pop(s_key,None)
            raise HTTPException(401,"Akses Google berakhir.") from None
        except Unavailable:
            raise HTTPException(403,"Periksa izin sumber program.") from None
        except (Invalid,OSError,sqlite3.Error,httpx.HTTPError,ValueError,KeyError):
            raise HTTPException(503,"Penyimpanan progres belum dikonfirmasi. Muat ulang sebelum mencoba lagi.") from None

    @app.put("/api/program-schedule/{year}/{key}")
    async def save_schedule(year:str,key:str,request:Request):
        purge()
        s_key=request.cookies.get(sid)
        session=sessions.get(s_key)
        if local or not session:
            raise HTTPException(401,"Masuk dengan Google.")
        if not progress_store or session.get("email") not in cfg.manual_progress_editors:
            raise HTTPException(403,"Anda tidak memiliki izin mengubah rencana program.")
        if request.headers.get("content-type")!="application/json":
            raise HTTPException(415,"Gunakan format JSON.")
        payload=bytearray()
        async for chunk in request.stream():
            if len(payload)+len(chunk)>4096:
                raise HTTPException(413,"Data terlalu besar.")
            payload.extend(chunk)
        try:
            body=json.loads(payload)
            if not isinstance(body,dict) or set(body)!={"value","expectedRevision"}:
                raise ProgressInvalid("Format pengisian tidak valid.")
            if year not in ("1","2","3","4"):
                raise HTTPException(404,"Tahun program tidak valid.")
            async with session["lock"],program_write_lock:
                if sessions.get(s_key) is not session or session["expires"]<=time.time():
                    raise HTTPException(401,"Masuk kembali.")
                plan=await asyncio.to_thread(read_plan,cfg.program_plan_path)
                activity=f"{year}:{key}"
                if activity not in allowed_keys(plan) and not CUSTOM_KEY.fullmatch(key):
                    raise HTTPException(404,"Aktivitas tidak terdaftar.")
                value=normalize_schedule(body["value"],cfg.years.get(year))
                # Plan identity remains canonical: edit only the schedule and supplementary metadata.
                planned=next((item for item in plan["years"].get(year,[]) if item["key"]==key and not item.get("optional")),None)
                if planned:
                    value["name"]=planned["name"]
                    value["code"]=str(planned.get("code") or "")
                auth={"Authorization":"Bearer "+await access(app.state.http,cfg,session)}
                meta=await info(app.state.http,auth,cfg.book)
                if meta.get("capabilities",{}).get("canDownload") is not True:
                    raise Unavailable()
                return await asyncio.to_thread(progress_store.write_schedule,activity,value,body["expectedRevision"])
        except ProgressConflict as exc:
            raise HTTPException(409,str(exc)) from None
        except ProgressInvalid as exc:
            raise HTTPException(422,str(exc)) from None
        except (json.JSONDecodeError,UnicodeDecodeError):
            raise HTTPException(422,"Format pengisian tidak valid.") from None
        except Denied:
            sessions.pop(s_key,None)
            raise HTTPException(401,"Akses Google berakhir.") from None
        except Unavailable:
            raise HTTPException(403,"Periksa izin sumber program.") from None
        except (Invalid,OSError,sqlite3.Error,httpx.HTTPError,ValueError,KeyError):
            raise HTTPException(503,"Penyimpanan jadwal belum dikonfirmasi. Muat ulang sebelum mencoba lagi.") from None

    @app.api_route("/api/program/{year}/{key}",methods=["GET","POST"])
    @app.post("/api/program/{year}/{key}/documents")
    async def program_folder(year:str,key:str,request:Request):
        purge()
        s_key=request.cookies.get(sid)
        session=sessions.get(s_key)
        if local or not session:
            raise HTTPException(401,"Masuk dengan Google.")
        write=request.method=="POST"
        if write and not cfg.upload_enabled:
            raise HTTPException(403,"Pembuatan folder dan upload belum diaktifkan.")
        upload=request.url.path.endswith("/documents")
        if upload:check_code(request)
        async with session["lock"],program_write_lock,asyncio.timeout(180):
            if sessions.get(s_key) is not session or session["expires"]<=time.time():
                raise HTTPException(401,"Masuk kembali.")
            try:
                auth,plan,index,entry=await program_target(request,year,key,session)
                if entry["state"]=="duplicate":
                    raise HTTPException(409,"Ada dua folder bernama sama; rapikan pemetaan di Drive.")
                folder=entry["folder"]
                if not folder:
                    if not write or upload or not index["canCreate"] or entry["state"]!="missing":
                        raise HTTPException(403,"Folder belum tersedia atau izin tidak mencukupi.")
                    session["last"]=0
                    item=await create_folder(app.state.http,auth,plan["roots"][year],entry["name"])
                    return JSONResponse({"folder":item,"message":"Folder berhasil dibuat."},status_code=201)
                if write and not upload:
                    return {"folder":folder,"message":"Folder sudah tersedia; tidak dibuat ulang."}
                doc=await list_folder(app.state.http,auth,{"id":folder["id"]},cfg.upload_enabled)
                if not upload:
                    return doc
                if not doc["canUpload"]:
                    raise HTTPException(403,"Akun tidak memiliki izin upload.")
                if cfg.main_root:await assert_under_root(app.state.http,auth,folder["id"],cfg.main_root)
                if request.headers.get("content-type")!="application/octet-stream":
                    raise HTTPException(415,"Gunakan pengiriman berkas biner.")
                name=filename(request.headers.get("x-waves-filename",""))
                if any(item["name"]==name for item in doc["files"]+doc["folders"]):
                    raise HTTPException(409,"Nama sudah tersedia dalam folder.")
                declared=request.headers.get("content-length")
                if declared is not None and not 0<int(declared)<=cfg.upload_max_bytes:
                    raise HTTPException(413,"Ukuran berkas tidak valid.")
                payload=bytearray()
                async for chunk in request.stream():
                    if len(payload)+len(chunk)>cfg.upload_max_bytes:
                        raise HTTPException(413,"Ukuran berkas melampaui batas.")
                    payload.extend(chunk)
                if not payload:
                    raise HTTPException(400,"Berkas kosong.")
                content=bytes(payload)
                mime=verify_content(name,content)
                if sessions.get(s_key) is not session or session["expires"]<=time.time():
                    raise HTTPException(401,"Masuk kembali.")
                session["last"]=0
                file=await create_document(app.state.http,auth,folder["id"],name,mime,content)
                return JSONResponse({"file":file,"message":"Dokumen berhasil disimpan di Google Drive."},status_code=201)
            except UploadInvalid as exc:
                raise HTTPException(415,str(exc)) from None
            except Denied:
                sessions.pop(s_key,None)
                raise HTTPException(401,"Akses Google berakhir.") from None
            except Unavailable:
                raise HTTPException(403,"Periksa izin Drive.") from None
            except (UploadUnknown,httpx.HTTPError,TimeoutError,OSError,KeyError,ValueError):
                session["last"]=0
                raise HTTPException(503,"Operasi belum dikonfirmasi. Periksa Drive sebelum mengulang.") from None

    @app.post("/api/team/connect")
    async def connect_team(request:Request):
        purge()
        key=request.cookies.get(sid)
        session=sessions.get(key)
        if not cfg.team_owner or not session or session.get("email")!=cfg.team_owner:
            raise HTTPException(403,"Hanya akun pemilik Drive yang ditetapkan dapat mengaktifkan unggahan tim.")
        async with session["lock"]:
            try:
                auth={"Authorization":"Bearer "+await access(app.state.http,cfg,session)}
                meta=await info(app.state.http,auth,cfg.book)
                if not meta.get("capabilities",{}).get("canDownload"):
                    raise Unavailable()
                root=await list_folder(app.state.http,auth,{"id":cfg.main_root},True)
                if not root["canUpload"]:raise Unavailable()
                if sessions.get(key) is not session or session["expires"]<=time.time():
                    raise HTTPException(401,"Masuk kembali.")
                owner_link["key"]=key
                return team_status(session)
            except (Denied,Unavailable,httpx.HTTPError,ValueError,KeyError):
                raise HTTPException(403,"Akun utama belum memiliki otorisasi Drive pada sumber dan folder induk.") from None

    @app.post("/api/team/disconnect")
    async def disconnect_team(request:Request):
        session=sessions.get(request.cookies.get(sid))
        if not cfg.team_owner or not session or session.get("email")!=cfg.team_owner:
            raise HTTPException(403,"Hanya pemilik dapat memutus koneksi.")
        owner_link["key"]=None
        return team_status(session)

    @app.post("/api/team/destinations")
    async def guest_destinations(request:Request):
        if not cfg.team_owner:raise HTTPException(503,"Unggahan tim belum dikonfigurasi.")
        check_code(request)
        purge()
        owner_key,session=owner_session()
        if not session:raise HTTPException(503,"Drive utama belum terhubung. Hubungi admin WAVES.")
        async with session["lock"]:
            try:
                if owner_key!=owner_link["key"] or sessions.get(owner_key) is not session or session["expires"]<=time.time():
                    raise HTTPException(503,"Drive utama tidak terhubung.")
                auth={"Authorization":"Bearer "+await access(app.state.http,cfg,session)}
                plan=await asyncio.to_thread(read_plan,cfg.program_plan_path)
                plan=await resolve_roots(app.state.http,auth,plan,cfg.main_root)
                dest=[{"kind":"program","year":y,"key":item["key"],"title":item["name"]}
                      for y in ("1","2","3","4") if plan["roots"].get(y)
                      for item in plan["years"].get(y,[]) if f"{y}:{item['key']}" in allowed_keys(plan)]
                # Only configured titles, never Drive file names, URLs, IDs or workbook data.
                dest.extend({"kind":"tracker","year":"0","key":k,"title":v["title"]} for k,v in cfg.folders.items())
                return {"destinations":dest,"maxBytes":cfg.upload_max_bytes}
            except (Denied,Unavailable,httpx.HTTPError,Invalid,OSError,ValueError,KeyError):
                raise HTTPException(503,"Tujuan unggahan belum dapat diverifikasi.") from None

    @app.post("/api/team/upload/{kind}/{year}/{key}",status_code=201)
    async def guest_upload(kind:str,year:str,key:str,request:Request):
        if not cfg.team_owner:raise HTTPException(503,"Unggahan tim belum dikonfigurasi.")
        check_code(request)
        purge()
        owner_key,session=owner_session()
        if not session:raise HTTPException(503,"Drive utama belum terhubung. Hubungi admin WAVES.")
        if request.headers.get("content-type")!="application/octet-stream":
            raise HTTPException(415,"Gunakan pengiriman berkas biner.")
        if upload_slots.locked():raise HTTPException(429,"Unggahan sedang penuh.")
        try:
            name=filename(request.headers.get("x-waves-filename",""))
            declared=request.headers.get("content-length")
            if declared is not None and not 0<int(declared)<=cfg.upload_max_bytes:
                raise HTTPException(413,"Ukuran berkas tidak valid.")
            async with asyncio.timeout(180),upload_slots,session["lock"],program_write_lock:
                if owner_key!=owner_link["key"] or sessions.get(owner_key) is not session or session["expires"]<=time.time():
                    raise HTTPException(503,"Drive utama tidak terhubung.")
                auth={"Authorization":"Bearer "+await access(app.state.http,cfg,session)}
                if kind=="program":
                    configured=await asyncio.to_thread(read_plan,cfg.program_plan_path)
                    if f"{year}:{key}" not in allowed_keys(configured):raise HTTPException(404,"Aktivitas tidak terdaftar.")
                    auth,plan,index,entry=await program_target(request,year,key,session)
                    if entry["state"]!="ready" or not entry.get("folder"):
                        raise HTTPException(409,"Folder aktivitas belum siap. Hubungi admin.")
                    folder=entry["folder"]["id"]
                elif kind=="tracker" and year=="0" and key in cfg.folders:
                    spec=cfg.folders[key]
                    # Verify workbook identity and row title before using any configured tracker folder.
                    async with throttle:
                        snapshot=await synchronize(app.state.http,cfg,session)
                    if not any(str(g["id"])==key and g["title"]==spec["title"] for g in snapshot["groups"]):
                        raise HTTPException(404,"Pemetaan aktivitas tracker berubah.")
                    folder=spec["id"]
                else:raise HTTPException(404,"Tujuan tidak terdaftar.")
                await assert_under_root(app.state.http,auth,folder,cfg.main_root)
                doc=await list_folder(app.state.http,auth,{"id":folder},True)
                if not doc["canUpload"]:raise HTTPException(403,"Folder tujuan tidak dapat menerima unggahan.")
                if any(x["name"]==name for x in doc["files"]+doc["folders"]):
                    raise HTTPException(409,"Nama berkas sudah tersedia. Ubah nama sebelum mengirim.")
                payload=bytearray()
                async for chunk in request.stream():
                    if len(payload)+len(chunk)>cfg.upload_max_bytes:raise HTTPException(413,"Ukuran berkas melampaui batas.")
                    payload.extend(chunk)
                if not payload:raise HTTPException(400,"Berkas kosong.")
                content=bytes(payload)
                mime=verify_content(name,content)
                if owner_key!=owner_link["key"] or sessions.get(owner_key) is not session or session["expires"]<=time.time():
                    raise HTTPException(503,"Drive utama tidak terhubung.")
                session["last"]=0
                result=await create_document(app.state.http,auth,folder,name,mime,content)
                # Prevent stale snapshots after a confirmed guest upload, without altering progress.
                for cached in sessions.values():cached["last"]=0
                return {"file":{"name":result["name"],"size":result["size"]},"message":"Dokumen berhasil disimpan."}
        except UploadInvalid as exc:raise HTTPException(415,str(exc)) from None
        except Denied:
            sessions.pop(owner_key,None)
            raise HTTPException(503,"Otorisasi akun utama berakhir. Hubungi admin.") from None
        except Unavailable:raise HTTPException(403,"Tujuan di luar root utama atau izin Google tidak tersedia.") from None
        except (UploadUnknown,httpx.HTTPError,TimeoutError,Invalid,OSError,ValueError,KeyError):
            raise HTTPException(503,"Hasil unggahan belum dapat dikonfirmasi. Hubungi admin sebelum mengulang.") from None

    app.mount("/",StaticFiles(directory=WEB,html=True),name="web")
    return app
