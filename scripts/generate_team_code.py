"""Run privately in the administrator's terminal. Don't commit or log the resulting code."""
import hashlib
import secrets

if __name__ == "__main__":
    code=secrets.token_urlsafe(24)
    print("Kode tim (bagikan melalui kanal privat): "+code)
    print("TEAM_UPLOAD_CODE_SHA256="+hashlib.sha256(code.encode("ascii")).hexdigest())
