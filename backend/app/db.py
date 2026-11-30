"""SQLite persistence layer for Rapper workspaces, projects, and MCP runs."""

import json
import sqlite3
import uuid
from contextlib import contextmanager
from pathlib import Path


def init_db(db_path: Path, schema_path: Path) -> None:
    """Create database directory if needed and apply schema idempotently."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    schema_sql = schema_path.read_text(encoding="utf-8")
    with sqlite3.connect(db_path) as conn:
        conn.executescript(schema_sql)
        conn.commit()


@contextmanager
def get_conn(db_path: Path):
    """Yield a SQLite connection configured with row factory and FK checks."""
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def get_workspace_snapshot(db_path: Path, snapshot_id: str = "default") -> dict | None:
    """Fetch stored workspace JSON snapshot or None if empty."""
    with get_conn(db_path) as conn:
        row = conn.execute(
            "SELECT state_json, updated_at FROM workspace_snapshots WHERE id = ?",
            (snapshot_id,),
        ).fetchone()
    if not row:
        return None
    return {"state": json.loads(row["state_json"]), "updatedAt": row["updated_at"]}


def save_workspace_snapshot(db_path: Path, state_payload: dict, snapshot_id: str = "default") -> dict:
    """Persist full workspace snapshot JSON into SQLite."""
    encoded = json.dumps(state_payload, ensure_ascii=False)
    with get_conn(db_path) as conn:
        conn.execute(
            """
            INSERT INTO workspace_snapshots (id, state_json, updated_at)
            VALUES (?, ?, datetime('now'))
            ON CONFLICT(id) DO UPDATE SET
              state_json = excluded.state_json,
              updated_at = datetime('now')
            """,
            (snapshot_id, encoded),
        )
    return {"saved": True, "id": snapshot_id}


def list_projects(db_path: Path) -> list[dict]:
    """Return all projects ordered by creation time."""
    with get_conn(db_path) as conn:
        rows = conn.execute(
            "SELECT id, name, updated_at, created_at FROM projects ORDER BY created_at DESC"
        ).fetchall()
    return [dict(row) for row in rows]


def create_project(db_path: Path, name: str) -> dict:
    """Insert a new project with a starter Page 1."""
    clean_name = name.strip() or "Новый проект"
    project_id = f"proj-{uuid.uuid4().hex[:8]}"
    page_id = f"page-{uuid.uuid4().hex[:8]}"
    with get_conn(db_path) as conn:
        conn.execute(
            "INSERT INTO projects (id, name, updated_at) VALUES (?, ?, 'только что')",
            (project_id, clean_name),
        )
        conn.execute(
            "INSERT INTO pages (id, project_id, name, position) VALUES (?, ?, 'Page 1', 0)",
            (page_id, project_id),
        )
    return {"id": project_id, "name": clean_name, "defaultPageId": page_id}


def record_mcp_run(
    db_path: Path, area_id: str, client_name: str, summary: str, sources: list[str] | None = None
) -> dict:
    """Persist an external MCP agent run event and return the created record."""
    run_id = f"mcp-{uuid.uuid4().hex[:8]}"
    clean_sources = sources or []
    with get_conn(db_path) as conn:
        conn.execute(
            """
            INSERT INTO mcp_runs (id, area_id, client_name, summary, sources_json)
            VALUES (?, ?, ?, ?, ?)
            """,
            (run_id, area_id, client_name, summary, json.dumps(clean_sources, ensure_ascii=False)),
        )
    return {
        "id": run_id,
        "areaId": area_id,
        "clientName": client_name,
        "summary": summary,
        "sources": clean_sources,
    }
