root@vm2265202:/opt/therapy/web# ls
Dockerfile  forms  index.html  nginx.conf  package.json  package-lock.json  public  README.md  scripts  src  tsconfig.json  vite.config.ts
root@vm2265202:/opt/therapy/web# cat Dockerfile 
# Образ веб-кабинета (Vite + React). Сборка из корня репозитория
# (build context = "."), потому что vite импортирует конфиги упражнений
# из ../exercises (см. web/src/lib/exercises.ts): в контейнере повторяем
# структуру  /app/web  +  /app/exercises.
#
# VITE_API_BASE задаёт контур данных: адрес FastAPI, который браузер
# будет звать напрямую (например, http://localhost:8000). Пустая/не
# заданная — демо-режим без сервера.

# --- Сборка бандла ---------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app/web

# Сначала зависимости (слой кэшируется, пока не меняется package-lock).
# Ретраи/network-timeout — обход "Exit handler never called!" при флaky-скачивании
# пакетов из registry внутри docker build.
COPY web/package.json web/package-lock.json ./
RUN npm ci --fetch-retries=5 --fetch-retry-mintimeout=20000 \
             --fetch-retry-maxtimeout=120000 --fetch-timeout=300000

# Код приложения; конфиги упражнений кладём рядом, как в репозитории
COPY web/ .
COPY exercises /app/exercises
COPY configs /app/configs 

ARG VITE_API_BASE=""
ENV VITE_API_BASE=${VITE_API_BASE}
RUN npm run build

# --- Раздача статики -------------------------------------------------------
FROM nginx:1.27-alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html
EXPOSE 80
