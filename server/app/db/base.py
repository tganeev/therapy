"""Базовый класс ORM-моделей (SQLAlchemy 2.x)."""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """База для всех моделей. Alembic видит метаданные через `Base.metadata`."""
