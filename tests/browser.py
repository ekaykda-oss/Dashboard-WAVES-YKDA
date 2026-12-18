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
from test_core import fixture
from test_logframe import fixture as logframe_fixture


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
                            print(engine.name,width,"OK")
                    finally:
                        browser.close()
        finally:
            process.terminate()
            process.wait(10)


if __name__=="__main__":
    main()
