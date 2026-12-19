"""Annual registry authorization, validation and persistence across the four years."""
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, urlsplit

import httpx
from fastapi.testclient import TestClient
from app.main import create_app
from app.manual_progress import ProgressStore
from test_core import cfg, GoogleMock, HDR

class ScheduleTests(unittest.TestCase):
    def test_schedule_and_progress_are_shared_but_year_scoped(self):
        with TemporaryDirectory() as temp:
            root=Path(temp)
            plan=root/"plan.json"
            plan.write_text(json.dumps({"roots": {}, "years": {"1": [{"key":"baseline","name":"Baseline"}], "2":[{"key":"baseline","name":"Baseline"}]}}))
            db=root/"progress.sqlite"
            config=cfg(PROGRAM_PLAN_JSON=str(plan), MANUAL_PROGRESS_DB=str(db),
                       ALLOWED_EMAILS="member@example.com,reader@example.com",
                       MANUAL_PROGRESS_EDITORS="member@example.com",
                       PROGRAM_YEARS=json.dumps({"1":["2026-01-01","2026-12-31"],"2":["2027-01-01","2027-12-31"]}))
            mock=GoogleMock()
            mock.config=config
            custom="custom-"+"a"*32
            new_endpoint="/api/program-schedule/2/"+custom
            schedule={"name":"Kegiatan baru","code":"A9","program":"Program A","pic":"Fasilitator","start":"2027-02-01","end":"2027-02-03"}
            payload={"value":schedule,"expectedRevision":0}
            with TestClient(create_app(config,httpx.MockTransport(mock)),base_url=config.origin,follow_redirects=False) as client:
                def login(email):
                    response=client.get("/auth/login")
                    query=parse_qs(urlsplit(response.headers["location"]).query)
                    mock.nonce=query["nonce"][0];mock.claims={"email":email}
                    self.assertEqual(client.get("/auth/callback?code=x&state="+query["state"][0]).headers["location"],"/")
                self.assertEqual(client.put(new_endpoint,headers=HDR,json=payload).status_code,401)
                login("member@example.com")
                self.assertEqual(client.put(new_endpoint,json=payload).status_code,403)
                self.assertEqual(client.put("/api/program-schedule/5/"+custom,headers=HDR,json=payload).status_code,404)
                self.assertEqual(client.put("/api/program-schedule/2/unknown",headers=HDR,json=payload).status_code,404)
                for bad in ({"start":"2027-02-04"},{"end":""},{"start":"2027-02-30"},{"start":"2026-02-01"}):
                    self.assertEqual(client.put(new_endpoint,headers=HDR,json={"value":{**schedule,**bad},"expectedRevision":0}).status_code,422)
                progress={"value":{"mode":"percent","target":100,"actual":60,"unit":"%"},"expectedRevision":0}
                progress_endpoint="/api/manual-progress/2/"+custom
                self.assertEqual(client.put(progress_endpoint,headers=HDR,json=progress).status_code,404)
                self.assertEqual(client.put(new_endpoint,headers=HDR,json=payload).status_code,200)
                self.assertEqual(client.put(new_endpoint,headers=HDR,json=payload).status_code,409)
                self.assertEqual(client.put(progress_endpoint,headers=HDR,json=progress).status_code,200)
                self.assertEqual(client.put("/api/manual-progress/1/"+custom,headers=HDR,json=progress).status_code,404)
                official=client.put("/api/program-schedule/2/baseline",headers=HDR,json=payload)
                self.assertEqual(official.json()["value"]["name"],"Baseline")
                edit=client.put(new_endpoint,headers=HDR,json={"value":{**schedule,"end":"2027-02-04"},"expectedRevision":1})
                self.assertEqual(edit.status_code,200)
                login("reader@example.com")
                snapshot=client.get("/api/data",headers=HDR).json()
                registry=snapshot["manualProgress"]
                self.assertEqual(registry["schedules"]["2:"+custom]["value"]["end"],"2027-02-04")
                self.assertEqual(registry["records"]["2:"+custom]["value"]["actual"],60)
                self.assertFalse(registry["canEdit"])
                self.assertEqual(client.put(new_endpoint,headers=HDR,json=payload).status_code,403)
                self.assertEqual(snapshot["summary"]["progress"],0.5)
            restored=ProgressStore(db)
            self.assertEqual(restored.schedules(set())["2:"+custom]["revision"],2)
            self.assertEqual(restored.records({"2:"+custom})["2:"+custom]["value"]["actual"],60)
