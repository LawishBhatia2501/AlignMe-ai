import os
import unittest
from uuid import uuid4

from fastapi.testclient import TestClient
from api.index import app


@unittest.skipUnless(os.environ.get("DATABASE_URL"), "Needs a local test database")
class Accounts(unittest.TestCase):
    def setUp(self):
        self.a = TestClient(app)
        self.b = TestClient(app)
        self.creds = []
        for client in [self.a, self.b]:
            name = "test_" + uuid4().hex[:18]
            client.headers.update({"X-AlignMe": "1", "X-Account": name})
            body = {"username": name, "password": uuid4().hex}
            self.creds.append(body)
            self.assertEqual(client.post("/api/register", json=body).json(), {"username": name})

    def tearDown(self):
        for client, credentials in zip([self.a, self.b], self.creds):
            response = client.request("DELETE", "/api/account", json=credentials)
            self.assertEqual(response.status_code, 200)
            self.assertIsNone(client.get("/api/account").json()["username"])

    def test_round_trip(self):
        summary = dict(id=str(uuid4()),date=1764119529123,good=4000,okay=123,bad=2000,missing=1000,reminders=1)
        self.assertEqual(self.a.post("/api/sessions",json={**summary,"partial":8000}).status_code,400)
        summary["partial"]=2000
        for _ in range(2):
            self.assertEqual(self.a.post("/api/sessions", json=summary).status_code,200)
        self.assertEqual(self.b.get("/api/sessions").json()["sessions"],[])
        path = "/api/sessions/" + summary["id"]
        self.b.delete(path)
        self.a.post("/api/logout")
        self.assertEqual(self.a.get("/api/sessions").status_code,401)
        self.assertEqual(self.a.post("/api/login",json=self.creds[0]).status_code,200)
        self.assertEqual(self.a.get("/api/sessions").json()["sessions"],[summary])
        self.a.delete(path)
        self.assertEqual(self.a.get("/api/sessions").json()["sessions"],[])
        self.assertEqual(self.a.post("/api/sessions",json={**summary,"image":"unexpected"}).status_code,422)
        self.assertEqual(self.a.post("/api/sessions",json={**summary,"good":-1}).status_code,422)
        self.assertEqual(self.a.post("/api/sessions",json=summary,headers={"x-account":"someone_else"}).status_code,401)
        self.assertEqual(TestClient(app).post("/api/register",json=self.creds[0]).status_code,403)
