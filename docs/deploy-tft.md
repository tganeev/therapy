# Выкладка ветки `tft` (пилот реабилитации после инсульта)

Короткая инструкция для человека с SSH.

## Что нужно

- фронтенд из ветки `tft`;
- backend, реализующий контракт [`pilot-api.md`](pilot-api.md);
- Nginx, который проксирует `/api` на FastAPI.

## Сборка

```bash
cd web
npm ci
VITE_API_BASE=http://2.26.73.137:8080 npm run build
```

Без `VITE_API_BASE` соберётся демо-версия с локальными данными.

## Выкладка

```bash
WEB_ROOT=/path/to/site
rsync -av --delete web/dist/ user@2.26.73.137:/tmp/lfk-tft/
ssh user@2.26.73.137
sudo cp -a "$WEB_ROOT" "${WEB_ROOT}.bak.$(date +%F-%H%M)"
sudo rsync -av --delete /tmp/lfk-tft/ "$WEB_ROOT"/
sudo chown -R www-data:www-data "$WEB_ROOT"
```

## Проверка

- `/` → `/patients`; без токена → `/login`;
- вход `admin / admin`;
- `/patients` — таблица со статусом программы, Streak/miss и шкалой выполнения всей программы;
- `/programs` — раздел «Программы» в левом меню, редактор настроек по умолчанию;
- `/patients/new` — создание;
- `/patients/:id` — график времени/давления и пульса, история с процентом выполнения, кнопка «Сбросить пароль»;
- `/patients/:id/program` — карточка программы и настройки комплексов Утро/День/Вечер;
- `/patients/:id/history`, `/patients/:id/progress`, `/patients/:id/workouts/*`, `/messages` — должны быть недоступны;
- `/patient/run/*` в live — редирект (камера только в демо).

## Если API ещё не готов

Frontend будет показывать ошибку загрузки. Сначала backend должен реализовать
`docs/pilot-api.md`; до этого для показа используйте сборку **без**
`VITE_API_BASE` — демо-режим работает полностью локально.

## Откат

```bash
sudo rm -rf "$WEB_ROOT"
sudo mv "${WEB_ROOT}.bak.<дата>" "$WEB_ROOT"
```
