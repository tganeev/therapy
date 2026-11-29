"""ORM-модели.

Все модели импортируются здесь, чтобы Alembic видел полный metadata
(`alembic/env.py` импортирует этот пакет).
"""

from app.models.app_setting import AppSetting
from app.models.chat import ChatMessage
from app.models.planning import (
    PlannedSession,
    PlannedSessionExercise,
    ProgramAssignment,
    SessionTemplate,
    SessionTemplateExercise,
)
from app.models.program import Program, ProgramExercise
from app.models.session import Session
from app.models.user import User

__all__ = [
    "AppSetting",
    "ChatMessage",
    "PlannedSession",
    "PlannedSessionExercise",
    "Program",
    "ProgramAssignment",
    "ProgramExercise",
    "Session",
    "SessionTemplate",
    "SessionTemplateExercise",
    "User",
]
