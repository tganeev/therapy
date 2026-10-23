# Кабинет врача и тренировки пациента — React PWA

Веб-интерфейс прототипа «Виртуальный инструктор ЛФК». Две роли:

- **Врач** — пациенты, программы, медкарта, аналитика выполнения.
- **Пациент** — расписание тренировок, результаты, экран выполнения.

Прототип не является медицинским изделием, не ставит диагнозов и не заменяет
очную консультацию специалиста.

Стек: React 19 + TypeScript + Vite, react-router 7, recharts 3, vitest 5.
PWA-манифест без offline shell — кабинету нужна сеть для API.

## Запуск

```bash
cd web
npm install
npm run dev          # http://localhost:5173
```

По умолчанию приложение работает в **демо-режиме** (без бэкенда):

| Роль | E-mail | Пароль |
|---|---|---|
| Врач | `demo@lfk.local` | `demo123` |
| Пациент | `anna@lfk.local` | `patient123` |

На экранах входа есть кнопки демо-входа — вводить ничего не нужно.
Демо-данные (`src/data/demo.json`) сгенерированы `tools/gen_demo_data.py`
эталонным движком из golden-фикстур: у сессий настоящие повторы, ROM и
события техники. Даты при загрузке сдвигаются к «сегодня», демо не устаревает.

### Live-режим (бэкенд Максима)

```bash
VITE_API_BASE=http://localhost:8000 npm run dev
```

Контракт — `docs/web-api-contract.md`; типы — `src/api/types.ts`.
Разделы, которых в контракте бэкенда пока нет (медкарта, отзывы, занятия,
вход пациента), в live-режиме отвечают ошибкой 501 с понятным сообщением.

## Команды

```bash
npm test         # vitest: агрегаты, календарь, занятия, медкарта, контракт демо
npm run build    # tsc --noEmit + vite build → dist/
npm run gen:demo # перегенерация src/data/demo.json (из корня репозитория)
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
