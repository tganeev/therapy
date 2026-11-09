# Карта проекта «Виртуальный инструктор ЛФК»

**Дата:** 31.10.2026 · **Ветка:** `mft` · **Файлов:** 237 (без `.git`)

Монорепозиторий из четырёх контуров:

| Контур | Каталог | Стек |
|---|---|---|
| Веб-кабинет (врач + пациент) | `web/` | React 19, TypeScript, Vite, react-router 7, recharts |
| Backend API | `server/` | FastAPI, SQLAlchemy 2, PostgreSQL, Alembic |
| Android-клиент | `android-app/` | Kotlin, CameraX, MediaPipe Pose |
| ML-контур (эталон) | `tools/`, `fixtures/`, `exercises/`, `configs/`, `docs/algo-spec.md` | Python 3.9+ (stdlib) |

---

## 1. Полный инвентарь файлов


### Корень — 10

```
backend-handoff.md
docker-compose.yml
.dockerignore
.env.example
.gitignore
main.py
pyrightconfig.json
README.md
squat_count.py
virtual-lfk-work-plan.md
```

### docs — 3

```
algo-spec.md
developer-server-memo.md
web-api-contract.md
```

### configs — 1

```
configs/pipeline.json
```

### exercises — 4

```
exercises/exercise-config.schema.json
exercises/knee_flexion.json
exercises/shoulder_abduction.json
exercises/squat.json
```

### fixtures — 16

```
fixtures/knee_flexion/011_perfect_3reps.json
fixtures/knee_flexion/012_partial_3reps.json
fixtures/knee_flexion/013_tracking_dropout.json
fixtures/knee_flexion/014_noisy_3reps.json
fixtures/shoulder_abduction/101_perfect_3reps.json
fixtures/shoulder_abduction/102_partial_3reps.json
fixtures/shoulder_abduction/103_torso_lean.json
fixtures/shoulder_abduction/104_tracking_dropout.json
fixtures/shoulder_abduction/105_noisy_3reps.json
fixtures/squat/001_perfect_3reps.json
fixtures/squat/002_shallow_3reps.json
fixtures/squat/003_torso_tilt.json
fixtures/squat/004_tracking_dropout.json
fixtures/squat/005_noisy_3reps.json
fixtures/squat/006_frontal_valgus.json
fixtures/squat/900_real_2reps_20260917_2235.json
```

### tools — 4

```
tools/gen_demo_data.py
tools/gen_fixtures.py
tools/live_check.py
tools/reference_engine.py
```

### tests — 1

```
tests/test_reference_engine.py
```

### .github — 1

```
.github/workflows/ci.yml
```

### server/ (корень) — 8

```
server/alembic.ini
server/docker-entrypoint.sh
server/Dockerfile
server/.dockerignore
server/pyproject.toml
server/README.md
server/requirements-dev.txt
server/requirements.txt
```

### server/app — 28

```
server/app/api/deps.py
server/app/api/__init__.py
server/app/api/v1/auth.py
server/app/api/v1/doctor.py
server/app/api/v1/health.py
server/app/api/v1/__init__.py
server/app/api/v1/sessions.py
server/app/core/config.py
server/app/core/__init__.py
server/app/core/security.py
server/app/db/base.py
server/app/db/__init__.py
server/app/db/session.py
server/app/__init__.py
server/app/main.py
server/app/models/__init__.py
server/app/models/planning.py
server/app/models/program.py
server/app/models/session.py
server/app/models/user.py
server/app/schemas/auth.py
server/app/schemas/__init__.py
server/app/schemas/patient.py
server/app/schemas/planning.py
server/app/schemas/session.py
server/app/services/cabinet.py
server/app/services/__init__.py
server/app/services/planning.py
```

### server/tests — 7

```
server/tests/conftest.py
server/tests/__init__.py
server/tests/test_auth.py
server/tests/test_doctor.py
server/tests/test_health.py
server/tests/test_program.py
server/tests/test_sessions.py
```

### server/alembic — 5

