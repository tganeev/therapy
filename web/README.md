# Кабинет врача и тренировки пациента — React PWA

Веб-интерфейс прототипа «Виртуальный инструктор ЛФК». Две роли:

- **Врач** — пациенты, чат, программы, медкарта, аналитика выполнения.
- **Пациент** — расписание тренировок, результаты, экран выполнения.

Прототип не является медицинским изделием, не ставит диагнозов и не заменяет
очную консультацию специалиста.

Стек: React 19 + TypeScript + Vite, react-router 7, recharts 3, vitest 5,
MediaPipe Tasks Vision (поза в браузере). PWA-манифест без offline shell —
кабинету нужна сеть для API.

## Запуск

```bash
cd web
npm install
npm run dev          # http://localhost:5173
```

По умолчанию приложение работает в **демо-режиме** (без бэкенда):

| Роль | Логин | Пароль |
|---|---|---|
| Врач | `admin` | `admin` |

Экран входа содержит только поля «Логин» и «Пароль»: данные нужно ввести
вручную (кнопок демо-входа больше нет). Вход с ролью пациента на сайте
запрещён: пациентский контур доступен только в мобильном приложении.
Демо-данные (`src/data/demo.json`) сгенерированы `tools/gen_demo_data.py`
эталонным движком из golden-фикстур: у сессий настоящие повторы, ROM и
события техники. Даты при загрузке сдвигаются к «сегодня», демо не устаревает.

### Live-режим (бэкенд Максима)

```bash
VITE_API_BASE=http://localhost:8000 npm run dev
```

Контракт — `docs/web-api-contract.md`; типы — `src/api/types.ts`.
Пациентский контур чтения уже поддержан (login + `GET /patient/overview`);
разделы, которых в контракте пока нет (медкарта, отзывы), в live-режиме
отвечают ошибкой 501 с понятным сообщением.

Пилотный раздел «Чат» (`/chat`) показывает всех пациентов слева и переписку
справа; в демо-режиме сообщения хранятся в localStorage, в live — через
`/doctor/chats` и `/doctor/patients/{id}/messages`.

Раздел «Настройки» содержит переключатель «Разрешить пользователю выполнять
упражнения только за текущую дату». В live-режиме значение сохраняется на сервере
и попадает в `GET /patient/overview`; в демо — в localStorage браузера.

## Камера

Экран `/patient/run/:plannedId` работает в двух режимах: камера и симуляция.
Камера скачивает модель и WASM **локально** (в git они не хранятся):

```bash
cd web
npm run fetch:model   # public/models/pose_landmarker_full.task + public/wasm
npm run dev
```

- инференс идёт в браузере, кадры не уходят на сервер;
- цифровой зум 0.6–2.5× (меньше 1.0 — картинка с полями), панорама
  перетаскиванием, переключение 16:9 / 4:3 для большего вертикального обзора;
- зум не расширяет угол обзора камеры: если тело не помещается физически,
  нужна широкоугольная камера/телефон или зеркало;
- подсказки по свету, дистанции и попаданию в кадр, голос ru-RU можно
  отключить кнопкой;
- Chrome/Edge — официально, Yandex — Chromium-смоук, Firefox — best effort;
- камера требует `localhost` или HTTPS;
- при ошибке камеры форма предлагает продолжить симуляцией;
- `VITE_CAMERA_MODE=off` отключает камеру и оставляет симуляцию;
- сохранение сессии из камеры появится на следующем этапе.

## Команды

```bash
npm test            # vitest: движок, агрегаты, календарь, медкарта, контракт
npm run test:engine # только паритет TS-движка с golden-фикстурами
npm run build       # tsc --noEmit + vite build → dist/
npm run fetch:model # модель MediaPipe + WASM в public/
npm run gen:demo    # перегенерация src/data/demo.json (из корня репозитория)
```

## Экраны (формы)

| № | Экран | Роут | Файл |
|---|---|---|---|
| 1 | Выбор роли | `/` | `pages/RoleSelectPage.tsx` |
| 2 | Вход врача | `/login` | `pages/LoginPage.tsx` |
| 3 | Вход пациента | `/login/patient` | `pages/LoginPage.tsx` |
| 4 | Список пациентов | `/patients` | `pages/PatientsPage.tsx` |
| 5 | Создание пациента | `/patients/new` | `pages/PatientNewPage.tsx` |
| 6 | Обзор пациента | `/patients/:id` | `pages/PatientPage.tsx` |
| 7 | Назначение программы | `/patients/:id/program` | `pages/PatientProgramPage.tsx` |
| 8 | История болезни | `/patients/:id/history` | `pages/MedicalCardPage.tsx` |
| 9 | Выполнение программы | `/patients/:id/progress` | `pages/PatientProgressPage.tsx` |
| 10 | Детали занятия | `/patients/:id/workouts/:plannedId` | `pages/WorkoutDetailsPage.tsx` |
| 11 | Дашборд пациента | `/patient` | `pages/PatientDashboardPage.tsx` |
| 12 | Детали тренировки | `/patient/workouts/:plannedId` | `pages/PatientWorkoutPage.tsx` |
| 13 | Экран выполнения | `/patient/run/:plannedId` | `pages/PatientRunPage.tsx` |
| 14 | Описание упражнения | модальное окно | `components/ExerciseInfoModal.tsx` |

