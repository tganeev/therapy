"""Конфигурация приложения из переменных окружения (и файла .env)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Настройки приложения.

    Значения читаются из переменных окружения; локально можно использовать
    файл `.env` в корне репозитория (шаблон — `.env.example`).
    """

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # База данных (SQLAlchemy URL; в Docker Compose хост — `db`)
    database_url: str = "postgresql+psycopg://lfk:lfk@localhost:5432/lfk"

    # JWT
    jwt_secret: str = "dev-secret-change-me"
    jwt_algorithm: str = "HS256"
    jwt_expires_minutes: int = 60 * 24 * 7  # 7 дней

    # CORS: источники веб-клиентов через запятую
    cors_origins: str = "http://localhost:5173,http://localhost:8080"

    # Логирование
    log_level: str = "INFO"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    """Кэшированный экземпляр настроек (singleton на процесс)."""
    return Settings()
