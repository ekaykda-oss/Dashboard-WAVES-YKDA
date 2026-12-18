"""One ASGI worker per instance. OAuth flows, grants and data never leave session RAM."""
import asyncio
import time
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
from .google import Denied, finish, random_id, start
from .sync import Unavailable, synchronize
from .workbook import Invalid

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
                return JSONResponse(session["result"])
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
            return JSONResponse(result)

    app.mount("/",StaticFiles(directory=WEB,html=True),name="web")
    return app
