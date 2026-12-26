"""Offline integration tests: no Ollama process or network required."""
import asyncio
import json
import httpx
import main


def mock_http(monkeypatch, handler):
    original = httpx.AsyncClient
    monkeypatch.setattr(main.httpx, "AsyncClient", lambda *a, **kw: original(*a, transport=httpx.MockTransport(handler), **kw))


def test_local_chat_no_cloud_key(monkeypatch):
    calls = []
    def handler(req):
        calls.append(req)
        return httpx.Response(200, json={"message": {"role": "assistant", "content": "Xin chào"}, "done": True})
    mock_http(monkeypatch, handler)
    monkeypatch.setattr(main, "AI_PROVIDER", "ollama")
    assert asyncio.run(main.call_chat("system", "hello")) == "Xin chào"
    assert str(calls[0].url) == "http://127.0.0.1:11434/api/chat"
    assert "authorization" not in calls[0].headers
    assert json.loads(calls[0].content)["model"] == main.OLLAMA_MODEL
    assert json.loads(calls[0].content)["think"] is False
    assert json.loads(calls[0].content)["stream"] is False
    assert main.health()["local_mode"] is True


def test_local_embedding(monkeypatch):
    def handler(req):
        assert str(req.url) == "http://127.0.0.1:11434/api/embed"
        return httpx.Response(200, json={"embeddings": [[3.0, 4.0]]})
    mock_http(monkeypatch, handler)
    monkeypatch.setattr(main, "AI_PROVIDER", "ollama")
    monkeypatch.setattr(main, "OLLAMA_EMBED_MODEL", "nomic-embed-text")
    vector, mode = asyncio.run(main.embed("some text"))
    assert vector == [0.6, 0.8]
    assert mode == "ollama:nomic-embed-text"


def test_local_embedding_failure_is_not_silent(monkeypatch):
    def handler(req):
        return httpx.Response(404, json={"error": "model not found"})
    mock_http(monkeypatch, handler)
    monkeypatch.setattr(main, "AI_PROVIDER", "ollama")
    monkeypatch.setattr(main, "OLLAMA_EMBED_MODEL", "nomic-embed-text")
    try:
        asyncio.run(main.embed("some text"))
        assert False, "Expected HTTPException"
    except Exception as exc:
        assert getattr(exc, "status_code", None) == 502


def test_native_chat_json_format(monkeypatch):
    def handler(req):
        data = json.loads(req.content)
        assert str(req.url) == "http://127.0.0.1:11434/api/chat"
        assert data["format"] == "json"
        assert data["think"] is False
        return httpx.Response(200, json={"message": {"content": "{\"summary\":\"ok\"}"}})
    mock_http(monkeypatch, handler)
    monkeypatch.setattr(main, "AI_PROVIDER", "ollama")
    monkeypatch.setattr(main, "FORCE_JSON_FORMAT", True)
    assert json.loads(asyncio.run(main.call_chat("system", "question", True)))["summary"] == "ok"


def test_native_chat_thinking_only_fails_clearly(monkeypatch):
    def handler(req):
        return httpx.Response(200, json={"message": {"content": "", "thinking": "internal reasoning"}})
    mock_http(monkeypatch, handler)
    monkeypatch.setattr(main, "AI_PROVIDER", "ollama")
    try:
        asyncio.run(main.call_chat("system", "question"))
        assert False, "Expected error for absent final answer"
    except Exception as exc:
        assert getattr(exc, "status_code", None) == 502
        assert "no final answer" in getattr(exc, "detail", "")
        assert "internal reasoning" not in getattr(exc, "detail", "")


def test_hosted_provider_still_uses_openai_compatible_api(monkeypatch):
    def handler(req):
        assert str(req.url) == "https://api.test.example/v1/chat/completions"
        assert req.headers.get("authorization") == "Bearer test-key"
        return httpx.Response(200, json={"choices": [{"message": {"content": "cloud reply"}}]})
    mock_http(monkeypatch, handler)
    monkeypatch.setattr(main, "AI_PROVIDER", "legacy")
    monkeypatch.setattr(main, "API_BASE", "https://api.test.example/v1")
    monkeypatch.setattr(main, "API_KEY", "test-key")
    monkeypatch.setattr(main, "MODEL", "test-model")
    assert asyncio.run(main.call_chat("system", "user")) == "cloud reply"


def test_embedding_when_ollama_not_running_says_so(monkeypatch):
    def handler(req):
        raise httpx.ConnectError("connection refused", request=req)
    mock_http(monkeypatch, handler)
    monkeypatch.setattr(main, "AI_PROVIDER", "ollama")
    monkeypatch.setattr(main, "OLLAMA_EMBED_MODEL", "nomic-embed-text")
    try:
        asyncio.run(main.embed("some text"))
        assert False, "Expected HTTPException"
    except Exception as exc:
        assert getattr(exc, "status_code", None) == 502
        assert "chưa chạy" in exc.detail and "ollama serve" in exc.detail


