"""Configuration is external to Git. Invalid production settings fail closed."""
import json
import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import dotenv_values

from .workbook import check, day

FILE_ID = re.compile(r"^[A-Za-z0-9_-]{6,200}$")


@dataclass(frozen=True)
class Config:
    mode: str
    origin: str
    interval: int
    years: dict
    folders: dict
    emails: frozenset = field(repr=False)
    client: str = field(repr=False)
    secret: str = field(repr=False)
    book: str = field(repr=False)
    scope: str
    path: Path
    upload_enabled: bool
    upload_max_bytes: int
    logframe_path: Path | None = None
    program_plan_path: str = ""
    manual_progress_db: Path | None = None
    manual_progress_editors: frozenset = field(default_factory=frozenset, repr=False)
    upload_code_hash: str = field(default="", repr=False)
    team_owner: str = field(default="", repr=False)
    main_root: str = field(default="", repr=False)

    @property
    def scopes(self):
        return self.scope.split()

    @property
    def secure(self):
        return self.origin.startswith("https://")

    @property
    def callback(self):
        return self.origin + "/auth/callback"

    @classmethod
    def from_env(cls, env=None):
        e = env if env is not None else {**dotenv_values(".env"), **os.environ}
        mode = e.get("WAVES_MODE", "drive")
        check(mode in ("drive", "local"), "WAVES_MODE tidak valid.")
        local = mode == "local"
        origin = e.get("APP_ORIGIN", "http://127.0.0.1:8000" if local else "").rstrip("/")
        url = urlsplit(origin)
        loopback = url.hostname in ("127.0.0.1", "localhost")
        check(url.hostname and not url.username and not url.password and not url.path and
              not url.query and not url.fragment and
              (url.scheme == "https" or url.scheme == "http" and loopback)
              and (not local or loopback), "Periksa APP_ORIGIN dan mode akses.")
        interval = int(e.get("SYNC_SECONDS", "300"))
        check(60 <= interval <= 3600, "Interval harus 60–3600 detik.")
        years = json.loads(e.get("PROGRAM_YEARS", "{}"))
        last = ""
        for key, pair in sorted(years.items()):
            check(key in ("1", "2", "3", "4") and isinstance(pair, list) and len(pair)==2 and
                  all(isinstance(x, str) and day(x) == x for x in pair) and last < pair[0] <= pair[1],
                  "Tahun harus berurutan dan tidak tumpang tindih.")
            last = pair[1]
        folders = json.loads(e.get("DRIVE_FOLDERS", "{}"))
        check(isinstance(folders, dict) and len(folders) <= 100, "Konfigurasi folder tidak valid.")
        for key, spec in folders.items():
            req = spec.get("required", [])
            check(key.isdecimal() and FILE_ID.fullmatch(spec.get("id","")) and
                  isinstance(spec.get("title"), str) and spec["title"].strip() and
                  isinstance(req, list) and all(isinstance(x,str) and x.strip() for x in req)
                  and len(req)==len(set(req)), "Periksa ID, judul dan daftar nama berkas.")
        emails = frozenset(x.strip().lower() for x in e.get("ALLOWED_EMAILS","").split(",") if x.strip())
        client, secret, book = [e.get(k,"").strip() for k in
                                ("GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","DRIVE_WORKBOOK_ID")]
        scope = e.get("DRIVE_SCOPE","drive.file")
        check(scope in ("drive.file","drive.readonly","drive.file+drive.readonly"), "Scope tidak didukung.")
        upload_raw = e.get("DOCUMENT_UPLOAD_ENABLED", "false").lower()
        check(upload_raw in ("true", "false"), "DOCUMENT_UPLOAD_ENABLED harus true atau false.")
        upload = upload_raw == "true"
        check(not upload or not local and "drive.file" in scope.split("+"),
              "Upload memerlukan mode Drive dan scope drive.file.")
        upload_mb = int(e.get("UPLOAD_MAX_MB", "20"))
        check(1 <= upload_mb <= 50, "UPLOAD_MAX_MB harus 1–50.")
        scopes = " ".join("https://www.googleapis.com/auth/" + x for x in scope.split("+"))
        path = Path(e.get("WAVES_XLSX","private/tracker.xlsx")).resolve()
        if not local:
            check(emails and all("@" in v and "*" not in v for v in emails) and
                  client.endswith(".apps.googleusercontent.com") and secret and FILE_ID.fullmatch(book),
                  "Konfigurasi Google atau daftar akses belum lengkap.")
        else:
            check(path.is_file() and path.suffix.lower()==".xlsx", "Atur WAVES_XLSX ke berkas lokal.")
        logframe = Path(e["WAVES_LOGFRAME_XLSX"]).resolve() if e.get("WAVES_LOGFRAME_XLSX") else None
        check(not logframe or logframe.is_file() and logframe.suffix.lower()==".xlsx", "Periksa WAVES_LOGFRAME_XLSX.")
        progress_db = Path(e["MANUAL_PROGRESS_DB"]).resolve() if e.get("MANUAL_PROGRESS_DB") else None
        editors = frozenset(x.strip().lower() for x in e.get("MANUAL_PROGRESS_EDITORS","").split(",") if x.strip())
        web = Path(__file__).resolve().parents[1] / "web"
        check(not progress_db or (not local and e.get("PROGRAM_PLAN_JSON") and progress_db.parent.is_dir()
              and not progress_db.is_relative_to(web) and progress_db.suffix in (".sqlite", ".sqlite3")), "Periksa lokasi database progres privat dan rencana program.")
        check(not editors or (progress_db and editors <= emails), "Editor progres harus termasuk daftar akun yang diizinkan.")
        upload_hash=e.get("TEAM_UPLOAD_CODE_SHA256","").strip().lower()
        owner=e.get("TEAM_UPLOAD_OWNER_EMAIL","").strip().lower()
        main_root=e.get("PROGRAM_MAIN_ROOT_ID","").strip()
        check(not upload or (origin.startswith("https://") and re.fullmatch(r"[a-f0-9]{64}",upload_hash)), "Upload membutuhkan HTTPS dan hash kode akses.")
        check(not main_root or (not local and FILE_ID.fullmatch(main_root) and e.get("PROGRAM_PLAN_JSON")), "Root utama membutuhkan konfigurasi program Drive.")
        check(not owner or (upload and owner in emails and main_root), "Pemilik unggah tim harus akun Google terdaftar dan root utama ditetapkan.")
        return cls(mode,origin,interval,years,folders,emails,client,secret,book,
                   scopes,path,upload,upload_mb*1024**2,logframe,e.get("PROGRAM_PLAN_JSON",""),progress_db,editors,upload_hash,owner,main_root)
