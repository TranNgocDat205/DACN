"""Studio outputs, notes, source view and overview. No network and no model needed.

Run with: cd ai-service && python -m pytest tests/test_notebook.py -q
"""
import json
import time

import pytest
from fastapi.testclient import TestClient

import main
import notebook as nb

HEADERS = {"X-Internal-Key": main.INTERNAL_KEY}


def part(doc, chunk, text, page=None):
    return {"document_id": doc, "filename": f"{doc}.pdf", "page": page, "chunk": chunk, "text": text,
            "vector": main.hashed_vector(text), "mode": "hash_lexical", "source_type": "UPLOAD"}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DATA_DIR", tmp_path)
    monkeypatch.setattr(main, "llm_ready", lambda: True)
    monkeypatch.setattr(main, "AI_PROVIDER", "legacy")
    main.save_index(1, [part("a", 1, "Hệ thống bán hàng có giỏ hàng và thanh toán"),
                        part("a", 2, "Quản trị viên quản lý kho và đơn hàng"),
                        part("b", 1, "Đăng nhập bằng OTP qua email")])
    with TestClient(main.app) as c:  # context manager keeps one event loop alive for background jobs
        yield c


def post(client, path, **body):
    return client.post("/rag/notebook/" + path, json={"project_id": 1, **body}, headers=HEADERS)


def answer(monkeypatch, *replies):
    calls, queue = [], list(replies)

    async def fake(system, content, json_mode=False, read_timeout=None):
        calls.append((system, content, json_mode))
        reply = queue.pop(0) if len(queue) > 1 else queue[0]
        if isinstance(reply, Exception):
            raise reply
        return reply if isinstance(reply, str) else json.dumps(reply, ensure_ascii=False)
    monkeypatch.setattr(main, "call_chat", fake)
    return calls


def finished(client, item_id):
    for _ in range(100):
        item = post(client, "item", item_id=item_id).json()
        if item["status"] != "running":
            return item
        time.sleep(0.02)
    raise AssertionError("job did not finish")


OUTPUTS = {
    "slides": {"title": "T", "subtitle": "S", "slides": [{"title": "Mở đầu", "bullets": ["a [1]", "b"], "notes": "n", "source": 1},
                                                          {"title": "Kết", "bullets": "một ý", "notes": "", "source": 99}]},
    "audio": {"title": "T", "lines": [{"speaker": "Host A", "text": "Xin chào [1]"}, {"speaker": "?", "text": "**Chào**"}]},
    "mindmap": {"title": "T", "branches": ["Nhánh 1", {"title": "Nhánh 2", "children": ["con"]}]},
    "flashcards": {"title": "T", "cards": [{"front": "Q1", "back": "A1", "source": "[2]"}, {"front": "Q2", "back": "A2"},
                                            {"front": "q1", "back": "trùng"}]},
    "quiz": {"title": "T", "questions": [
        {"question": "1?", "options": ["A. đúng", "B. sai", "C. sai 2", "D. sai 3"], "answer": "A", "source": 1},
        {"question": "2?", "options": ["x", "y", "z", "t"], "answer": "z"},
        {"question": "hỏng", "options": ["x", "x"], "answer": "A"}]},
    "table": {"title": "T", "columns": ["Tên", "Mô tả"], "rows": [{"cells": ["Giỏ hàng", "Có"], "source": 1}, ["Kho"],
                                                                  {"Tên": "OTP", "Mô tả": "Email"}]},
}


@pytest.mark.parametrize("kind", OUTPUTS)
def test_every_json_output_is_generated_and_cleaned(client, monkeypatch, kind):
    calls = answer(monkeypatch, OUTPUTS[kind])
    created = post(client, "generate", kind=kind, options={"amount": "few", "hack": "x"})
    assert created.status_code == 200 and created.json()["status"] == "running"
    item = finished(client, created.json()["id"])
    assert item["status"] == "ready", item["error"]
    assert item["title"] == "T" and calls[0][2] is True
    assert "hack" not in item["options"]
    assert item["coverage"] == {"used": 3, "total": 3, "documents": 2, "totalDocuments": 2}
    d = item["data"]
    if kind == "slides":
        assert d["slides"][0]["bullets"] == ["a", "b"] and d["slides"][1]["source"] is None
    if kind == "audio":
        assert d["lines"] == [{"speaker": "A", "text": "Xin chào"}, {"speaker": "B", "text": "Chào"}]
    if kind == "mindmap":
        assert [c["title"] for c in d["root"]["children"]] == ["Nhánh 1", "Nhánh 2"]
    if kind == "flashcards":
        assert [c["front"] for c in d["cards"]] == ["Q1", "Q2"] and d["cards"][0]["source"] == 2
    if kind == "quiz":
        assert [q["options"][q["answer"]] for q in d["questions"]] == ["đúng", "z"]
    if kind == "table":
        assert [r["cells"] for r in d["rows"]] == [["Giỏ hàng", "Có"], ["Kho", ""], ["OTP", "Email"]]


def test_report_keeps_valid_citations_only(client, monkeypatch):
    answer(monkeypatch, "```markdown\n# Tóm lược dự án\n\n## Chức năng\nCó giỏ hàng [1], kho [2] và điều bịa [42].\n```")
    item = finished(client, post(client, "generate", kind="report", options={"format": "srs"}).json()["id"])
    assert item["title"] == "Tóm lược dự án"
    assert "[1]" in item["data"]["markdown"] and "[42]" not in item["data"]["markdown"]
    assert item["refs"][0]["document"] == "a.pdf"


