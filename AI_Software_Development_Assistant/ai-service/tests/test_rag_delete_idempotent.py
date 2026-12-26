"""Regression tests: RAG metadata and local index may temporarily disagree.

Does not access paid AI services or write to the real RAG data directory.
"""
import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main


def test_delete_existing_then_already_missing(monkeypatch, tmp_path):
    monkeypatch.setattr(main, "DATA_DIR", tmp_path)
    main.save_index(8, [
        {"document_id": "doc-a", "filename": "a.txt", "text": "a-1"},
        {"document_id": "doc-a", "filename": "a.txt", "text": "a-2"},
        {"document_id": "doc-b", "filename": "b.txt", "text": "b-1"},
    ])
    main.save_index(9, [{"document_id": "doc-a", "filename": "other.txt", "text": "other"}])
    client = TestClient(main.app)
    headers = {"X-Internal-Key": main.INTERNAL_KEY}

    first = client.delete("/rag/documents/8/doc-a", headers=headers)
    assert first.status_code == 200
    assert first.json() == {"removed": 2, "already_missing": False}
    assert [x["document_id"] for x in main.read_index(8)] == ["doc-b"]
    assert len(main.read_index(9)) == 1  # project isolation

    second = client.delete("/rag/documents/8/doc-a", headers=headers)
    assert second.status_code == 200
    assert second.json() == {"removed": 0, "already_missing": True}
    assert [x["document_id"] for x in main.read_index(8)] == ["doc-b"]


def test_orphan_metadata_cleanup_and_access_control(monkeypatch, tmp_path):
    monkeypatch.setattr(main, "DATA_DIR", tmp_path)
    client = TestClient(main.app)
    route = "/rag/documents/8/no-longer-indexed"
    assert client.delete(route).status_code == 401
    assert not list(tmp_path.rglob("*.json"))

    response = client.delete(route, headers={"X-Internal-Key": main.INTERNAL_KEY})
    assert response.status_code == 200
    assert response.json() == {"removed": 0, "already_missing": True}
    assert not list(tmp_path.rglob("*.json"))

    wrong_route = client.delete("/rag/unknown/8/no-longer-indexed", headers={"X-Internal-Key": main.INTERNAL_KEY})
    assert wrong_route.status_code == 404


def test_rag_directory_is_stable_regardless_of_shell_location(monkeypatch, tmp_path):
    monkeypatch.setenv("RAG_DATA_DIR", "./data")
    monkeypatch.chdir(tmp_path)
    assert main.configured_rag_data_dir() == (Path(main.__file__).resolve().parent / "data")
