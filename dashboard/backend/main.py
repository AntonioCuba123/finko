from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from config import settings
from api.indicators import router as indicators_router
from api.forecasts import router as forecasts_router
from api.news import router as news_router
from ws.stream import router as ws_router
from ws.manager import manager
from services.data_loader import data_loader
from services.news import news_service
from services.poller import poller
from models.schemas import HealthResponse, IndicatorData


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    print("[Startup] Loading indicators metadata...")
    data_loader.load_indicators_meta()
    print(f"[Startup] Loaded {data_loader.indicators_count} indicators")

    print("[Startup] Pre-loading indicator data...")
    data_loader.load_all_indicators()
    print("[Startup] Data loaded")

    print("[Startup] Starting external poller...")
    poller.register_callback(on_indicator_update)
    await poller.start()

    yield

    # Shutdown
    print("[Shutdown] Stopping poller...")
    await poller.stop()
    await news_service.close()


async def on_indicator_update(indicator_id: str, indicator_data: IndicatorData):
    """Callback when poller detects new data"""
    try:
        await manager.send_update(indicator_data)
    except Exception as e:
        print(f"[Callback] Error sending update for {indicator_id}: {e}")


app = FastAPI(
    title="Sinapsis Terminal API",
    description="Bloomberg-style financial dashboard backend",
    version="0.1.0",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routers
app.include_router(indicators_router)
app.include_router(forecasts_router)
app.include_router(news_router)
app.include_router(ws_router)


@app.get("/health", response_model=HealthResponse)
async def health_check():
    return HealthResponse(
        status="ok",
        connections=manager.get_connection_count(),
        indicators_loaded=data_loader.loaded_count,
    )


@app.get("/")
async def root():
    return {
        "name": "Sinapsis Terminal API",
        "version": "0.1.0",
        "docs": "/docs",
        "ws": "/ws/stream",
    }


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error", "type": type(exc).__name__},
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.host,
        port=settings.port,
        reload=settings.reload,
    )