"""All miniature fixtures are generated only in tests. No program data in CI."""
import io
import json
import os
import time
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs,urlsplit

import httpx
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from openpyxl import Workbook, load_workbook

from app.config import Config

from app.main import create_app
from app.sync import DRIVE,FOLDER,XLSX,SHEET,synchronize,Unavailable
from app.workbook import parse,Invalid,day

SOURCE=os.getenv("WAVES_TEST_XLSX")
HDR={"X-Waves":"1"}
MASTER="Example Calendar"
SHEETS=["Dashboard",MASTER,"Example Partner A","Example Partner B"]


def fixture(values=(None,0,1),bad=False):
    b=Workbook()
    d=b.active
    d.title="Dashboard"
    m=b.create_sheet(MASTER)
    for s in SHEETS[2:]:
        b.create_sheet(s)
    d["B4"]="=2"
    d["C4"]="=1"
    d["D4"]="=SUM(F11,F12)/B4"
    d["E4"]="=SUM(G11,G12)/B4"
    d["F10"]="Capaian"
    m["AB3"]="Input realisasi (%)"
    m["Z3"]="Jenis baris"
    for i,(n,refs) in enumerate([(11,[5,6]),(12,[8])]):
        k=refs[0]-1
        d[f"A{n}"]=m[f"A{k}"]="Activity 1.1.1."
        d[f"B{n}"]=m[f"Y{k}"]="TEST"
        d[f"C{n}"]="Example "+str(i)
        m[f"Z{k}"]="Activity"
        d[f"D{n}"]=len(refs)
        d[f"E{n}"]=1
        cells=",".join(f"'{MASTER}'!AC{x}" for x in refs)
        d[f"F{n}"]=f"=SUM({cells})/D{n}"
        d[f"G{n}"]=f"=COUNT({cells})/D{n}"
    for k,v in zip((5,6,8),values):
        m[f"B{k}"]="1.1.1.1 Test"
        m[f"Y{k}"]="TEST"
        m[f"Z{k}"]="Task"
        m[f"AA{k}"]=1
        m[f"AB{k}"]=v
        m[f"AC{k}"]=f'=IF(ISNUMBER(AB{k}),AB{k},"")'
        m[f"E{k}"]=date(2027,1,1)
        m[f"F{k}"]=date(2027,1,2)
    if bad:
        d["D11"]=3
    buf=io.BytesIO()
    b.save(buf)
    return buf.getvalue()


def cfg(**extra):
    return Config.from_env(dict({"APP_ORIGIN":"https://monitor.example",
        "GOOGLE_CLIENT_ID":"test.apps.googleusercontent.com","GOOGLE_CLIENT_SECRET":"unit-test",
        "ALLOWED_EMAILS":"member@example.com","DRIVE_WORKBOOK_ID":"workbook",
        "DRIVE_FOLDERS":json.dumps({"11":{"id":"folder","title":"Example 0","required":["A","B"]}})},**extra))


