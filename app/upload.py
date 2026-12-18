"""Bounded, create-only evidence uploads. Never write to the workbook."""
import hashlib
import io
import re
import unicodedata
from pathlib import PurePosixPath
from urllib.parse import unquote, urlsplit
from zipfile import BadZipFile, ZipFile

from .config import FILE_ID
from .google import Denied
from .sync import Unavailable

UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files"
EXTENSIONS = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".csv": "text/csv",
    ".txt": "text/plain",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}
OFFICE = {".docx": "word/document.xml", ".xlsx": "xl/workbook.xml",
          ".pptx": "ppt/presentation.xml"}


class UploadInvalid(ValueError):
    pass


class UploadUnknown(Exception):
    """Drive may have received data. Never blindly retry a create."""


def verify(condition, message):
    if not condition:
        raise UploadInvalid(message)


def filename(encoded):
    try:
        verify(isinstance(encoded, str) and 0 < len(encoded) <= 900, "Nama berkas tidak valid.")
        verify(not re.search(r"%(?![0-9a-fA-F]{2})", encoded), "Nama berkas tidak valid.")
        name = unquote(encoded, encoding="utf-8", errors="strict")
    except UnicodeError:
        raise UploadInvalid("Nama berkas tidak valid.") from None
    verify(name == unicodedata.normalize("NFC", name)
           and len(name.encode("utf-8")) <= 240 and name == name.strip()
           and name not in ("", ".", "..") and not name.startswith(".")
           and not any(c in "/\\:" or unicodedata.category(c).startswith("C") for c in name),
           "Gunakan nama berkas biasa, tanpa direktori atau karakter kontrol.")
    verify(PurePosixPath(name).suffix.lower() in EXTENSIONS, "Jenis berkas tidak didukung.")
    return name


def verify_content(name, content):
    ext = PurePosixPath(name).suffix.lower()
    valid = False
    if ext == ".pdf":
        valid = content.startswith(b"%PDF-")
    elif ext in (".jpg", ".jpeg"):
        valid = content.startswith(b"\xff\xd8\xff")
    elif ext == ".png":
        valid = content.startswith(b"\x89PNG\r\n\x1a\n")
    elif ext == ".webp":
        valid = len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"
    elif ext in OFFICE:
        try:
            with ZipFile(io.BytesIO(content)) as z:
                entries = z.infolist()
                names = {p.filename for p in entries}
                valid = (len(entries) <= 5000 and sum(x.file_size for x in entries) <= 150*1024**2
                         and "[Content_Types].xml" in names and OFFICE[ext] in names
                         and not any("vbaproject" in x.filename.lower() or x.flag_bits & 1
                                     or x.filename.startswith("/") or ".." in x.filename.split("/")
                                     for x in entries))
        except (BadZipFile, OSError, ValueError):
            valid = False
    elif ext in (".txt", ".csv"):
        try:
            txt = content.decode("utf-8-sig")
            valid = bool(txt.strip()) and not any(ord(c)<32 and c not in "\t\r\n" for c in txt)
        except UnicodeError:
            pass
    verify(valid, "Isi berkas tidak sesuai dengan ekstensi. Gunakan format standar tanpa makro.")
    return EXTENSIONS[ext]


def upload_response(response):
    if response.status_code == 401:
        raise Denied()
    if response.status_code in (403, 404):
        raise Unavailable()
    # 5xx and interruptions are ambiguous after the media submission.
    if not response.is_success:
        raise UploadUnknown()


async def create_document(http, auth, folder, name, mime, content):
    """Initialize a resumable session, upload once, verify Google's returned metadata."""
    response = await http.post(
        UPLOAD_URL, headers={**auth, "X-Upload-Content-Type": mime,
                             "X-Upload-Content-Length": str(len(content))},
        params={"uploadType": "resumable", "supportsAllDrives": "true",
                "ignoreDefaultVisibility": "true",
                "fields": "id,name,mimeType,size,md5Checksum,parents,modifiedTime"},
        json={"name": name, "parents": [folder], "mimeType": mime})
    upload_response(response)
    location = response.headers.get("location", "")
    url = urlsplit(location)
    if (url.scheme != "https" or url.netloc != "www.googleapis.com"
            or url.path != "/upload/drive/v3/files" or url.fragment
            or not url.query):
        raise UploadUnknown()
    response = await http.put(
        location, headers={**auth, "Content-Type": mime, "Content-Length": str(len(content)),
                           "Content-Range": f"bytes 0-{len(content)-1}/{len(content)}"},
        content=content, timeout=90)
    # A lost or incomplete response is not evidence that no file was created.
    upload_response(response)
    try:
        result = response.json()
        valid = (FILE_ID.fullmatch(result["id"]) and result["name"] == name
                 and result.get("parents") == [folder] and int(result["size"]) == len(content)
                 and result.get("mimeType") == mime)
        if result.get("md5Checksum"):
            valid = valid and result["md5Checksum"].lower() == hashlib.md5(content, usedforsecurity=False).hexdigest()
        if not valid:
            raise UploadUnknown()
    except (KeyError, ValueError, TypeError):
        raise UploadUnknown() from None
    return {"id": result["id"], "name": result["name"], "mimeType": mime,
            "modifiedTime": result.get("modifiedTime"), "size": len(content),
            "url": "https://drive.google.com/open?id=" + result["id"]}