def test_embedding_missing_model_names_pull_command(monkeypatch):
    def handler(req):
        return httpx.Response(404, json={"error": "model not found"})
    mock_http(monkeypatch, handler)
    monkeypatch.setattr(main, "AI_PROVIDER", "ollama")
    monkeypatch.setattr(main, "OLLAMA_EMBED_MODEL", "nomic-embed-text")
    try:
        asyncio.run(main.embed("some text"))
        assert False, "Expected HTTPException"
    except Exception as exc:
        assert "ollama pull nomic-embed-text" in exc.detail


def test_chat_when_ollama_not_running_says_so(monkeypatch):
    def handler(req):
        raise httpx.ConnectError("connection refused", request=req)
    mock_http(monkeypatch, handler)
    monkeypatch.setattr(main, "AI_PROVIDER", "ollama")
    try:
        asyncio.run(main.call_chat("system", "hello"))
        assert False, "Expected HTTPException"
    except Exception as exc:
        assert getattr(exc, "status_code", None) == 502
        assert "chưa chạy" in exc.detail


def test_health_reports_ollama_reachability(monkeypatch):
    original = httpx.Client
    def handler(req):
        assert str(req.url) == "http://127.0.0.1:11434/api/tags"
        return httpx.Response(200, json={"models": [{"name": "qwen2.5-coder:3b"}, {"name": "nomic-embed-text:latest"}]})
    monkeypatch.setattr(main.httpx, "Client", lambda *a, **kw: original(*a, transport=httpx.MockTransport(handler), **kw))
    monkeypatch.setattr(main, "AI_PROVIDER", "ollama")
    monkeypatch.setattr(main, "OLLAMA_MODEL", "qwen2.5-coder:3b")
    monkeypatch.setattr(main, "OLLAMA_EMBED_MODEL", "nomic-embed-text")
    h = main.health()
    assert h["ollama_running"] is True and h["ollama_missing_models"] == []

    def down(req):
        raise httpx.ConnectError("refused", request=req)
    monkeypatch.setattr(main.httpx, "Client", lambda *a, **kw: original(*a, transport=httpx.MockTransport(down), **kw))
    assert main.health()["ollama_running"] is False


# ---------- RAG completeness: duplicate uploads and document scope ----------
def _fake_embed(monkeypatch):
    async def fake(text):
        return main.hashed_vector(text), "hash_lexical"
    monkeypatch.setattr(main, "embed", fake)


def test_upload_same_content_is_not_indexed_twice(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    monkeypatch.setattr(main, "DATA_DIR", tmp_path)
    _fake_embed(monkeypatch)
    client = TestClient(main.app)
    headers = {"X-Internal-Key": main.INTERNAL_KEY}
    body = "Hệ thống cho phép khách hàng hủy đơn trong 30 phút.".encode("utf-8")
    first = client.post("/rag/upload", headers=headers, data={"project_id": "5"},
                        files={"file": ("spec.txt", body, "text/plain")}).json()
    second = client.post("/rag/upload", headers=headers, data={"project_id": "5"},
                         files={"file": ("spec-copy.txt", body, "text/plain")}).json()
    assert first["already_indexed"] is False
    assert second["already_indexed"] is True
    assert second["document_id"] == first["document_id"]
    assert len({i["document_id"] for i in main.read_index(5)}) == 1
    other = client.post("/rag/upload", headers=headers, data={"project_id": "6"},
                        files={"file": ("spec.txt", body, "text/plain")}).json()
    assert other["already_indexed"] is False  # projects stay isolated


def test_chat_can_be_limited_to_selected_documents(monkeypatch, tmp_path):
    monkeypatch.setattr(main, "DATA_DIR", tmp_path)
    _fake_embed(monkeypatch)
    async def no_llm(system, user):
        return None
    monkeypatch.setattr(main, "call_chat", no_llm)
    main.save_index(3, [
        {"document_id": "a", "filename": "a.txt", "page": None, "chunk": 1, "text": "hủy đơn hàng trong 30 phút",
         "vector": main.hashed_vector("hủy đơn hàng trong 30 phút"), "mode": "hash_lexical"},
        {"document_id": "b", "filename": "b.txt", "page": None, "chunk": 1, "text": "hủy đơn hàng sau khi giao",
         "vector": main.hashed_vector("hủy đơn hàng sau khi giao"), "mode": "hash_lexical"},
    ])
    scoped = asyncio.run(main.rag_chat(main.Question(project_id=3, question="hủy đơn hàng", document_ids=["b"])))
    assert {s["document"] for s in scoped["sources"]} == {"b.txt"}
    assert scoped["sources"][0]["documentId"] == "b"
    everything = asyncio.run(main.rag_chat(main.Question(project_id=3, question="hủy đơn hàng")))
    assert {s["document"] for s in everything["sources"]} == {"a.txt", "b.txt"}
    missing = asyncio.run(main.rag_chat(main.Question(project_id=3, question="hủy đơn", document_ids=["zzz"])))
    assert missing["mode"] == "no_documents" and missing["sources"] == []
