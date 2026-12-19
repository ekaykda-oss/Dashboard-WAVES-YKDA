import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs,urlsplit

import httpx
from fastapi.testclient import TestClient
from app.main import create_app
from app.manual_progress import ProgressStore, ProgressInvalid, ProgressConflict, normalize
from test_core import cfg, GoogleMock, HDR


class ManualProgressTest(unittest.TestCase):
    def test_validation(self):
        for value in [{"mode":"quantity","target":0,"actual":0,"unit":"orang"},
                      {"mode":"percent","target":100,"actual":101,"unit":"%"},
                      {"mode":"percent","target":100,"actual":95,"unit":"%"},
                      {"mode":"quantity","target":5,"actual":float("nan"),"unit":"orang"},
                      {"mode":"quantity","target":True,"actual":3,"unit":"orang"}]:
            with self.assertRaises(ProgressInvalid):
                normalize(value)

    def test_persistence_and_conflict(self):
        with TemporaryDirectory() as temp:
            db=Path(temp)/"p.sqlite"
            p=ProgressStore(db)
            value=dict(mode="percent",target=100,actual=0,unit="%")
            p.write("1:baseline",value,0)
            p.write("1:stakeholder",{**value,"actual":100},0)
            p.write("2:baseline",{**value,"actual":90},0)
            p=ProgressStore(db)
            self.assertEqual(p.records({"1:baseline"})["1:baseline"]["value"]["actual"],0)
            with self.assertRaises(ProgressConflict):
                p.write("1:baseline",value,0)
            self.assertIsNone(p.write("1:baseline",None,1)["value"])
            self.assertEqual(p.records({"2:baseline"})["2:baseline"]["value"]["actual"],90)

    def test_api_authorization_validation_and_storage(self):
        with TemporaryDirectory() as temp:
            root=Path(temp)
            plan=root/"plan.json"
            plan.write_text(json.dumps(dict(roots={},years={"1":[dict(key="baseline",name="Test")],
                "2":[dict(key="baseline",name="Test")]})))
            mock=GoogleMock()
            config=cfg(PROGRAM_PLAN_JSON=str(plan), MANUAL_PROGRESS_DB=str(root/"progress.sqlite"),
                       ALLOWED_EMAILS="member@example.com,reader@example.com",
                       MANUAL_PROGRESS_EDITORS="member@example.com")
            mock.config=config
            endpoint="/api/manual-progress/1/baseline"
            payload={"value":dict(mode="quantity",target=50,actual=45,unit="orang"),"expectedRevision":0}
            with TestClient(create_app(config,httpx.MockTransport(mock)),base_url=config.origin,follow_redirects=False) as client:
                def login(email):
                    response=client.get("/auth/login")
                    query=parse_qs(urlsplit(response.headers["location"]).query)
                    mock.nonce=query["nonce"][0];mock.claims={"email":email}
                    self.assertEqual(client.get("/auth/callback?code=x&state="+query["state"][0]).headers["location"],"/")
                self.assertEqual(client.put(endpoint,headers=HDR,json=payload).status_code,401)
                login("member@example.com")
                self.assertEqual(client.put(endpoint,json=payload).status_code,403)
                self.assertEqual(client.put("/api/manual-progress/3/baseline",headers=HDR,json=payload).status_code,404)
                self.assertEqual(client.put(endpoint,headers=HDR,json={"value":{},"expectedRevision":0}).status_code,422)
                self.assertEqual(client.put(endpoint,headers=HDR,json=payload).status_code,200)
                self.assertEqual(client.put(endpoint,headers=HDR,json=payload).status_code,409)
                snapshot=client.get("/api/data",headers=HDR).json()
                self.assertEqual(snapshot["manualProgress"]["records"]["1:baseline"]["value"]["actual"],45)
                self.assertTrue(snapshot["manualProgress"]["canEdit"])
                self.assertEqual(snapshot["summary"]["progress"],0.5)
                login("reader@example.com")
                self.assertFalse(client.get("/api/data",headers=HDR).json()["manualProgress"]["canEdit"])
                self.assertEqual(client.put(endpoint,headers=HDR,json=payload).status_code,403)
                self.assertEqual(client.get("/progress.sqlite").status_code,404)