class WorkbookTests(unittest.TestCase):
    def test_weighted_per_activity_not_per_task(self):
        book=parse(fixture())
        self.assertEqual(book["summary"]["progress"],0.5)
        self.assertEqual(book["summary"]["reporting"],0.75)
        self.assertIsNone(book["tasks"][0]["value"])
        self.assertEqual(book["tasks"][1]["value"],0)
        self.assertEqual(book["groups"][0]["code"],book["groups"][1]["code"])
        self.assertNotEqual(book["groups"][0]["id"],book["groups"][1]["id"])

    def test_invalid(self):
        for buf in (fixture(bad=True),fixture((4,0,0)),fixture(("-1",0,1)),fixture(("=1",0,1)),b"invalid"):
            with self.subTest(),self.assertRaises(Invalid):
                parse(buf)

    def test_dates(self):
        self.assertEqual(day("4 Oktober 2027"),"2027-10-04")
        self.assertIsNone(day("01/05/2027"))
        self.assertIsNone(day("31 April 2027"))

    def test_config(self):
        with self.assertRaises(Invalid):
            Config.from_env({})
        for param in (dict(DRIVE_SCOPE="drive"),dict(APP_ORIGIN="http://external.example"),
                      dict(ALLOWED_EMAILS="*"),dict(DRIVE_WORKBOOK_ID="../test"),
                      dict(PROGRAM_YEARS='{"1":["2020-01-01","2020-01-12"],"2":["2020-01-11","2020-12-10"]}')):
            with self.subTest(),self.assertRaises(Invalid):
                cfg(**param)

    @unittest.skipUnless(SOURCE,"Supply the private XLSX for local source reconciliation")
    def test_source_reconciliation(self):
        book=parse(Path(SOURCE).read_bytes())
        raw=load_workbook(SOURCE,read_only=True,data_only=True)
        try:
            d=list(raw[book["layout"]["names"]["dash"]].iter_rows(max_row=max(g["id"] for g in book["groups"]),
                                             max_col=10,values_only=True))
            groups=book["groups"]
            tasks=book["tasks"]
            self.assertEqual(len({t["row"] for t in tasks}),len(tasks))
            self.assertEqual(sum(len(g["refs"]) for g in groups),len(tasks))
            for calculated,cached in [(len(groups),d[3][1]),(book["summary"]["progress"],d[3][3]),
                                      (book["summary"]["reporting"],d[3][4])]:
                if isinstance(cached,(int,float)):
                    self.assertAlmostEqual(calculated,cached,places=8)
            for group in groups:
                row=d[group["id"]-1]
                for calculated,cached in zip(
                    (len(group["refs"]),group["progress"],group["reported"],group["completed"]),
                    (row[3],row[5],row[8],row[9])):
                    if isinstance(cached,(int,float)):
                        self.assertAlmostEqual(calculated,cached,places=8)
        finally:
            raw.close()

    def test_private_api(self):
        with TemporaryDirectory() as temp:
            source=Path(temp)/"synthetic.xlsx"
            source.write_bytes(fixture())
            config=Config.from_env(dict(WAVES_MODE="local",WAVES_XLSX=str(source)))
            with TestClient(create_app(config),base_url=config.origin,client=("127.0.0.1",4000)) as client:
                self.assertEqual(len(client.get("/api/data",headers=HDR).json()["tasks"]),3)
                self.assertEqual(client.get("/.env").status_code,404)
            with TestClient(create_app(config),base_url=config.origin) as client:
                self.assertEqual(client.get("/api/data",headers=HDR).status_code,403)


class GoogleMock:
    def __init__(self):
        self.key=rsa.generate_private_key(public_exponent=65537,key_size=2048)
        self.config=cfg()
        self.nonce="initial"
        self.claims={}
        self.content=fixture()
        self.calls=[]
        self.rev=1
        self.deny=False
        self.partial=False
        self.sheet=False

    def __call__(self,req):
        self.calls.append(req.url.path)
        url=str(req.url).split("?")[0]
        if url.endswith("/token"):
            post=parse_qs(req.content.decode())
            if post["grant_type"]==["refresh_token"]:
                return httpx.Response(200,json=dict(access_token="refreshed",token_type="Bearer"))
            assert post["code_verifier"]
            claims=dict(iss="https://accounts.google.com",aud=self.config.client,nonce=self.nonce,
                        iat=int(time.time()),exp=int(time.time())+300,sub="1234",
                        email="member@example.com",email_verified=True)
            claims.update(self.claims)
            token=jwt.encode(claims,self.key,algorithm="RS256",headers={"kid":"unit"})
            return httpx.Response(200,json=dict(access_token="only-server",refresh_token="unit-refresh",
                                  id_token=token,token_type="Bearer",scope="openid email "+self.config.scope))
        if url.endswith("/certs"):
            jwk=jwt.algorithms.RSAAlgorithm.to_jwk(self.key.public_key(),as_dict=True)
            jwk.update(use="sig",kid="unit")
            return httpx.Response(200,json={"keys":[jwk]})
        assert req.method=="GET" and "Authorization" in req.headers
        if self.deny:
            return httpx.Response(403)
        if url==DRIVE:
            if self.partial:
                return httpx.Response(404)
            if "pageToken" in req.url.params:
                files=[dict(id="b",name="B",mimeType="text/plain",modifiedTime="2026-01-01")] if self.rev>1 else []
                return httpx.Response(200,json=dict(files=files))
            return httpx.Response(200,json=dict(nextPageToken="next",
              files=[dict(id="a",name="A",mimeType="text/plain",modifiedTime="2026-01-01"),
                     dict(id="x",name="B",mimeType=FOLDER,modifiedTime="2026-01-01")]))
        if url.endswith("/export") or "alt" in req.url.params:
            return httpx.Response(200,content=self.content)
        kind=FOLDER if url.endswith("/folder") else (SHEET if self.sheet else XLSX)
        return httpx.Response(200,json=dict(mimeType=kind,version=str(self.rev),name="test.xlsx",
                                              capabilities={"canDownload":True}))