```
server/alembic/env.py
server/alembic/script.py.mako
server/alembic/versions/20260925_68958e124a58_initial_schema_users_programs_sessions.py
server/alembic/versions/20261018_e1b9a7c67ccd_planning_assignments_templates_planned_.py
server/alembic/versions/.gitkeep
```

### server/scripts — 2

```
server/scripts/__init__.py
server/scripts/seed_demo.py
```

### web/ (корень) — 6

```
web/index.html
web/package.json
web/package-lock.json
web/README.md
web/tsconfig.json
web/vite.config.ts
```

### web/public — 5

```
web/public/favicon.svg
web/public/icons/icon-192.png
web/public/icons/icon-512.png
web/public/icons/icon-maskable-512.png
web/public/manifest.webmanifest
```

### web/src (корень) — 3

```
web/src/App.tsx
web/src/main.tsx
web/src/styles.css
```

### web/src/api — 6

```
web/src/api/demo.test.ts
web/src/api/demo.ts
web/src/api/index.ts
web/src/api/live.test.ts
web/src/api/live.ts
web/src/api/types.ts
```

### web/src/auth — 1

```
web/src/auth/AuthContext.tsx
```

### web/src/components — 21

```
web/src/components/Accordion.tsx
web/src/components/AppShell.tsx
web/src/components/AttentionPanel.tsx
web/src/components/ErrorBoundary.tsx
web/src/components/ErrorList.tsx
web/src/components/ExerciseInfoModal.tsx
web/src/components/FeedbackForm.tsx
web/src/components/MiniTrendChart.tsx
web/src/components/MonthCalendar.tsx
web/src/components/PageTabs.tsx
web/src/components/PatientsTable.tsx
web/src/components/RepsByDayChart.tsx
web/src/components/RepsTable.tsx
web/src/components/RomBySessionChart.tsx
web/src/components/SessionsTable.tsx
web/src/components/Sidebar.tsx
web/src/components/TechniqueTimeline.tsx
web/src/components/tiles.tsx
web/src/components/ui.tsx
web/src/components/VerdictBanner.tsx
web/src/components/WorkoutCard.tsx
```

### web/src/data — 5

```
web/src/data/demo.json
web/src/data/exercise-details.ts
web/src/data/patient-accounts.test.ts
web/src/data/patient-accounts.ts
web/src/data/patients-extra.ts
```

### web/src/lib — 24

```
web/src/lib/aggregates.test.ts
web/src/lib/aggregates.ts
web/src/lib/api-errors.test.ts
web/src/lib/api-errors.ts
web/src/lib/attention.test.ts
web/src/lib/attention.ts
web/src/lib/calendar.test.ts
web/src/lib/calendar.ts
web/src/lib/exercises.test.ts
web/src/lib/exercises.ts
web/src/lib/format.test.ts
web/src/lib/format.ts
web/src/lib/insights.test.ts
web/src/lib/insights.ts
web/src/lib/medical.test.ts
web/src/lib/medical.ts
web/src/lib/schedule.test.ts
web/src/lib/schedule.ts
web/src/lib/useAsync.ts
web/src/lib/useMedicalCards.test.ts
web/src/lib/useMedicalCards.ts
web/src/lib/useSchedule.ts
web/src/lib/workouts.test.ts
web/src/lib/workouts.ts
```

### web/src/pages — 21

```
web/src/pages/AboutPage.tsx
web/src/pages/DoctorCalendarPage.tsx
web/src/pages/LoginPage.tsx
web/src/pages/MedicalCardPage.tsx
web/src/pages/MessagesPage.tsx
web/src/pages/NotFoundPage.tsx
web/src/pages/PatientCalendarPage.tsx
web/src/pages/PatientDashboardPage.tsx
web/src/pages/PatientNewPage.tsx
web/src/pages/PatientPage.tsx
web/src/pages/PatientProgramPage.tsx
web/src/pages/PatientProgressPage.tsx
web/src/pages/PatientRunPage.tsx
web/src/pages/PatientsPage.tsx
web/src/pages/PatientWorkoutPage.tsx
web/src/pages/PatientWorkoutsPage.tsx
web/src/pages/RoleSelectPage.tsx
web/src/pages/SchedulePage.tsx
web/src/pages/SessionPage.tsx
web/src/pages/SettingsPage.tsx
web/src/pages/WorkoutDetailsPage.tsx
```

