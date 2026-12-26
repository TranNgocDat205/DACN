"""Where the RAG index and the notebook of each project are kept.

Default: JSON files under DATA_DIR (local development).
With RAG_DATABASE_URL set: one PostgreSQL table. Needed on hosts whose disk is wiped when the
service sleeps or is redeployed, such as Render Free; the Neon database of the backend can be reused.
"""
import os
from collections import OrderedDict
from pathlib import Path
from typing import Optional

DATABASE_URL = os.environ.get("RAG_DATABASE_URL", "").strip().removeprefix("jdbc:")
TABLE = "ai_rag_store"
CACHE_CHARS = 40_000_000

_cache: "OrderedDict[str, Optional[str]]" = OrderedDict()  # this service is the only writer
_table_ready = False


class StorageError(RuntimeError):
    """The database cannot be reached or refused the request. The message holds no credentials."""


def kind() -> str:
    return "postgres" if DATABASE_URL else "disk"


def _run(sql: str, params: tuple = (), fetch: bool = False):
    global _table_ready
    import psycopg
    try:
        with psycopg.connect(DATABASE_URL, connect_timeout=15, prepare_threshold=None) as conn:
            if not _table_ready:
                conn.execute(f"CREATE TABLE IF NOT EXISTS {TABLE} (path text PRIMARY KEY, content text NOT NULL, "
                             "updated_at timestamptz NOT NULL DEFAULT now())")
                _table_ready = True
            cursor = conn.execute(sql, params)
            return cursor.fetchone() if fetch else None
    except psycopg.Error as exc:
        raise StorageError(f"Không kết nối được CSDL lưu chỉ mục RAG ({type(exc).__name__}). "
                           "Kiểm tra RAG_DATABASE_URL của ai-service.") from exc


def _remember(key: str, text: Optional[str]) -> None:
    _cache.pop(key, None)
    _cache[key] = text
    while len(_cache) > 1 and sum(len(v or "") for v in _cache.values()) > CACHE_CHARS:
        _cache.popitem(last=False)


def _key(path: Path) -> str:
    return "/".join(path.parts[-2:])  # "<project id>/index.json"


def read_text(path: Path) -> Optional[str]:
    if not DATABASE_URL:
        return path.read_text(encoding="utf-8") if path.exists() else None
    key = _key(path)
    if key not in _cache:
        row = _run(f"SELECT content FROM {TABLE} WHERE path = %s", (key,), fetch=True)
        _remember(key, row[0] if row else None)
    _cache.move_to_end(key)
    return _cache[key]


def write_text(path: Path, text: str) -> None:
    if not DATABASE_URL:
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(".tmp")
        temporary.write_text(text, encoding="utf-8")
        temporary.replace(path)
        return
    key = _key(path)
    _run(f"INSERT INTO {TABLE} (path, content) VALUES (%s, %s) "
         "ON CONFLICT (path) DO UPDATE SET content = EXCLUDED.content, updated_at = now()", (key, text))
    _remember(key, text)
