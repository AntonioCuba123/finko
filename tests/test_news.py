import asyncio
import sys
from pathlib import Path

import httpx
import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1] / "dashboard" / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from models.schemas import NewsTopic  # noqa: E402
from services.news import NewsProviderError, NewsService  # noqa: E402


def test_news_normalizes_articles_and_reuses_topic_cache():
    calls = []

    async def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return httpx.Response(
            200,
            request=request,
            json={
                "articles": [
                    {
                        "title": "  Cobre &amp; minería  ",
                        "url": "https://example.com/story?utm_source=test#headline",
                        "domain": "example.com",
                        "seendate": "20261201T150000Z",
                    },
                    {
                        "title": "Cobre y minería",
                        "url": "https://example.com/story?utm_campaign=another",
                        "domain": "example.com",
                        "seendate": "20261201T140000Z",
                    },
                    {
                        "title": "Unsafe link",
                        "url": "javascript:alert(1)",
                        "domain": "example.com",
                    },
                    {
                        "title": "Global football tournament begins",
                        "url": "https://example.com/sports",
                        "domain": "example.com",
                    },
                ]
            },
        )

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    service = NewsService(client=client)

    async def run():
        try:
            first = await service.get_news(NewsTopic.INDUSTRIAL_METALS)
            second = await service.get_news(NewsTopic.INDUSTRIAL_METALS)
        finally:
            await client.aclose()
        return first, second

    first, second = asyncio.run(run())

    assert len(calls) == 1
    assert len(first.articles) == 1
    assert first.articles[0].title == "Cobre & minería"
    assert first.articles[0].url == "https://example.com/story"
    assert first.articles[0].published_at is not None
    assert second.fetched_at == first.fetched_at
    assert not first.stale


def test_news_keywords_match_whole_words_only():
    records = [
        {"title": "Talks continue in Latin America", "url": "https://example.com/a"},
        {"title": "New party leadership announced", "url": "https://example.com/b"},
        {"title": "Tin prices climb on supply fears", "url": "https://example.com/c"},
        {"title": "Precio del estaño sube", "url": "https://example.com/d"},
    ]

    articles = NewsService._normalize_articles(records, NewsTopic.INDUSTRIAL_METALS)

    assert [article.url for article in articles] == [
        "https://example.com/c",
        "https://example.com/d",
    ]


def test_news_markets_query_quotes_exchange_rate():
    from services.news import GROUP_QUERIES, TOPIC_GROUP

    assert '"exchange rate"' in GROUP_QUERIES[TOPIC_GROUP[NewsTopic.MARKETS]]


def test_every_topic_belongs_to_a_query_group():
    from services.news import GROUP_QUERIES, TOPIC_GROUP

    assert set(TOPIC_GROUP) == set(NewsTopic)
    assert set(TOPIC_GROUP.values()) == set(GROUP_QUERIES)


def test_topics_sharing_a_group_make_a_single_request():
    calls = []

    async def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return httpx.Response(
            200,
            request=request,
            json={
                "articles": [
                    {"title": "Copper price rises", "url": "https://example.com/copper"},
                    {"title": "Gold hits record", "url": "https://example.com/gold"},
                    {"title": "Coffee exports grow", "url": "https://example.com/coffee"},
                ]
            },
        )

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    service = NewsService(client=client)

    async def run():
        try:
            return [
                await service.get_news(NewsTopic.INDUSTRIAL_METALS),
                await service.get_news(NewsTopic.PRECIOUS_METALS),
                await service.get_news(NewsTopic.ENERGY),
                await service.get_news(NewsTopic.AGRICULTURE_FISHING),
            ]
        finally:
            await client.aclose()

    metals, precious, energy, agri = asyncio.run(run())

    assert len(calls) == 1
    assert [a.url for a in metals.articles] == ["https://example.com/copper"]
    assert [a.url for a in precious.articles] == ["https://example.com/gold"]
    assert energy.articles == []
    assert [a.url for a in agri.articles] == ["https://example.com/coffee"]


