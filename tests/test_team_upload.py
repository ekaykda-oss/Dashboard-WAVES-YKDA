"""Synthetic owner session and guest upload; no real Drive calls or production credentials."""
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs,urlsplit
import httpx
from fastapi.testclient import TestClient
from app.main import create_app
from app.sync import DRIVE,FOLDER
from app.team_upload import CodeGate
from test_core import cfg,HDR
from test_upload import UploadMock,TEST_CODE,TEST_HASH

class MainDriveMock(UploadMock):
    def __init__(self,plan):
        super().__init__()
        self.config=cfg(DOCUMENT_UPLOAD_ENABLED="true",UPLOAD_MAX_MB="1",TEAM_UPLOAD_CODE_SHA256=TEST_HASH,
                        TEAM_UPLOAD_OWNER_EMAIL="member@example.com",PROGRAM_MAIN_ROOT_ID="mainroot",
                        PROGRAM_PLAN_JSON=str(plan),DRIVE_FOLDERS="{}")
        self.outside=False
    def __call__(self,req):
        url=str(req.url).split("?")[0]
        if url==DRIVE and req.method=="GET":
            q=req.url.params.get("q","")
            if "'mainroot'" in q:
                return httpx.Response(200,json={"files":[{"id":"yearone","name":"Tahun 1","mimeType":FOLDER}]})
            if "'yearone'" in q:
                return httpx.Response(200,json={"files":[{"id":"folder","name":"Example folder","mimeType":FOLDER}]})
            if "'folder'" in q:
                return httpx.Response(200,json={"files":self.created})
        if url in [DRIVE+"/mainroot",DRIVE+"/yearone",DRIVE+"/folder"]:
            assert req.headers.get("authorization")=="Bearer only-server"
            parents=[] if url.endswith("/mainroot") else ["mainroot"] if url.endswith("/yearone") else ["outside"] if self.outside else ["yearone"]
            return httpx.Response(200,json={"mimeType":FOLDER,"name":"example","parents":parents,"capabilities":{"canAddChildren":True,"canDownload":True}})
        return super().__call__(req)

class TeamTests(unittest.TestCase):
    def test_owner_guest_end_to_end(self):
        with TemporaryDirectory() as d:
            plan=Path(d)/"plan.json";plan.write_text(json.dumps({"roots":{},"years":{"1":[{"key":"baseline","name":"Example folder","code":"A1.1.1"}],"2":[]}}))
            mock=MainDriveMock(plan);app=create_app(mock.config,httpx.MockTransport(mock))
            with TestClient(app,base_url=mock.config.origin,follow_redirects=False) as owner, TestClient(app,base_url=mock.config.origin,follow_redirects=False) as guest:
                # Nesting TestClients for one app replaces lifespan HTTP client but keeps shared sessions.
                head={**HDR,"X-Waves-Upload-Code":TEST_CODE}
                upload={**head,"Content-Type":"application/octet-stream","X-Waves-Filename":"evidence.pdf"}
                url="/api/team/upload/program/1/baseline"
                self.assertEqual(guest.post("/api/team/destinations",headers=HDR).status_code,403)
                self.assertEqual(guest.post("/api/team/destinations",headers=head).status_code,503)
                self.assertEqual(guest.get("/api/data",headers=HDR).status_code,401)
                start=owner.get("/auth/login");params=parse_qs(urlsplit(start.headers["location"]).query);mock.nonce=params["nonce"][0]
                self.assertEqual(owner.get("/auth/callback?code=test&state="+params["state"][0]).headers["location"],"/")
                self.assertEqual(guest.post("/api/team/connect",headers=HDR).status_code,403)
                self.assertTrue(owner.post("/api/team/connect",headers=HDR).json()["connected"])
                dest=guest.post("/api/team/destinations",headers=head)
                self.assertEqual(dest.status_code,200,dest.text)
                self.assertEqual(dest.json()["destinations"],[{"kind":"program","year":"1","key":"baseline","title":"Example folder"}])
                self.assertNotIn("yearone",dest.text)
                self.assertEqual(guest.post(url,headers={**upload,"X-Waves-Upload-Code":"wrong"},content=b"%PDF-1.7").status_code,403)
                self.assertEqual(guest.post("/api/team/upload/program/1/other",headers=upload,content=b"%PDF-1.7").status_code,404)
                mock.outside=True
                self.assertEqual(guest.post(url,headers=upload,content=b"%PDF-1.7").status_code,403)
                mock.outside=False
                response=guest.post(url,headers=upload,content=b"%PDF-1.7")
                self.assertEqual(response.status_code,201,response.text)
                self.assertEqual(response.json()["file"]["name"],"evidence.pdf")
                self.assertNotIn("created01",response.text)
                self.assertEqual(guest.post(url,headers=upload,content=b"%PDF-1.7").status_code,409)
                snapshot=owner.get("/api/data",headers=HDR).json()
                self.assertEqual(snapshot["programDocuments"]["1"]["entries"][0]["documentCount"],1)
                self.assertEqual(snapshot["summary"]["progress"],.5)
                owner.post("/api/team/disconnect",headers=HDR)
                self.assertEqual(guest.post(url,headers=upload,content=b"%PDF-1.7").status_code,503)
                self.assertEqual(len(mock.created),1)
    def test_code_limiter(self):
        gate=CodeGate(TEST_HASH)
        for _ in range(8):
            with self.assertRaises(Exception) as e:gate.check("bad","example")
            self.assertEqual(e.exception.status_code,403)
        with self.assertRaises(Exception) as e:gate.check(TEST_CODE,"example")
        self.assertEqual(e.exception.status_code,429)