Плюс служебные разделы врача: `/messages`, `/settings`, `/about`.

## Структура

| Путь | Содержимое |
|---|---|
| `src/api/` | контракт (`types.ts`), live-клиент (`live.ts`), демо-адаптер (`demo.ts`), выбор контура (`index.ts`) |
| `src/auth/` | `AuthContext`: JWT + роль + `patient_id` в localStorage, выход по 401 |
| `src/engine/` | TS-порт movement-engine: One Euro, признаки, FSM, правила, summary; тесты на фикстурах |
| `src/camera/` | камера и MediaPipe: `getUserMedia`, `PoseLandmarker`, цикл кадров, скелет |
| `src/components/camera/` | форма выполнения с камерой: состояния, framing, пауза, сводка |
| `src/lib/exercises.ts` | метаданные упражнений — импорт общих `exercises/*.json` |
| `src/lib/aggregates.ts` | агрегаты: итоги, выполнение программы, повторы по дням, ROM, замечания |
| `src/lib/calendar.ts` | календарь назначений: сетка месяца, add/remove/update, `renumberPlan` |
| `src/lib/workouts.ts` | «занятие» = план + факт: `planFromProgram`, `buildWorkouts`, итоги |
| `src/lib/medical.ts` | медкарта: валидация, нормализация, подписи, самочувствие |
| `src/data/` | `demo.json` + дополнительные сиды (`patients-extra`, `exercise-details`, `patient-accounts`) |
| `src/components/` | `Sidebar`, `AppShell`, таблицы, графики (recharts), календарь, аккордеон, плитки, модалка |
| `src/pages/` | 19 экранов врача и пациента |

## Правила

- Пороги, тексты подсказок и метрики берутся из общих конфигов
  `exercises/*.json`; дублирование допускается только для подписей осей
  (`METRIC_LABELS`).
- Одна фактическая сессия = одно упражнение (как в движке). «Занятие» —
  производная: плановое занятие + привязанные к нему сессии (привязка по дате
  и упражнению, допуск ±3 дня).
- Изменения в демо-режиме (пациенты, программы, медкарты, отзывы) живут
  только до перезагрузки страницы — хранилища нет.

## Сквозной прототип

`/` открывает новые формы (`/prototype`). Старый кабинет остаётся на `/legacy`.

`/prototype` — отдельный демо-сценарий без авторизации и backend: врач → пациент, сохранение в `localStorage`.

- `/prototype/patients` — пациенты;
- `/prototype/patients/anna` — обзор;
- `/prototype/patients/anna/program` — программа;
- `/prototype/patients/anna/program/session` — редактор занятия;
- `/prototype/schedule` — расписание;
- `/prototype/patient` — кабинет пациента;
- `/prototype/patient/before|run|after` — замеры и занятие;
- `/prototype/patient/progress` — прогресс.

Сброс демо — в боковом меню. Подробности: `docs/prototype.md`.


## Live-режим прототипа (C1)

- Без `VITE_API_BASE` — демо/localStorage.
- С `VITE_API_BASE` — переключатель «Демо / Live API»; по умолчанию демо.
- Live API — вход, live-пациенты/обзор/программа/расписание.
- Локально остаются: редактор 12 упражнений, замеры, отзывы, прогресс пациента.
- Для разработки Vite проксирует `/api` на `http://2.26.73.137:8080`:
  `VITE_API_BASE=http://127.0.0.1:5174 npm run dev`.

## Выкладка

Пошаговая инструкция для человека с SSH: `docs/deploy-runbook.md`.


## Ветка tft: пилот реабилитации после инсульта

- вход: `/login`, после входа `/patients`;
- раздел «Программы» (`/programs`) с редактором настроек программы по умолчанию;
- список пациентов со статусом программы, Streak/miss и шкалой выполнения всей программы, создание и сброс пароля;
- карточка с графиком времени/давления и пульса, историей в процентах, назначение программы с карточкой и настройками комплексов Утро/День/Вечер;
- скрыты медкарта, прогресс, детали занятия, сообщения, камера в live;
- контракт нового API: `docs/pilot-api.md`;
- описание ветки: `docs/tft-pilot.md`.
