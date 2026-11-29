from pydantic import BaseModel, Field


class AppSettingsOut(BaseModel):
    only_current_date: bool = Field(
        default=True,
        description="Разрешить выполнять упражнения только за текущую дату.",
    )


class AppSettingsIn(BaseModel):
    only_current_date: bool
