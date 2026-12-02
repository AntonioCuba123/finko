"""Una prueba que falla se repite una vez antes de dar el resultado."""

from __future__ import annotations

from sinapsis.client import HttpError, HttpResponse
from sinapsis.config import Paths
from sinapsis.smoke import probe_source

from test_registry import valid_source

URL = "https://api.example.test/ping"


class SequenceClient:
    """Answers each request with the next item of a list."""

    def __init__(self, answers):
        self.answers = list(answers)
        self.calls = 0

    def request(self, method, url, **_):
        self.calls += 1
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return HttpResponse(url=url, status=answer, headers={"Content-Type": "application/json"}, body=b"{}", elapsed_ms=120)


def _probe(tmp_path, client):
    pauses = []
    source = valid_source(id="api", probe={"url": URL, "expect": [200]})
    outcome = probe_source(source, client, Paths(tmp_path), identifier="t", save_evidence=False, sleep=pauses.append)
    return outcome, pauses


def test_failed_probe_is_retried_once_and_can_recover(tmp_path):
    client = SequenceClient([503, 200])
    outcome, pauses = _probe(tmp_path, client)
    assert outcome.ok and outcome.attempts == 2 and client.calls == 2
    assert len(pauses) == 1
    assert outcome.error == ""


def test_ok_probe_is_not_retried(tmp_path):
    client = SequenceClient([200])
    outcome, pauses = _probe(tmp_path, client)
    assert outcome.ok and outcome.attempts == 1 and pauses == []


def test_two_failures_keep_the_error_and_no_fake_latency(tmp_path):
    client = SequenceClient([HttpError("timeout"), HttpError("timeout")])
    outcome, _ = _probe(tmp_path, client)
    assert not outcome.ok and outcome.attempts == 2
    assert outcome.elapsed_ms is None  # sin respuesta no hay latencia, no un 0
    assert "timeout" in outcome.error


def test_unexpected_status_explains_what_was_expected(tmp_path):
    client = SequenceClient([403, 403])
    outcome, _ = _probe(tmp_path, client)
    assert outcome.error == "HTTP 403, se esperaba [200]"
