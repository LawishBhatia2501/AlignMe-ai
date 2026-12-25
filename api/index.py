"""Optional account sync. Only aggregate session measurements cross this boundary."""
import hashlib
import os
import secrets
import time
from contextlib import contextmanager
from uuid import UUID

import psycopg
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg.types.json import Jsonb
from pydantic import BaseModel, ConfigDict, Field

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
hasher = PasswordHasher()
cookie = "alignme_session"
lifetime = 60 * 60 * 24 * 30
ready = False
schema = """
CREATE TABLE IF NOT EXISTS members (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username text UNIQUE NOT NULL, password_hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS logins (
  digest text PRIMARY KEY, owner bigint REFERENCES members ON DELETE CASCADE,
  expires timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS summaries (
  owner bigint REFERENCES members ON DELETE CASCADE, id uuid,
  created bigint NOT NULL, data jsonb NOT NULL, PRIMARY KEY (owner,id)
);
CREATE TABLE IF NOT EXISTS attempts (
  bucket text PRIMARY KEY, count int, expires timestamptz NOT NULL
);
"""


@contextmanager
def database():
    global ready
    if not os.getenv("DATABASE_URL"):
        raise HTTPException(503, "Account sync is unavailable. Guest mode is available.")
    with psycopg.connect(os.environ["DATABASE_URL"], connect_timeout=8,
                         prepare_threshold=None) as db:
        if not ready:
            db.execute("SELECT pg_advisory_xact_lock(864311)")
            db.execute(schema)
            db.commit()
            ready = True
        yield db


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method != "GET" and request.headers.get("x-alignme") != "1":
        return JSONResponse({"detail": "Use the AlignMe app."}, 403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    return JSONResponse({"detail": "Please check the submitted details."}, 422)


@app.exception_handler(psycopg.Error)
async def database_error(request, exc):
    return JSONResponse({"detail": "Account storage is temporarily unavailable."}, 503)


class Credentials(BaseModel):
    username: str = Field(pattern=r"^[A-Za-z0-9_]{3,32}$")
    password: str = Field(min_length=10, max_length=128)


class Summary(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: UUID
    date: int = Field(gt=0)
    good: int = Field(ge=0)
    okay: int = Field(ge=0)
    bad: int = Field(ge=0)
    missing: int = Field(ge=0)
    partial: int | None = Field(default=None, ge=0)
    reminders: int = Field(ge=0, le=20000)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def session_key(request):
    return digest(request.cookies.get(cookie, ""))


def owner(db, request):
    row = db.execute(
        "SELECT m.id, m.username FROM logins l JOIN members m ON m.id=l.owner "
        "WHERE digest=%s AND expires>now()", (session_key(request),)
    ).fetchone()
    if not row or (request.method != "GET" and request.headers.get("x-account") != row[1]):
        raise HTTPException(401, "Sign in again to access this account.")
    return row


def throttle(db, request):
    ip = request.headers.get("x-vercel-forwarded-for") or request.client.host
    db.execute("DELETE FROM attempts WHERE expires<=now()")
    count = db.execute(
        "INSERT INTO attempts VALUES (%s,1,now()+interval '10 minutes') "
        "ON CONFLICT(bucket) DO UPDATE SET count=attempts.count+1 RETURNING count",
        (digest(ip),)
    ).fetchone()[0]
    db.commit()
    if count > 25:
        raise HTTPException(429, "Too many attempts. Try again in ten minutes.")


@app.post("/api/register")
@app.post("/api/login")
def authenticate(body: Credentials, request: Request, response: Response):
    username = body.username.lower()
    with database() as db:
        throttle(db, request)
        if request.url.path.endswith("/register"):
            row = db.execute(
                "INSERT INTO members(username,password_hash) VALUES (%s,%s) "
                "ON CONFLICT DO NOTHING RETURNING id", (username, hasher.hash(body.password))
            ).fetchone()
            if not row:
                raise HTTPException(409, "Choose another username.")
        else:
            row = db.execute("SELECT id,password_hash FROM members WHERE username=%s",
                             (username,)).fetchone()
            try:
                if not row:
                    hasher.hash(body.password)
                    raise HTTPException(401, "Check your username and password.")
                hasher.verify(row[1], body.password)
            except VerifyMismatchError:
                raise HTTPException(401, "Check your username and password.") from None
        token = secrets.token_urlsafe(32)
        db.execute("DELETE FROM logins WHERE expires<=now() OR digest=%s",
                   (session_key(request),))
        db.execute("INSERT INTO logins VALUES (%s,%s,now()+interval '30 days')",
                   (digest(token), row[0]))
        response.set_cookie(cookie, token, max_age=lifetime, httponly=True,
                            secure=bool(os.getenv("VERCEL")) or request.url.scheme == "https",
                            samesite="strict")
    return {"username": username}


@app.get("/api/account")
def account(request: Request):
    if not request.cookies.get(cookie):
        return {"username": None}
    with database() as db:
        try:
            return {"username": owner(db, request)[1]}
        except HTTPException:
            return {"username": None}


@app.post("/api/logout")
def logout(request: Request, response: Response):
    with database() as db:
        db.execute("DELETE FROM logins WHERE digest=%s", (session_key(request),))
    response.delete_cookie(cookie)
    return {"username": None}


@app.delete("/api/account")
def delete_account(body: Credentials, request: Request, response: Response):
    with database() as db:
        uid, name = owner(db, request)
        password = db.execute("SELECT password_hash FROM members WHERE id=%s", (uid,)).fetchone()[0]
        throttle(db, request)
        try:
            if name != body.username.lower() or not hasher.verify(password, body.password):
                raise HTTPException(403, "Check your account details.")
        except VerifyMismatchError:
            raise HTTPException(403, "Check your password.") from None
        db.execute("DELETE FROM members WHERE id=%s", (uid,))
    response.delete_cookie(cookie)
    return {"username": None}


@app.get("/api/sessions")
def history(request: Request):
    with database() as db:
        uid, name = owner(db, request)
        rows = db.execute("SELECT data FROM summaries WHERE owner=%s ORDER BY created DESC", (uid,))
        return {"username": name, "sessions": [row[0] for row in rows]}


@app.post("/api/sessions")
def save(body: Summary, request: Request):
    duration = body.good + body.okay + body.bad
    if not duration or (body.partial or 0) > duration or duration + body.missing > 86400000 or body.date > time.time()*1000+300000:
        raise HTTPException(400, "Check your session length and device clock.")
    with database() as db:
        uid, _ = owner(db, request)
        db.execute("SELECT id FROM members WHERE id=%s FOR UPDATE", (uid,))
        db.execute("INSERT INTO summaries VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING",
                   (uid, body.id, body.date, Jsonb(body.model_dump(mode="json", exclude_none=True))))
        db.execute("DELETE FROM summaries WHERE owner=%s AND id IN "
                   "(SELECT id FROM summaries WHERE owner=%s ORDER BY created DESC OFFSET 500)",
                   (uid, uid))
    return {"saved": True}


@app.delete("/api/sessions/{session_id}")
def remove(session_id: UUID, request: Request):
    with database() as db:
        uid, _ = owner(db, request)
        db.execute("DELETE FROM summaries WHERE owner=%s AND id=%s", (uid, session_id))
    return {"removed": True}
