"""Smoke tests for Rapper backend SQLite storage and HTTP API endpoints."""

import json
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.request import Request, urlopen

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import Settings  # noqa: E402
from app.server import create_server  # noqa: E402


class BackendApiSmokeTests(unittest.TestCase):
    """Verify server startup, workspace snapshot persistence, projects, and MCP webhook."""

    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        db_path = Path(self.tmpdir.name) / "test_rapper.db"
        settings = Settings(
            host="127.0.0.1",
            port=0,
            db_path=db_path,
            schema_path=BACKEND_ROOT / "db" / "schema.sql",
            cors_origin="*",
        )
        self.server = create_server(settings)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.tmpdir.cleanup()

    def _request(self, method: str, path: str, payload: dict | None = None) -> tuple[int, dict]:
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {"Content-Type": "application/json"} if payload is not None else {}
        req = Request(f"http://127.0.0.1:{self.port}{path}", data=data, headers=headers, method=method)
        with urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def test_health_projects_workspace_and_mcp(self) -> None:
        status, health = self._request("GET", "/api/health")
        self.assertEqual(status, 200)
        self.assertEqual(health["status"], "ok")

        status, created = self._request("POST", "/api/projects", {"name": "Тестовый проект"})
        self.assertEqual(status, 201)
        self.assertEqual(created["project"]["name"], "Тестовый проект")

        status, listed = self._request("GET", "/api/projects")
        self.assertEqual(status, 200)
        self.assertEqual(len(listed["projects"]), 1)

        status, saved = self._request("PUT", "/api/workspace", {"state": {"activeProjectId": "p1"}})
        self.assertEqual(status, 200)
        self.assertTrue(saved["saved"])

        status, loaded = self._request("GET", "/api/workspace")
        self.assertEqual(status, 200)
        self.assertEqual(loaded["workspace"]["state"]["activeProjectId"], "p1")

        status, mcp = self._request(
            "POST",
            "/api/mcp/push",
            {
                "areaId": "area-userflow",
                "clientName": "Claude Desktop",
                "summary": "Проверка API пройдена",
                "sources": ["ТЗ на вход"],
            },
        )
        self.assertEqual(status, 201)
        self.assertEqual(mcp["mcpRun"]["clientName"], "Claude Desktop")


if __name__ == "__main__":
    unittest.main()