### web/forms (макеты, 33 PNG + index.html + README) — 35

```
web/forms/01-form-1-role-select.png
web/forms/02-form-2-doctor-login.png
web/forms/03-form-3-patient-login.png
web/forms/04b-form-4-patients-attention-filter.png
web/forms/04-form-4-patients-list.png
web/forms/05b-form-5-patient-created.png
web/forms/05-form-5-patient-new.png
web/forms/06b-form-6-patient-overview-no-sessions.png
web/forms/06c-form-6-patient-overview-no-program.png
web/forms/06-form-6-patient-overview.png
web/forms/07b-form-7-program-assign-full.png
web/forms/07c-form-7-program-empty.png
web/forms/07d-form-7-program-session-editor.png
web/forms/07-form-7-program-assign.png
web/forms/08b-form-8-medical-card-edit.png
web/forms/08-form-8-medical-card.png
web/forms/09-form-9-program-progress.png
web/forms/10-form-10-workout-details.png
web/forms/11b-patient-calendar.png
web/forms/11c-patient-workouts-list.png
web/forms/11-form-11-patient-dashboard.png
web/forms/12b-patient-session-details.png
web/forms/12-form-12-patient-workout.png
web/forms/13-form-13-workout-run.png
web/forms/14b-form-14-exercise-info-from-workout.png
web/forms/14-form-14-exercise-info.png
web/forms/15-session-details.png
web/forms/index.html
web/forms/README.md
web/forms/service-01-schedule.png
web/forms/service-02-calendar.png
web/forms/service-03-messages.png
web/forms/service-04-settings.png
web/forms/service-05-about.png
web/forms/service-06-not-found.png
```

### android-app — 20

```
android-app/app/build.gradle.kts
android-app/app/src/main/AndroidManifest.xml
android-app/app/src/main/java/com/rosalvak/posecounter/MainActivity.kt
android-app/app/src/main/java/com/rosalvak/posecounter/OverlayView.kt
android-app/app/src/main/java/com/rosalvak/posecounter/PoseLandmarkerHelper.kt
android-app/app/src/main/java/com/rosalvak/posecounter/RepCounters.kt
android-app/app/src/main/res/drawable/ic_launcher.xml
android-app/app/src/main/res/layout/activity_main.xml
android-app/app/src/main/res/values/strings.xml
android-app/app/src/main/res/values/themes.xml
android-app/app/src/test/java/com/rosalvak/posecounter/RepCountersTest.kt
android-app/build.gradle.kts
android-app/.gitignore
android-app/gradle.properties
android-app/gradlew
android-app/gradlew.bat
android-app/gradle/wrapper/gradle-wrapper.jar
android-app/gradle/wrapper/gradle-wrapper.properties
android-app/README.md
android-app/settings.gradle.kts
```

---

## 2. Ядро: только файлы, нужные для понимания и правок

> **Главное правило проекта:** контракт API живёт в трёх местах одновременно —
> `docs/web-api-contract.md` (описание), `web/src/api/types.ts` (типы фронта) и
> `server/app/schemas/*.py` (валидация бэка). Меняете API — правите все три и оба
> адаптера фронта (`live.ts`, `demo.ts`).

### 2.1 Обязательный минимум — 14 файлов

