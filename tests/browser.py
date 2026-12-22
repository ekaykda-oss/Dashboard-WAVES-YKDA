"""Browser regression suite for CI. Only uses a temporary, synthetic test workbook."""
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from test_core import fixture, cfg, GoogleMock, HDR
from test_logframe import fixture as logframe_fixture
from fastapi.testclient import TestClient
from app.main import create_app
from urllib.parse import parse_qs, urlsplit
import json


def check(browser,origin,width):
    page=browser.new_page(viewport={"width":width,"height":900})
    errors=[]
    page.on("pageerror",lambda exc:errors.append(str(exc)))
    page.goto(origin)
    expect(page.locator("h1")).to_have_text("Ringkasan program")
    expect(page.locator(".hero strong")).to_have_text("50%")
    expect(page.locator(".year-card")).to_have_count(4)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("button",name="Filter",exact=True).click()
    page.locator('[name=status]').select_option(value="0")
    page.get_by_role("button",name="Terapkan filter").click()
    expect(page.locator(".donut strong")).to_have_text("1")
    page.get_by_role("button",name="Hapus filter").click()
    with page.expect_download() as dl:
        page.get_by_role("button",name="Ekspor CSV").click()
    assert dl.value.suggested_filename.endswith(".csv")
    page.locator(".bar").first.click()
    expect(page.locator("tbody tr")).to_have_count(3)
    page.locator(".tasks .code").first.click()
    expect(page.locator("dialog")).to_be_visible()
    page.get_by_role("button",name="Tutup",exact=True).click()
    for name in ("Kalender","Gantt chart","Capaian","Dokumen","Sumber & validasi"):
        if width<=940:
            page.get_by_role("button",name="Buka atau tutup navigasi").click()
        page.locator("aside").get_by_role("button",name=name,exact=True).click()
        expect(page.locator("h1")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    if width<=940:
        page.get_by_role("button",name="Buka atau tutup navigasi").click()
    page.locator("aside").get_by_role("button",name="Aktivitas",exact=True).click()
    expect(page.locator(".logframe-panel")).to_be_visible()
    expect(page.locator(".logframe-table")).to_have_count(3)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors,errors
    page.close()


def check_annual(browser,width):
    # Real API + mocked Google identity/workbook. No production data or network.
    with tempfile.TemporaryDirectory() as temp:
        plan=Path(temp)/"plan.json"
        plan.write_text(json.dumps({"roots":{},"years":{"2":[{"name":"Existing activity","key":"baseline"}]}}))
        config=cfg(PROGRAM_PLAN_JSON=str(plan), MANUAL_PROGRESS_DB=str(Path(temp)/"p.sqlite"),
                   MANUAL_PROGRESS_EDITORS="member@example.com")
        google=GoogleMock();google.config=config
        with TestClient(create_app(config,httpx.MockTransport(google)),base_url=config.origin,follow_redirects=False) as client:
            query=parse_qs(urlsplit(client.get("/auth/login").headers["location"]).query)
            google.nonce=query["nonce"][0];google.claims={"email":"member@example.com"}
            client.get("/auth/callback?code=x&state="+query["state"][0])
            page=browser.new_page(viewport={"width":width,"height":900})
            errors=[]
            page.on("pageerror",lambda err:errors.append(str(err)))
            def relay(route):
                req=route.request
                response=client.request(req.method,req.url,headers={k:v for k,v in req.headers.items() if k in ("content-type","x-waves","origin","sec-fetch-site")},content=req.post_data_buffer or b"")
                route.fulfill(status=response.status_code,headers={k:v for k,v in response.headers.items() if k not in ("content-length","content-encoding","transfer-encoding")},body=response.content)
            page.route(config.origin+"/**",relay)
            page.goto(config.origin)
            def nav(name):
                if width<=940:page.get_by_role("button",name="Buka atau tutup navigasi").click()
                page.locator("aside").get_by_role("button",name=name,exact=True).click()
            nav("Tahun 2")
            expect(page.locator("h1")).to_have_text("Program tahunan")
            page.get_by_role("button",name="Tambah program / aktivitas",exact=True).click()
            page.locator('#scheduleForm [name=program]').fill("Restoration")
            page.locator('#scheduleForm [name=name]').fill("New field activity")
            page.locator('#scheduleForm [name=pic]').fill("Team A")
            page.locator('#scheduleForm [name=start]').fill("2027-02-01")
            page.locator('#scheduleForm [name=end]').fill("2027-02-03")
            page.get_by_role("button",name="Simpan aktivitas & jadwal").click()
            expect(page.locator("dialog")).not_to_be_visible()
            row=page.locator(".schedule-table tr").filter(has_text="New field activity").first
            expect(row).to_be_visible()
            # Row-level tools: new activities have no registered upload destination.
            expect(row.locator(".schedule-action--upload")).to_be_disabled()
            row.get_by_role("button",name="Edit program",exact=True).click()
            expect(page.locator('#scheduleForm [name=name]')).to_have_value("New field activity")
            expect(page.locator('#scheduleForm [name=program]')).to_have_value("Restoration")
            page.get_by_role("button",name="Batal",exact=True).click()
            row.get_by_role("button",name="Tambah aktivitas",exact=True).click()
            expect(page.locator('#scheduleForm [name=scheduleYear]')).to_have_value("2")
            expect(page.locator('#scheduleForm [name=program]')).to_have_value("Restoration")
            expect(page.locator('#scheduleForm [name=name]')).to_have_value("")
            expect(page.locator('#scheduleForm [name=pic]')).to_have_value("")
            page.get_by_role("button",name="Batal",exact=True).click()
            row.get_by_role("button",name="Isi progres").click()
            page.locator("[name=manualPercent]").select_option("60")
            page.get_by_role("button",name="Simpan progres").click()
            expect(row.locator(".schedule-progress b")).to_have_text("60%")
            nav("Ringkasan")
            expect(page.locator(".program-calendar-panel .schedule-table")).to_contain_text("New field activity")
            nav("Gantt chart")
            expect(page.locator(".schedule-grow")).to_contain_text("60%")
            expect(page.locator(".schedule-bar i")).to_have_attribute("style","width:60%")
            page.locator("[name=programFilter]").select_option("1")
            expect(page.locator(".schedule-grow")).to_have_count(0)
            nav("Kalender")
            expect(page.locator(".program-calendar-panel .schedule-table")).to_contain_text("New field activity")
            page.get_by_role("button",name="2 Feb 2027 · 1 aktivitas").click()
            expect(page.locator(".program-calendar-panel .schedule-table")).to_contain_text("60%")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            page.reload()
            nav("Tahun 2")
            expect(page.locator(".schedule-table tr").filter(has_text="New field activity").first).to_contain_text("60%")
            assert not errors,errors
            page.close()


def main():
    with tempfile.TemporaryDirectory() as temp:
        source=Path(temp)/"test.xlsx"
        source.write_bytes(fixture())
        logframe=Path(temp)/"logframe.xlsx";logframe.write_bytes(logframe_fixture())
        with socket.socket() as sock:
            sock.bind(("127.0.0.1",0))
            port=sock.getsockname()[1]
        origin=f"http://127.0.0.1:{port}"
        process=subprocess.Popen([sys.executable,"scripts/local.py",str(source),"--port",str(port),"--logframe",str(logframe)],cwd=ROOT)
        try:
            for _ in range(60):
                try:
                    if httpx.get(origin+"/healthz",timeout=1,trust_env=False).status_code==200:
                        break
                except httpx.TransportError:
                    time.sleep(0.25)
            else:
                raise RuntimeError("Local ASGI service did not start")
            with sync_playwright() as p:
                for engine in (p.chromium,p.firefox,p.webkit):
                    browser=engine.launch()
                    try:
                        for width in (390,820,1440):
                            check(browser,origin,width)
                            check_annual(browser,width)
                            print(engine.name,width,"OK")
                    finally:
                        browser.close()
        finally:
            process.terminate()
            process.wait(10)


if __name__=="__main__":
    main()
