"""Upload integration tests using synthetic workbook and a mocked Google Drive."""
import hashlib
import json
import unittest
from urllib.parse import quote, parse_qs, urlsplit
from fastapi.testclient import TestClient
import httpx

from app.main import create_app
from app.sync import DRIVE
from app.upload import UPLOAD_URL, filename, verify_content, UploadInvalid
from test_core import GoogleMock, cfg, HDR


TEST_CODE="test_only_synthetic_code_1234567890"
TEST_HASH=hashlib.sha256(TEST_CODE.encode()).hexdigest()

class UploadMock(GoogleMock):
    def __init__(self):
        super().__init__()
        self.config=cfg(DOCUMENT_UPLOAD_ENABLED="true",UPLOAD_MAX_MB="1",TEAM_UPLOAD_CODE_SHA256=TEST_HASH)
        self.writable=True
        self.created=[]
        self.metadata=None
        self.bad_location=False
        self.bad_result=False

    def __call__(self, req):
        url=str(req.url).split("?")[0]
        if url == UPLOAD_URL:
            assert req.headers.get("authorization")=="Bearer only-server"
            if req.method=="POST":
                self.metadata=json.loads(req.content)
                assert self.metadata["parents"]==["folder"]
                assert req.url.params["supportsAllDrives"]=="true"
                assert req.url.params["ignoreDefaultVisibility"]=="true"
                return httpx.Response(200,headers={"location":"https://attacker.example/upload" if self.bad_location
                    else UPLOAD_URL+"?upload_id=example"})
            assert req.method=="PUT" and req.headers["content-range"]==f"bytes 0-{len(req.content)-1}/{len(req.content)}"
            record={"id":"created01","name":self.metadata["name"],"mimeType":self.metadata["mimeType"],
                    "parents":["folder"],"size":str(len(req.content)),
                    "md5Checksum":hashlib.md5(req.content,usedforsecurity=False).hexdigest(),
                    "modifiedTime":"2026-12-18T12:00:00Z"}
            self.created.append(record)
            return httpx.Response(200,json={**record,"parents":["different"]} if self.bad_result else record)
        if url==DRIVE and req.method=="GET" and self.created and not req.url.params.get("pageToken"):
            return httpx.Response(200,json={"files":self.created})
        if url.endswith("/folder"):
            response=super().__call__(req)
            if response.is_success:
                payload=response.json()
                payload["capabilities"]["canAddChildren"]=self.writable
                return httpx.Response(200,json=payload)
            return response
        return super().__call__(req)


class UploadTests(unittest.TestCase):
    def setUp(self):
        self.mock=UploadMock()
        self.client=TestClient(create_app(self.mock.config,httpx.MockTransport(self.mock)),
                               base_url=self.mock.config.origin,follow_redirects=False)
        self.client.__enter__()

    def tearDown(self):
        self.client.__exit__(None,None,None)

    def authenticate(self):
        start=self.client.get("/auth/login")
        params=parse_qs(urlsplit(start.headers["location"]).query)
        self.mock.nonce=params["nonce"][0]
        res=self.client.get("/auth/callback?code=test&state="+params["state"][0])
        self.assertEqual(res.headers["location"],"/")
        data=self.client.get("/api/data",headers=HDR).json()
        self.digest=data["digest"]
        return data

    def post(self,name="evidence.pdf",body=b"%PDF-1.7\nillustrative",activity=11,**headers):
        return self.client.post(f"/api/activities/{activity}/documents",content=body,
            headers={**HDR,"Content-Type":"application/octet-stream","X-Waves-Filename":quote(name,safe=""),
                     "X-Waves-Source":getattr(self,"digest","none"),"X-Waves-Upload-Code":TEST_CODE,**headers})

    def test_authenticated_upload_and_refresh(self):
        old=self.authenticate()
        self.assertTrue(old["documents"]["11"]["canUpload"])
        response=self.post()
        self.assertEqual(response.status_code,201,response.text)
        self.assertEqual(response.json()["file"]["name"],"evidence.pdf")
        self.assertNotIn("only-server",response.text)
        new=self.client.get("/api/data",headers=HDR).json()
        self.assertEqual(new["documents"]["11"]["files"][0]["name"],"evidence.pdf")
        self.assertEqual(old["summary"],new["summary"])
        self.assertEqual(self.post().status_code,409)
        self.assertEqual(len(self.mock.created),1)

    def test_no_session_and_csrf(self):
        self.assertEqual(self.post().status_code,401)
        self.authenticate()
        self.assertEqual(self.post(**{"X-Waves-Upload-Code":"wrong"}).status_code,403)
        self.assertEqual(self.post(Origin="https://attacker.example").status_code,403)
        self.assertEqual(self.post(activity=99).status_code,404)
        self.assertFalse(self.mock.created)

    def test_permissions_stale_and_validation(self):
        self.authenticate()
        self.mock.writable=False
        self.assertEqual(self.post().status_code,403)
        self.mock.writable=True
        self.assertEqual(self.post(**{"X-Waves-Source":"stale"}).status_code,409)
        self.assertEqual(self.post(name="../test.pdf").status_code,415)
        self.assertEqual(self.post(name="run.exe").status_code,415)
        self.assertEqual(self.post(body=b"not a PDF").status_code,415)
        self.assertEqual(self.post(body=b"%PDF-"+b"x"*1048576).status_code,413)
        self.assertFalse(self.mock.created)

    def test_untrusted_upload_session(self):
        self.authenticate()
        self.mock.bad_location=True
        self.assertEqual(self.post().status_code,503)
        self.assertFalse(self.mock.created)

    def test_uncertain_result_never_retries(self):
        self.authenticate()
        self.mock.bad_result=True
        self.assertEqual(self.post().status_code,503)
        self.assertEqual(len(self.mock.created),1)
        self.assertIn("evidence.pdf",[item["name"] for item in self.mock.created])

    def test_readonly_rejects_enabled_upload(self):
        with self.assertRaises(ValueError):
            cfg(DRIVE_SCOPE="drive.readonly",DOCUMENT_UPLOAD_ENABLED="true")
        self.assertEqual(len(cfg(DRIVE_SCOPE="drive.file+drive.readonly",DOCUMENT_UPLOAD_ENABLED="true",TEAM_UPLOAD_CODE_SHA256=TEST_HASH).scopes),2)

    def test_canonical_names_and_types(self):
        self.assertEqual(filename("Laporan%20A.pdf"),"Laporan A.pdf")
        for name in ["a%2fb.pdf","a%5cb.pdf","a%00b.pdf","x.html","x.docm","%ZZ.pdf"]:
            with self.subTest(name=name),self.assertRaises(UploadInvalid):
                filename(name)
        self.assertEqual(verify_content("a.txt",b"example"),"text/plain")
        with self.assertRaises(UploadInvalid):
            verify_content("a.docx",b"PKfake")