| Файл | Строк | Что даёт |
|---|---:|---|
| `README.md` | 91 | карта репозитория, 4 контура, команды запуска |
| `web/README.md` | 97 | экраны и роуты, demo/live, структура `src/` |
| `server/README.md` | 121 | эндпоинты, запуск, миграции, тесты |
| `docs/web-api-contract.md` | 171 | REST-контракт, коды ошибок, формат ответов |
| `web/src/api/types.ts` | 302 | доменные типы + интерфейс `CabinetApi` — главный файл фронта |
| `web/src/api/index.ts` | 21 | переключатель demo/live по `VITE_API_BASE` |
| `web/src/api/live.ts` | 131 | fetch-клиент, JWT, обработка 401, 501-заглушки |
| `web/src/App.tsx` | 145 | все роуты, разделение ролей врач/пациент |
| `web/src/auth/AuthContext.tsx` | 111 | токен, роль, `patient_id`, `useApi()`, разлогин по 401 |
| `server/app/main.py` | 45 | сборка FastAPI, CORS, подключение роутеров |
| `server/app/api/v1/doctor.py` | 197 | 5 эндпоинтов кабинета врача |
| `server/app/schemas/session.py` | 83 | формат `session_summary` (главный формат данных) |
| `server/app/models/session.py` | 37 | как сессия лежит в БД (JSONB) |
| `docker-compose.yml` | 48 | PostgreSQL + API, переменные окружения |

### 2.2 Backend: что читать и когда трогать

| Файл | Роль | Когда трогать |
|---|---|---|
| `server/app/main.py` | фабрика приложения, CORS, роутеры | новый роутер, настройки CORS |
| `server/app/core/config.py` | настройки из env (`DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGINS`) | новая переменная окружения |
| `server/app/core/security.py` | bcrypt-хеши, JWT HS256 (encode/decode) | авторизация, срок жизни токена |
| `server/app/db/session.py`, `server/app/db/base.py` | engine, `get_db`, `Base` | подключение к БД |
| `server/app/api/deps.py` | `get_db`, `get_current_user`, `require_doctor` | правила доступа, роли |
| `server/app/api/v1/auth.py` | `POST /api/v1/auth/login` | вход |
| `server/app/api/v1/health.py` | `GET /health` (+ проверка БД) | healthcheck |
| `server/app/api/v1/sessions.py` | `POST /api/v1/sessions`, `GET /doctor/sessions/{id}` | загрузка/чтение сессии |
| `server/app/api/v1/doctor.py` | пациенты (список/карточка/создание), программа (GET/PUT) | весь кабинет врача |
| `server/app/models/user.py` | `User` (роль doctor/patient, `program_id`) | аккаунты |
| `server/app/models/program.py` | `Program`, `ProgramExercise` — старая модель программы (пишется только сидом) | новую логику вести в `planning.py` |
| `server/app/models/planning.py` | `ProgramAssignment`, `SessionTemplate`, `PlannedSession`, `PlannedSessionExercise` | актуальное планирование |
| `server/app/models/session.py` | `Session` (summary/reps/technique в JSONB) | формат хранения факта |
| `server/app/models/__init__.py` | регистрация всех моделей для Alembic | новая модель |
| `server/app/schemas/auth.py`, `patient.py`, `session.py`, `planning.py` | Pydantic-контракт API | любое изменение API |
| `server/app/services/cabinet.py` | агрегаты кабинета — **зеркало** `web/src/lib/aggregates.ts` | любая метрика/итоги |
| `server/app/services/planning.py` | назначение программы, генерация пароля, план занятий | программа/расписание |
| `server/alembic/env.py` + `versions/*` | миграции | изменение схемы БД |
| `server/scripts/seed_demo.py` | демо-данные в PostgreSQL (через `tools/gen_demo_data.py`) | демо/сиды |
| `server/tests/conftest.py` + `test_*.py` | pytest + TestClient, отдельная БД `lfk_test` | проверка контракта |

### 2.3 Frontend: что читать и когда трогать

