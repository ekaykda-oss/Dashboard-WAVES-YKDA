"""Google OIDC code flow with PKCE. No credentials or state in local storage."""
import base64
import hashlib
import secrets
import time
from urllib.parse import urlencode

import jwt

AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN = "https://oauth2.googleapis.com/token"
KEYS = "https://www.googleapis.com/oauth2/v3/certs"


class Denied(Exception):
    pass


def require(valid):
    if not valid:
        raise Denied()


def random_id():
    return secrets.token_urlsafe(40)


def start(config):
    flow = dict(state=random_id(), nonce=random_id(), verifier=random_id(), expires=time.time()+600)
    digest = hashlib.sha256(flow["verifier"].encode()).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode()
    params = dict(response_type="code", client_id=config.client, redirect_uri=config.callback,
                  scope="openid email "+config.scope+(" https://www.googleapis.com/auth/drive.install"
                        if "https://www.googleapis.com/auth/drive.file" in config.scopes else ""),
                  access_type="offline", prompt="select_account",
                  nonce=flow["nonce"], state=flow["state"], code_challenge=challenge,
                  code_challenge_method="S256")
    return flow, AUTHORIZE+"?"+urlencode(params)


async def exchange(http, cfg, **params):
    response = await http.post(TOKEN, data=dict(client_id=cfg.client, client_secret=cfg.secret, **params))
    require(response.is_success)
    tokens = response.json()
    require(tokens.get("access_token") and tokens.get("token_type","").lower()=="bearer")
    return tokens


def credentials(tokens, prior=None):
    return dict(access=tokens["access_token"], refresh=tokens.get("refresh_token") or prior,
                refresh_at=time.time()+int(tokens.get("expires_in",3600))-90)


async def finish(http, config, flow, code, state):
    require(flow and flow["expires"] > time.time() and code and state and state.isascii()
            and secrets.compare_digest(flow["state"], state))
    tokens = await exchange(http, config, grant_type="authorization_code", code=code,
                            code_verifier=flow["verifier"], redirect_uri=config.callback)
    require(set(config.scopes) <= set(tokens.get("scope","").split()))
    token = tokens["id_token"]
    header = jwt.get_unverified_header(token)
    require(header.get("alg")=="RS256" and header.get("kid"))
    response = await http.get(KEYS)
    response.raise_for_status()
    keys = [x for x in response.json()["keys"] if x["kid"]==header["kid"] and
            x.get("use")=="sig" and x.get("kty")=="RSA"]
    require(len(keys)==1)
    public = jwt.PyJWK.from_dict(keys[0], algorithm="RS256").key
    claims = jwt.decode(token, public, algorithms=["RS256"], audience=config.client,
                        issuer=["accounts.google.com","https://accounts.google.com"],
                        options={"require":["iss","sub","aud","exp","iat","nonce","email","email_verified"]})
    require(claims["email_verified"] is True and claims.get("azp",config.client)==config.client and
            secrets.compare_digest(claims["nonce"],flow["nonce"]))
    email=claims["email"].lower()
    require(email in config.emails)
    return dict(email=email, subject=claims["sub"], expires=time.time()+8*3600, **credentials(tokens))


async def access(http, cfg, session):
    if time.time() >= session["refresh_at"]:
        require(session.get("refresh"))
        tokens = await exchange(http, cfg, grant_type="refresh_token", refresh_token=session["refresh"])
        session.update(credentials(tokens,session["refresh"]))
    return session["access"]
