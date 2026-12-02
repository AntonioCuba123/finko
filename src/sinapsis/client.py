"""Cliente HTTP con reintentos y registro de la respuesta cruda."""

from __future__ import annotations

import json
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Mapping

import requests

from .config import request_timeout, user_agent

RETRY_STATUS = {429, 500, 502, 503, 504}


class HttpError(RuntimeError):
    """Fallo de red o respuesta inesperada que impide continuar."""


@dataclass(frozen=True)
class HttpResponse:
    url: str
    status: int
    headers: Mapping[str, str] = field(default_factory=dict)
    body: bytes = b""
    elapsed_ms: int = 0
    fetched_at: str = ""

    @property
    def text(self) -> str:
        encoding = "utf-8"
        content_type = self.headers.get("Content-Type", "")
        if "charset=" in content_type:
            encoding = content_type.split("charset=")[-1].split(";")[0].strip() or "utf-8"
        try:
            return self.body.decode(encoding, errors="replace")
        except LookupError:
            return self.body.decode("utf-8", errors="replace")

    def json(self) -> Any:
        return json.loads(self.text)


class Client:
    """Envoltorio de requests.Session con reintentos acotados y metadatos."""

    def __init__(
        self,
        *,
        timeout: float | None = None,
        retries: int = 2,
        backoff: float = 1.0,
        agent: str | None = None,
    ) -> None:
        self.timeout = timeout if timeout is not None else request_timeout()
        self.retries = retries
        self.backoff = backoff
        self.session = requests.Session()
        self.session.headers.update({"User-Agent": agent or user_agent()})

    def __enter__(self) -> "Client":
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    def close(self) -> None:
        self.session.close()

    def get(
        self,
        url: str,
        *,
        params: Mapping[str, Any] | None = None,
        headers: Mapping[str, str] | None = None,
        timeout: float | None = None,
    ) -> HttpResponse:
        return self.request("GET", url, params=params, headers=headers, timeout=timeout)

    def request(
        self,
        method: str,
        url: str,
        *,
        params: Mapping[str, Any] | None = None,
        headers: Mapping[str, str] | None = None,
        json_body: Any = None,
        timeout: float | None = None,
    ) -> HttpResponse:
        last_error: str | None = None

        for attempt in range(self.retries + 1):
            started = time.perf_counter()
            try:
                response = self.session.request(
                    method,
                    url,
                    params=dict(params) if params else None,
                    json=json_body,
                    headers=dict(headers) if headers else None,
                    timeout=timeout or self.timeout,
                    allow_redirects=True,
                )
            except requests.RequestException as exc:
                last_error = f"{type(exc).__name__}: {exc}"
                if attempt < self.retries:
                    time.sleep(self.backoff * (attempt + 1))
                    continue
                raise HttpError(f"No se pudo consultar {url}: {last_error}") from exc

            elapsed_ms = int((time.perf_counter() - started) * 1000)
            result = HttpResponse(
                url=response.url,
                status=response.status_code,
                headers=dict(response.headers),
                body=response.content,
                elapsed_ms=elapsed_ms,
                fetched_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
            )

            if response.status_code in RETRY_STATUS and attempt < self.retries:
                last_error = f"HTTP {response.status_code}"
                time.sleep(self.backoff * (attempt + 1))
                continue

            return result

        raise HttpError(f"No se pudo consultar {url}: {last_error}")