def test_disk_cache_survives_a_restart(tmp_path):
    calls = []
    cache_path = tmp_path / "news.json"

    async def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return httpx.Response(
            200,
            request=request,
            json={"articles": [{"title": "Tin price climbs", "url": "https://example.com/tin"}]},
        )

    async def run():
        client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        try:
            first = await NewsService(client=client, cache_path=cache_path).get_news(
                NewsTopic.INDUSTRIAL_METALS
            )
            # A new instance, as after a backend restart, reads the file instead of GDELT.
            second = await NewsService(client=client, cache_path=cache_path).get_news(
                NewsTopic.INDUSTRIAL_METALS
            )
        finally:
            await client.aclose()
        return first, second

    first, second = asyncio.run(run())

    assert len(calls) == 1
    assert cache_path.exists()
    assert second.fetched_at == first.fetched_at
    assert [a.url for a in second.articles] == ["https://example.com/tin"]


def test_rate_limit_block_survives_a_restart(tmp_path):
    calls = []
    cache_path = tmp_path / "news.json"

    async def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return httpx.Response(429, request=request, headers={"Retry-After": "600"})

    async def run():
        client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        try:
            with pytest.raises(NewsProviderError, match="HTTP 429"):
                await NewsService(client=client, cache_path=cache_path).get_news(NewsTopic.PERU)
            with pytest.raises(NewsProviderError, match="limitando"):
                await NewsService(client=client, cache_path=cache_path).get_news(NewsTopic.ENERGY)
        finally:
            await client.aclose()

    asyncio.run(run())
    assert len(calls) == 1


def test_consecutive_requests_are_spaced(monkeypatch):
    import services.news as news

    sleeps = []

    async def fake_sleep(seconds):
        sleeps.append(seconds)

    monkeypatch.setattr(news.asyncio, "sleep", fake_sleep)

    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, request=request, json={"articles": []})

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    service = NewsService(client=client, min_request_interval=6.0)

    async def run():
        try:
            await service.get_news(NewsTopic.PERU)
            await service.get_news(NewsTopic.ENERGY)
        finally:
            await client.aclose()

    asyncio.run(run())
    assert len(sleeps) == 1
    assert 0 < sleeps[0] <= 6.0


def test_news_returns_stale_cache_when_provider_fails():
    calls = []

    async def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if len(calls) == 1:
            return httpx.Response(200, request=request, json={"articles": []})
        return httpx.Response(429, request=request)

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    service = NewsService(client=client, cache_ttl_seconds=0)

    async def run():
        try:
            fresh = await service.get_news(NewsTopic.MARKETS)
            stale = await service.get_news(NewsTopic.MARKETS)
        finally:
            await client.aclose()
        return fresh, stale

    fresh, stale = asyncio.run(run())

    assert len(calls) == 2
    assert not fresh.stale
    assert stale.stale
    assert stale.fetched_at == fresh.fetched_at


def test_news_raises_when_provider_fails_without_cached_data():
    async def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, request=request)

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    service = NewsService(client=client)

    async def run():
        try:
            with pytest.raises(NewsProviderError, match="HTTP 503"):
                await service.get_news(NewsTopic.ENERGY)
        finally:
            await client.aclose()

    asyncio.run(run())


def test_news_honors_provider_retry_after_across_topics():
    calls = []

    async def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return httpx.Response(
            429,
            request=request,
            headers={"Retry-After": "120"},
        )

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    service = NewsService(client=client)

    async def run():
        try:
            with pytest.raises(NewsProviderError, match="HTTP 429"):
                await service.get_news(NewsTopic.PERU)
            with pytest.raises(NewsProviderError, match="limitando"):
                await service.get_news(NewsTopic.MARKETS)
        finally:
            await client.aclose()

    asyncio.run(run())
    assert len(calls) == 1
