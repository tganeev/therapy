from typing import Any

from sqlalchemy.orm import Session as DbSession

from app.models.app_setting import AppSetting

ONLY_CURRENT_DATE_KEY = "only_current_date"


def _get_setting(db: DbSession, key: str, default: Any) -> Any:
    row = db.get(AppSetting, key)
    if row is None:
        return default
    return row.value


def _set_setting(db: DbSession, key: str, value: Any) -> None:
    row = db.get(AppSetting, key)
    if row is None:
        row = AppSetting(key=key, value=value)
        db.add(row)
    else:
        row.value = value
    db.commit()


def get_only_current_date(db: DbSession) -> bool:
    value = _get_setting(db, ONLY_CURRENT_DATE_KEY, True)
    return bool(value)


def set_only_current_date(db: DbSession, value: bool) -> bool:
    _set_setting(db, ONLY_CURRENT_DATE_KEY, value)
    return bool(value)