class AccessTests(unittest.TestCase):
    def setUp(self):
        self.mock=GoogleMock()
        self.client=TestClient(create_app(self.mock.config,httpx.MockTransport(self.mock)),
                               base_url=self.mock.config.origin,follow_redirects=False)
        self.client.__enter__()

    def tearDown(self):
        self.client.__exit__(None,None,None)

    def begin(self):
        response=self.client.get("/auth/login")
        self.assertIn("Secure",response.headers["set-cookie"])
        self.assertIn("HttpOnly",response.headers["set-cookie"])
        values=parse_qs(urlsplit(response.headers["location"]).query)
        self.mock.nonce=values["nonce"][0]
        self.assertEqual(values["code_challenge_method"],["S256"])
        return values["state"][0]

    def test_no_session_or_csrf(self):
        c=self.client
        self.assertEqual(c.get("/api/data",headers=HDR).status_code,401)
        self.assertEqual(c.get("/api/data").status_code,403)
        self.assertEqual(c.post("/auth/logout",headers={**HDR,"Origin":"https://attacker.example"}).status_code,403)
        self.assertEqual(c.get("/",headers={"Host":"other.example"}).status_code,400)
        self.assertEqual(c.get("/snapshot.js").status_code,404)
        self.assertEqual(c.get("/.env").status_code,404)
        self.assertIn("frame-ancestors 'none'",c.get("/").headers["content-security-policy"])

    def test_flow_and_replay(self):
        state=self.begin()
        callback="/auth/callback?code=x&state="+state
        c=self.client
        self.assertEqual(c.get(callback).headers["location"],"/")
        self.assertEqual(c.get(callback).headers["location"],"/?denied")
        r=c.get("/api/data",headers=HDR)
        self.assertEqual(r.status_code,200)
        self.assertNotIn("only-server",r.text)
        self.assertIn("no-store",r.headers["cache-control"])
        self.assertEqual(c.post("/auth/logout",headers=HDR).status_code,200)
        self.assertEqual(c.get("/api/data",headers=HDR).status_code,401)

    def test_invalid_claims(self):
        for claims in [dict(nonce="bad"),dict(email_verified=False),dict(aud="other"),
                       dict(iss="https://other.example"),dict(exp=1),dict(email="other@example.com")]:
            self.mock.claims=claims
            url="/auth/callback?code=x&state="+self.begin()
            with self.subTest():
                self.assertEqual(self.client.get(url).headers["location"],"/?denied")

    def test_state(self):
        self.begin()
        r=self.client.get("/auth/callback?code=x&state=incorrect")
        self.assertEqual(r.headers["location"],"/?denied")
        self.assertEqual(len(self.mock.calls),0)


class DriveTests(unittest.IsolatedAsyncioTestCase):
    async def test_polling_and_visibility(self):
        mock=GoogleMock()
        session=dict(access="old",refresh="mock",refresh_at=0)
        async with httpx.AsyncClient(transport=httpx.MockTransport(mock)) as http:
            first=await synchronize(http,mock.config,session)
            self.assertEqual(session["access"],"refreshed")
            self.assertEqual(first["documents"]["11"]["missing"],["B"])
            second=await synchronize(http,mock.config,session)
            self.assertEqual(first["digest"],second["digest"])
            self.assertEqual(mock.calls.count("/drive/v3/files/workbook"),3)
            mock.rev=2
            mock.sheet=True
            mock.content=fixture((0.5,0,1))
            third=await synchronize(http,mock.config,session)
            self.assertIn("1 baru",third["changes"])
            self.assertEqual(third["documents"]["11"]["missing"],[])
            self.assertEqual(third["tasks"][0]["value"],0.5)
            self.assertEqual(third["summary"]["progress"],0.625)
            self.assertIn("/drive/v3/files/workbook/export",mock.calls)
            mock.partial=True
            partial=await synchronize(http,mock.config,session)
            self.assertTrue(partial["documents"]["11"]["error"])
            mock.deny=True
            with self.assertRaises(Unavailable):
                await synchronize(http,mock.config,session)
            self.assertEqual(session["result"]["synced"],partial["synced"])
