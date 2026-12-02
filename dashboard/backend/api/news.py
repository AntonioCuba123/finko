from fastapi import APIRouter, HTTPException, Query

from models.schemas import NewsResponse, NewsTopic
from services.news import NewsProviderError, news_service

router = APIRouter(prefix="/api/news", tags=["news"])


@router.get("", response_model=NewsResponse)
async def list_news(
    topic: NewsTopic = Query(default=NewsTopic.PERU),
):
    """Return recent news for a fixed dashboard topic."""
    try:
        return await news_service.get_news(topic)
    except NewsProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