| Файл | Роль | Когда трогать |
|---|---|---|
| `web/src/main.tsx` | точка входа, монтирование | почти никогда |
| `web/src/App.tsx` | все роуты и guard-ы ролей | новый экран |
| `web/src/auth/AuthContext.tsx` | JWT/роль/`patient_id` в localStorage, `useApi()` | вход, права, разлогин |
| `web/src/api/types.ts` | домен + `CabinetApi` | новый метод/поле API |
| `web/src/api/index.ts` | `isDemoMode`, `apiFor(token)`, `loginApi` | переключение контуров |
| `web/src/api/live.ts` | реальные HTTP-вызовы | новый эндпоинт |
| `web/src/api/demo.ts` | in-memory демо-адаптер | новый метод в демо-режиме |
| `web/src/data/demo.json` | демо-датасет (5 652 строки, **генерируется**) | не править руками — `npm run gen:demo` |
| `web/src/data/patient-accounts.ts`, `patients-extra.ts`, `exercise-details.ts` | доп. сиды демо | демо-логины, медкарты, описания упражнений |
| `web/src/lib/aggregates.ts` | итоги, выполнение программы, ROM — **зеркало** `services/cabinet.py` | метрики |
| `web/src/lib/calendar.ts` | сетка месяца, add/remove/update, `renumberPlan` | календарь |
| `web/src/lib/workouts.ts` | «занятие» = план + факт (`planFromProgram`, `buildWorkouts`) | расписание/карточки тренировок |
| `web/src/lib/medical.ts`, `useMedicalCards.ts` | медкарта: валидация, нормализация | медкарта |
| `web/src/lib/exercises.ts` | импорт общих `exercises/*.json` | новое упражнение |
| `web/src/lib/schedule.ts`, `useSchedule.ts` | расписание | расписание |
| `web/src/lib/insights.ts`, `attention.ts` | инсайты и фильтр «требует внимания» | аналитика |
| `web/src/lib/format.ts`, `api-errors.ts`, `useAsync.ts` | даты/формат, тексты ошибок, загрузка данных | по мелочи |
| `web/src/components/AppShell.tsx`, `Sidebar.tsx`, `ui.tsx` | каркас, навигация, UI-кит | любой экран |
| `web/src/components/*Table.tsx`, `*Chart.tsx`, `MonthCalendar.tsx`, `ExerciseInfoModal.tsx` | таблицы/графики/календарь/модалка | соответствующий экран |
| `web/src/pages/*.tsx` | 21 экран (см. таблицу роутов в `web/README.md`) | правка конкретного экрана |
| `web/src/styles.css` | вся вёрстка (2 147 строк) | стили |
| `web/vite.config.ts`, `web/tsconfig.json` | alias `@`, vitest, `fs.allow: ['..']` | сборка |

Ключевые экраны: `PatientsPage`, `PatientPage`, `PatientProgramPage`,
`PatientProgressPage`, `WorkoutDetailsPage`, `SessionPage`, `MedicalCardPage` —
контур врача; `PatientDashboardPage`, `PatientWorkoutsPage`,
`PatientWorkoutPage`, `PatientRunPage` — контур пациента.

### 2.4 Общие данные, связывающие контуры

| Файл | Зачем |
|---|---|
| `exercises/squat.json`, `knee_flexion.json`, `shoulder_abduction.json` | единый источник порогов, подсказок и метрик (веб + Android + эталон) |
| `exercises/exercise-config.schema.json` | JSON-схема конфига упражнения |
| `configs/pipeline.json` | параметры One Euro, углы, политика подсказок |
| `docs/algo-spec.md` §8 | канонический формат `session_summary` (его повторяют `schemas/session.py` и `types.ts`) |
| `docs/developer-server-memo.md` | адрес живого API, демо-доступы, curl-примеры входа и сессии |
| `tools/gen_demo_data.py` | генератор `web/src/data/demo.json` и данных для `seed_demo.py` |
| `fixtures/squat/001_perfect_3reps.json` | один пример golden-фикстуры — понять входные данные движка |

### 2.5 Что можно не читать