def test_only_selected_documents_are_sent(client, monkeypatch):
    calls = answer(monkeypatch, OUTPUTS["mindmap"])
    item = finished(client, post(client, "generate", kind="mindmap", document_ids=["b"]).json()["id"])
    assert "OTP" in calls[0][1] and "giỏ hàng" not in calls[0][1]
    assert item["documents"] == ["b.pdf"]


def test_truncated_answer_is_salvaged_and_garbage_retried(client, monkeypatch):
    cut = json.dumps(OUTPUTS["flashcards"], ensure_ascii=False)[:-20]
    answer(monkeypatch, cut)
    assert finished(client, post(client, "generate", kind="flashcards").json()["id"])["status"] == "ready"
    calls = answer(monkeypatch, "không phải JSON", OUTPUTS["quiz"])
    assert finished(client, post(client, "generate", kind="quiz").json()["id"])["status"] == "ready"
    assert len(calls) == 2


def test_failed_job_keeps_reason_and_can_be_retried(client, monkeypatch):
    answer(monkeypatch, main.HTTPException(502, "Ollama chưa chạy"))
    item = finished(client, post(client, "generate", kind="quiz").json()["id"])
    assert (item["status"], item["error"]) == ("failed", "Ollama chưa chạy")
    answer(monkeypatch, OUTPUTS["quiz"])
    assert post(client, "item/retry", item_id=item["id"]).status_code == 200
    assert finished(client, item["id"])["status"] == "ready"


def test_job_lost_by_restart_is_reported_as_failed(client):
    store = nb.empty_store()
    store["items"].append(nb.new_item("quiz", "x", status="running"))
    main.save_notebook(1, store)
    listed = post(client, "list").json()["items"][0]
    assert listed["status"] == "failed" and "khởi động lại" in listed["error"]


def test_notes_create_edit_delete(client):
    note = post(client, "note", title="Ý chính", content="**Giỏ hàng** [1]", refs=[{"document": "a.pdf", "x": 1}]).json()
    assert note["refs"] == [{"document": "a.pdf", "documentId": None, "page": None, "chunk": None, "excerpt": None,
                             "sourceType": None, "url": None, "publisher": None}]
    post(client, "item/update", item_id=note["id"], title="Đổi tên", content="mới")
    listed = post(client, "list").json()["items"][0]
    assert (listed["title"], listed["preview"]) == ("Đổi tên", "mới") and "data" not in listed
    assert post(client, "item/delete", item_id=note["id"]).json() == {"removed": True}
    assert post(client, "item", item_id=note["id"]).status_code == 404


def test_overview_becomes_stale_when_documents_change(client, monkeypatch):
    answer(monkeypatch, {"title": "Bán hàng", "summary": "Tóm tắt [1].", "topics": ["Kho"], "questions": ["Có OTP không?"]})
    made = post(client, "overview").json()
    assert made["summary"] == "Tóm tắt." and made["stale"] is False
    assert post(client, "list").json()["overview"]["stale"] is False
    main.save_index(1, main.read_index(1) + [part("c", 1, "Tài liệu mới")])
    assert post(client, "list").json()["overview"]["stale"] is True


def test_source_view_and_guide_removed_with_document(client, monkeypatch):
    first = "x" * 840 + "y" * 160
    main.save_index(1, [part("a", 1, first), part("a", 2, "y" * 160 + "phần tiếp")])
    source = post(client, "source", document_id="a").json()
    assert [c["text"] for c in source["chunks"]] == [first, "phần tiếp"]
    answer(monkeypatch, {"summary": "S", "topics": ["t"]})
    assert post(client, "source/guide", document_id="a").json()["summary"] == "S"
    assert post(client, "source", document_id="a").json()["guide"]["topics"] == ["t"]
    client.delete("/rag/documents/1/a", headers=HEADERS)
    assert main.load_notebook(1)["guides"] == {}
    assert post(client, "source", document_id="a").status_code == 422


def test_requires_key_model_and_known_kind(client, monkeypatch):
    assert client.post("/rag/notebook/list", json={"project_id": 1}).status_code == 401
    assert post(client, "generate", kind="video").status_code == 422
    assert post(client, "item", item_id="../../etc").status_code == 422
    monkeypatch.setattr(main, "llm_ready", lambda: False)
    refused = post(client, "generate", kind="quiz")
    assert refused.status_code == 422 and "Chưa cấu hình" in refused.json()["detail"]


def test_snippets_cover_every_document_within_budget():
    groups = {"big": [part("big", i, "x" * 1000) for i in range(1, 101)], "small": [part("small", 1, "y" * 1000)]}
    chosen, coverage = nb.choose_snippets(groups, 10000)
    assert len(chosen) <= 10 and {p["document_id"] for p in chosen} == {"big", "small"}
    big = [p["chunk"] for p in chosen if p["document_id"] == "big"]
    assert big[0] == 1 and big[-1] == 100 and coverage["total"] == 101


def test_chat_uses_history_style_and_length(client, monkeypatch):
    calls = answer(monkeypatch, "Có giỏ hàng [1].")
    r = client.post("/rag/chat", headers=HEADERS, json={
        "project_id": 1, "question": "Nói rõ hơn?", "style": "tutor", "length": "short",
        "history": [{"role": "user", "text": "Giỏ hàng và thanh toán ra sao?"}, {"role": "ai", "text": "Có [1]."}]})
    assert r.status_code == 200 and r.json()["mode"] == "rag_llm"
    assert "giỏ hàng" in r.json()["sources"][0]["excerpt"]
    system, content, _ = calls[0]
    assert "tutor" in system and "3 sentences" in system and "EARLIER CONVERSATION" in content
