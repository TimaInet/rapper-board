"""Zero-dependency HTTP JSON API server for Rapper backend."""

import json
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

from .config import Settings, load_settings
from .db import (
    create_project,
    get_workspace_snapshot,
    init_db,
    list_projects,
    record_mcp_run,
    save_workspace_snapshot,
)


def make_handler(settings: Settings):
    """Create a request handler bound to the provided Settings."""

    class RapperApiHandler(BaseHTTPRequestHandler):
        """REST + MCP webhook handler with JSON serialization and CORS."""

        server_version = "RapperBackend/0.1"

        def _send_cors(self) -> None:
            self.send_header("Access-Control-Allow-Origin", settings.cors_origin)
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

        def _send_json(self, status: int, payload: dict) -> None:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self._send_cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _read_json(self) -> dict:
            length = int(self.headers.get("Content-Length", "0") or 0)
            if length <= 0:
                return {}
            raw = self.rfile.read(length)
            return json.loads(raw.decode("utf-8"))

        def log_message(self, format: str, *args) -> None:  # noqa: A002
            return  # Keep server output concise during tests and local runs

        def do_OPTIONS(self) -> None:
            self.send_response(HTTPStatus.NO_CONTENT)
            self._send_cors()
            self.end_headers()

        def do_GET(self) -> None:
            path = urlparse(self.path).path
            if path == "/api/health":
                self._send_json(
                    HTTPStatus.OK,
                    {"status": "ok", "service": "rapper-backend", "db": str(settings.db_path)},
                )
                return
            if path == "/api/workspace":
                snap = get_workspace_snapshot(settings.db_path)
                self._send_json(HTTPStatus.OK, {"workspace": snap})
                return
            if path == "/api/projects":
                self._send_json(HTTPStatus.OK, {"projects": list_projects(settings.db_path)})
                return
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

        def do_PUT(self) -> None:
            path = urlparse(self.path).path
            if path != "/api/workspace":
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})
                return
            try:
                body = self._read_json()
            except json.JSONDecodeError:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON body"})
                return
            result = save_workspace_snapshot(settings.db_path, body.get("state", body))
            self._send_json(HTTPStatus.OK, result)

        def do_POST(self) -> None:
            path = urlparse(self.path).path
            try:
                body = self._read_json()
            except json.JSONDecodeError:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON body"})
                return

            if path == "/api/projects":
                project = create_project(settings.db_path, str(body.get("name", "")))
                self._send_json(HTTPStatus.CREATED, {"project": project})
                return

            if path == "/api/mcp/push":
                area_id = str(body.get("areaId", "")).strip()
                client_name = str(body.get("clientName", "External MCP")).strip()
                summary = str(body.get("summary", "")).strip()
                if not area_id or not summary:
                    self._send_json(
                        HTTPStatus.BAD_REQUEST,
                        {"error": "areaId and summary are required"},
                    )
                    return
                run = record_mcp_run(
                    settings.db_path,
                    area_id=area_id,
                    client_name=client_name,
                    summary=summary,
                    sources=body.get("sources"),
                )
                self._send_json(HTTPStatus.CREATED, {"mcpRun": run})
                return

            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

    return RapperApiHandler


def create_server(settings: Settings | None = None) -> ThreadingHTTPServer:
    """Initialize SQLite schema and return configured HTTP server instance."""
    cfg = settings or load_settings()
    init_db(cfg.db_path, cfg.schema_path)
    return ThreadingHTTPServer((cfg.host, cfg.port), make_handler(cfg))
