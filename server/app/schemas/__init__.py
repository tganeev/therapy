"""Pydantic-схемы API (контракт: docs/web-api-contract.md)."""

from app.schemas.auth import LoginRequest, TokenResponse
from app.schemas.patient import (
    PatientDetailOut,
    PatientOut,
    PatientOverviewOut,
    PatientTotals,
    ProgramExerciseOut,
    TrainingProgramOut,
)
from app.schemas.session import (
    RepEvent,
    SessionCreate,
    SessionDetailOut,
    SessionOut,
    SessionSummary,
    TechniqueEvent,
)

__all__ = [
    "LoginRequest",
    "PatientDetailOut",
    "PatientOut",
    "PatientOverviewOut",
    "PatientTotals",
    "ProgramExerciseOut",
    "RepEvent",
    "SessionCreate",
    "SessionDetailOut",
    "SessionOut",
    "SessionSummary",
    "TechniqueEvent",
    "TokenResponse",
    "TrainingProgramOut",
]
