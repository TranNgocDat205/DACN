"""Broken or truncated JSON from small local models must not turn into HTTP 502.

Run with: cd ai-service && python -m pytest tests/test_llm_json_robust.py -q
"""
import asyncio
import json
import os
import sys
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.pop('AI_API_KEY', None)
import main  # noqa: E402

client = TestClient(main.app)
headers = {'X-Internal-Key': main.INTERNAL_KEY}
REQS = {'requirements': [
    {'id': 1, 'title': 'Đăng nhập', 'description': 'Dùng email và mật khẩu'},
    {'id': 2, 'title': 'Đăng nhập', 'description': 'Dùng email và mật khẩu'},
    {'id': 3, 'title': 'Đăng ký', 'description': 'Tạo tài khoản bằng số điện thoại'},
]}


def test_parse_ignores_think_block_fences_and_trailing_prose():
    text = ('<think>so sánh {1} với {2}</think>\n```json\n{"findings": []}\n```\n'
            'Ghi chú: không có {xung đột}.')
    assert main.parse_llm_json(text) == {"findings": []}


def test_parse_accepts_trailing_commas():
    assert main.parse_llm_json('{"findings": [{"firstId": 1, "secondId": 2,},],}')["findings"][0]["secondId"] == 2


def test_parse_still_rejects_non_json():
    for bad in ('Không có xung đột nào.', '{"findings": [', ''):
        try:
            main.parse_llm_json(bad)
            assert False, bad
        except ValueError:
            pass


def test_salvage_keeps_complete_items_of_truncated_answer():
    truncated = ('{"findings":[{"firstId":1,"secondId":2,"kind":"DUPLICATE","evidence":"giống"},'
                 '{"firstId":1,"secondId":3,"kind":"CONTRA')
    items = main.salvage_json_objects(truncated, ('firstId', 'secondId'))
    assert [(x['firstId'], x['secondId']) for x in items] == [(1, 2)]


def _fake_chat(answer):
    async def fake(*_a, **_kw):
        return answer
    return fake


def test_conflict_scan_truncated_answer_returns_partial(monkeypatch):
    monkeypatch.setattr(main, 'call_chat', _fake_chat(
        '{"findings":[{"firstId":1,"secondId":2,"kind":"DUPLICATE","severity":"MEDIUM",'
        '"evidence":"Trùng tiêu đề"},{"firstId":2,"secondId":3,"kind":"CONTRADICTION","evid'))
    r = client.post('/ai/requirements/conflicts', json=REQS, headers=headers)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body['mode'] == 'llm_partial'          # not "llm": backend must not mark others STALE
    assert [(f['firstId'], f['secondId']) for f in body['findings']] == [(1, 2)]
    assert 'quét lại' in body['warning']


def test_conflict_scan_garbage_answer_falls_back_to_exact_duplicates(monkeypatch):
    monkeypatch.setattr(main, 'call_chat', _fake_chat('Xin lỗi, tôi không thể trả lời bằng JSON.'))
    r = client.post('/ai/requirements/conflicts', json=REQS, headers=headers)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body['mode'] == 'rule_based_fallback'
    assert [(f['firstId'], f['secondId'], f['kind']) for f in body['findings']] == [(1, 2, 'DUPLICATE')]
    assert 'JSON không hợp lệ' in body['warning']


def test_conflict_scan_valid_answer_is_unchanged(monkeypatch):
    monkeypatch.setattr(main, 'call_chat', _fake_chat(
        '{"findings":[{"firstId":1,"secondId":3,"kind":"CONTRADICTION","severity":"HIGH"}]}'))
    body = client.post('/ai/requirements/conflicts', json=REQS, headers=headers).json()
    assert body['mode'] == 'llm' and body['findings'][0]['kind'] == 'CONTRADICTION'


def test_impact_garbage_answer_falls_back(monkeypatch):
    monkeypatch.setattr(main, 'call_chat', _fake_chat('không phải JSON'))
    r = client.post('/ai/requirements/impact', json={
        'before': {'title': 'Login', 'description': 'Password'},
        'after': {'title': 'Login', 'description': 'Password + OTP'},
        'linkedStories': [], 'linkedTasks': []}, headers=headers)
    assert r.status_code == 200, r.text
    assert r.json()['mode'] == 'rule_based_fallback'
    assert r.json()['changeType'] == 'CHANGED'


def test_ollama_json_grammar_and_context_on_by_default(monkeypatch):
    seen = {}

    def handler(req):
        seen.update(json.loads(req.content))
        return httpx.Response(200, json={"message": {"content": '{"findings":[]}'}})
    original = httpx.AsyncClient
    monkeypatch.setattr(main.httpx, "AsyncClient",
                        lambda *a, **kw: original(*a, transport=httpx.MockTransport(handler), **kw))
    monkeypatch.setattr(main, "AI_PROVIDER", "ollama")
    monkeypatch.setattr(main, "FORCE_JSON_FORMAT", False)     # the old switch alone no longer decides
    asyncio.run(main.call_chat("system", "question", True))
    assert seen["format"] == "json"
    assert seen["options"]["num_ctx"] == main.OLLAMA_NUM_CTX >= 2048
    seen.clear()
    asyncio.run(main.call_chat("system", "question", False))  # free text answers stay unconstrained
    assert "format" not in seen


def test_ollama_json_grammar_can_be_disabled(monkeypatch):
    seen = {}

    def handler(req):
        seen.update(json.loads(req.content))
        return httpx.Response(200, json={"message": {"content": '{}'}})
    original = httpx.AsyncClient
    monkeypatch.setattr(main.httpx, "AsyncClient",
                        lambda *a, **kw: original(*a, transport=httpx.MockTransport(handler), **kw))
    monkeypatch.setattr(main, "AI_PROVIDER", "ollama")
    monkeypatch.setattr(main, "FORCE_JSON_FORMAT", False)
    monkeypatch.setattr(main, "OLLAMA_JSON_FORMAT", False)
    asyncio.run(main.call_chat("system", "question", True))
    assert "format" not in seen


def test_conflict_prompt_fits_local_context(monkeypatch):
    monkeypatch.setattr(main, "AI_PROVIDER", "ollama")
    reqs = [main.ConflictRequirement(id=i, title=f'Y{i}', description='x' * 5000) for i in range(1, 51)]
    items = main.conflict_prompt_items(reqs)
    assert sum(len(x['description']) for x in items) <= 12000 + 50 * 2
    assert all(x['description'].endswith('…') for x in items)
    short = main.conflict_prompt_items([main.ConflictRequirement(id=1, title='A', description='ngắn')])
    assert short[0]['description'] == 'ngắn'