- `web/forms/*.png` — 33 макета-скриншота, только дизайн-референс.
- `android-app/**` — отдельный клиент, для правок веба/бэка не нужен.
- `fixtures/**` (кроме одного примера) — тестовые последовательности landmarks.
- `tools/reference_engine.py`, `tests/test_reference_engine.py` — эталонный ML-движок; нужен, только если меняется формат событий/метрик.
- `main.py`, `squat_count.py` (корень) — ранний прототип PoseCounter, вне текущих контуров.
- `server/alembic/versions/*.py` — читать только при работе со схемой БД.
- `package-lock.json`, `gradle-wrapper.jar`, `web/public/icons/*` — служебные.
- `virtual-lfk-work-plan.md` (680 строк) и `backend-handoff.md` (731 строка) — статус/план/история; читать выборочно (§11 «Карта серверной части», §10 «Грабли»).

### 2.6 Порядок чтения (2–3 часа)

1. `README.md` → `web/README.md` → `server/README.md`
2. `docs/web-api-contract.md`
3. `web/src/api/types.ts` — понять домен
4. `web/src/App.tsx` + `web/src/auth/AuthContext.tsx` — как устроена навигация и доступ
5. `web/src/api/index.ts` + `live.ts` — как фронт ходит в API
6. `server/app/main.py` → `api/v1/doctor.py` → `schemas/session.py`
7. Пара `server/app/services/cabinet.py` ↔ `web/src/lib/aggregates.ts`
8. `web/src/lib/exercises.ts` + `exercises/squat.json`
9. `docs/algo-spec.md` §8
10. Запуск: `docker compose up --build` + `cd web && VITE_API_BASE=http://localhost:8000 npm run dev`

### 2.7 Типовые правки → файлы

| Задача | Файлы |
|---|---|
| Новый эндпоинт | `server/app/api/v1/*.py` (+ `main.py` для нового роутера) → `server/app/schemas/*.py` → `web/src/api/types.ts` (`CabinetApi`) → `live.ts` → `demo.ts` → экран |
| Новое поле в ответе | `schemas/*.py` → `types.ts` → `demo.ts` (заглушка) → компонент/страница |
| Изменить агрегаты/итоги | `web/src/lib/aggregates.ts` + `server/app/services/cabinet.py` + тесты `aggregates.test.ts`, `test_doctor.py` |
| Новый экран | `web/src/pages/X.tsx` → `App.tsx` (роут) → `Sidebar.tsx` (пункт меню) → `styles.css` |
| Новое упражнение | `exercises/<id>.json` + `exercise-config.schema.json` → `web/src/lib/exercises.ts` → типы `ExerciseId` → (Android) |
| Изменить схему БД | `server/app/models/*.py` → `alembic revision --autogenerate` → `alembic upgrade head` |
| Демо-данные | `tools/gen_demo_data.py` → `cd web && npm run gen:demo` → `server/scripts/seed_demo.py` |
| Авторизация | `core/security.py`, `api/deps.py`, `api/v1/auth.py`, `auth/AuthContext.tsx`, `api/live.ts` |
| Стили | `web/src/styles.css` |

### 2.8 Ловушки

1. **Два режима фронта.** Без `VITE_API_BASE` — демо (`demo.ts`), с ней — live (`live.ts`). Любая правка UI должна работать в обоих; проверяйте `npm test` и `npm run build`.
2. **Агрегаты дублируются вручную.** `web/src/lib/aggregates.ts` и `server/app/services/cabinet.py` должны считать одинаково — иначе демо и live разойдутся.
3. **Часть разделов есть только в демо.** В live-режиме 501 отвечают: вход пациента, `workouts`, `medicalCard`/`updateMedicalCard`, `sessionFeedback`/`saveFeedback`, `saveSession` (см. `live.ts`).
4. **Контракт-документ отстаёт от кода.** `POST /api/v1/doctor/patients` и `GET/PUT .../program` реализованы, но в `docs/web-api-contract.md` не описаны — источник истины для них `doctor.py` + `types.ts`.
5. **`demo.json` генерируется**, руками не правится.
6. **Одна фактическая сессия = одно упражнение**; «занятие» — производная (план + факт, допуск ±3 дня).
7. **`exercises/*.json` — общий контракт** с Android и эталонным движком: менять пороги только там, без дублей в коде.
8. **Изменение моделей без миграции** ломает запуск (`alembic upgrade head` в entrypoint).
