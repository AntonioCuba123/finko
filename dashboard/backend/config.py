from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field
from typing import List
from pathlib import Path
import os


# Directorio del backend: las rutas relativas del .env se resuelven contra el,
# no contra el cwd, para que el servidor funcione desde cualquier directorio.
BACKEND_DIR = Path(__file__).resolve().parent


def _resolve_dir(value: str) -> Path:
    path = Path(value)
    return path if path.is_absolute() else (BACKEND_DIR / path).resolve()


class Settings(BaseSettings):
    # Server
    host: str = "0.0.0.0"
    port: int = 8000
    reload: bool = True

    # Data paths
    data_dir: str = Field(default_factory=lambda: os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "data"))
    registry_dir: str = Field(default_factory=lambda: os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "registry"))

    # Polling intervals (seconds)
    poll_interval_diaria: int = 300
    poll_interval_mensual: int = 1800
    poll_interval_anual: int = 3600
    poll_interval_irregular: int = 900

    # WebSocket
    ws_heartbeat_interval: int = 30
    ws_max_connections: int = 100

    # CORS
    cors_origins: List[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]

    # Rastro (ADR-0027): indicators are read from its Neon database first.
    # RASTRO_DATABASE_URL wins; otherwise the URL is taken from Rastro's MCP .env
    # and pointed at the macro database, so no credential is copied here.
    rastro_enabled: bool = True
    rastro_database_url: str = ""
    rastro_env_file: str = str(Path.home() / "rastro" / "rastro-appsperu" / "mcp-server" / ".env")

    # External API timeouts
    request_timeout: int = 30
    max_retries: int = 3

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    @property
    def data_path(self) -> Path:
        return _resolve_dir(self.data_dir)

    @property
    def registry_path(self) -> Path:
        return _resolve_dir(self.registry_dir)


settings = Settings()