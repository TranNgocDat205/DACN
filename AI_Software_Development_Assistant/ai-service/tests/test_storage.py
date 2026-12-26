"""Index storage. The PostgreSQL part runs only when TEST_DATABASE_URL points to a scratch database."""
import os

import pytest
from fastapi.testclient import TestClient

import main
import storage

HEADERS = {"X-Internal-Key": main.INTERNAL_KEY}


def test_disk_round_trip(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "DATABASE_URL", "")
    path = tmp_path / "3" / "index.json"
    assert storage.read_text(path) is None
    storage.write_text(path, "tiếng Việt")
    assert storage.read_text(path) == "tiếng Việt" and storage.kind() == "disk"


def test_unreachable_database_gives_clear_error_without_password(monkeypatch):
    monkeypatch.setattr(storage, "DATABASE_URL", "postgresql://u:bimat123@127.0.0.1:1/x?connect_timeout=1")
    storage._cache.clear()
    r = TestClient(main.app).post("/rag/notebook/list", json={"project_id": 987654}, headers=HEADERS)
    assert r.status_code == 503 and "RAG_DATABASE_URL" in r.json()["detail"] and "bimat123" not in r.text


def test_public_host_refuses_example_key(monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    monkeypatch.setattr(main, "INTERNAL_KEY", "CHANGE_ME_INTERNAL_KEY")
    r = TestClient(main.app).post("/rag/notebook/list", json={"project_id": 1}, headers={"X-Internal-Key": "CHANGE_ME_INTERNAL_KEY"})
    assert r.status_code == 503 and "AI_INTERNAL_KEY" in r.json()["detail"]


@pytest.mark.skipif(not os.environ.get("TEST_DATABASE_URL"), reason="needs TEST_DATABASE_URL")
def test_index_and_notes_survive_a_restart_in_postgres(monkeypatch):
    monkeypatch.setattr(storage, "DATABASE_URL", os.environ["TEST_DATABASE_URL"])
    storage._cache.clear()
    client = TestClient(main.app)
    up = client.post("/rag/upload", data={"project_id": 41}, headers=HEADERS,
                     files={"file": ("a.txt", "Giỏ hàng và thanh toán bằng ví điện tử \x00".encode())}).json()
    client.post("/rag/notebook/note", json={"project_id": 41, "title": "Ý chính", "content": "nhớ"}, headers=HEADERS)
    storage._cache.clear()  # what a restart or a new container starts with
    source = client.post("/rag/notebook/source", json={"project_id": 41, "document_id": up["document_id"]}, headers=HEADERS)
    assert "ví điện tử" in source.json()["chunks"][0]["text"]
    items = client.post("/rag/notebook/list", json={"project_id": 41}, headers=HEADERS).json()["items"]
    assert items[0]["title"] == "Ý chính"
    client.delete(f"/rag/documents/41/{up['document_id']}", headers=HEADERS)
    storage._cache.clear()
    assert main.read_index(41) == []
