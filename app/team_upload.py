"""Upload-only guest access. Codes are never persisted in clients or logs."""
import hashlib
import hmac
import re
import time
from collections import deque
from fastapi import HTTPException
from .sync import info, FOLDER, Unavailable
from .config import FILE_ID

CODE = re.compile(r"^[A-Za-z0-9_-]{24,128}$")
HASH = re.compile(r"^[a-f0-9]{64}$")

class CodeGate:
    """Single ASGI worker. Bound failed attempts and request bursts; no forwarded IP trust."""
    def __init__(self, digest, clock=time.monotonic):
        self.digest=digest
        self.clock=clock
        self.failed=deque()
        self.per_ip={}
        self.recent=deque()

    def check(self, code, ip):
        now=self.clock()
        while self.failed and now-self.failed[0]>=600:self.failed.popleft()
        while self.recent and now-self.recent[0]>=60:self.recent.popleft()
        self.per_ip={x:(t,n) for x,(t,n) in self.per_ip.items() if now-t<600}
        if len(self.failed)>=40 or self.per_ip.get(ip,(now,0))[1]>=8 or len(self.recent)>=60:
            raise HTTPException(429,"Terlalu banyak percobaan. Coba lagi nanti.")
        self.recent.append(now)
        if not self.digest or not CODE.fullmatch(code or "") or not hmac.compare_digest(hashlib.sha256(code.encode("ascii")).hexdigest(),self.digest):
            self.failed.append(now)
            t,n=self.per_ip.get(ip,(now,0))
            self.per_ip[ip]=(t,n+1)
            raise HTTPException(403,"Kode akses unggah tidak valid.")


async def assert_under_root(http, auth, folder_id, root_id):
    """Check the actual Google parent chain, not browser-supplied IDs or names."""
    seen=set()
    current=folder_id
    for _ in range(12):
        if current==root_id:
            if current==folder_id:raise Unavailable()
            return
        if not FILE_ID.fullmatch(current) or current in seen:raise Unavailable()
        seen.add(current)
        meta=await info(http,auth,current)
        parents=meta.get("parents",[])
        if meta.get("mimeType")!=FOLDER or not isinstance(parents,list) or len(parents)!=1:
            raise Unavailable()
        current=parents[0]
    raise Unavailable()
