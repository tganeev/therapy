#!/usr/bin/env node
/**
 * Готовит локальные ассеты MediaPipe для веб-формы:
 *  - копирует WASM из @mediapipe/tasks-vision в web/public/wasm;
 *  - скачивает pose_landmarker_full.task в web/public/models и проверяет SHA-256.
 *
 * Модель и WASM не коммитятся (см. .gitignore). Запуск: npm run fetch:model.
 */

import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const modelsDir = join(webRoot, 'public', 'models');
const wasmDir = join(webRoot, 'public', 'wasm');
const modelPath = join(modelsDir, 'pose_landmarker_full.task');

const MODEL = {
  url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task',
  sha256: '4eaa5eb7a98365221087693fcc286334cf0858e2eb6e15b506aa4a7ecdcec4ad',
  bytes: 9_398_198,
};

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function copyWasm() {
  const require = createRequire(import.meta.url);
  const entry = require.resolve('@mediapipe/tasks-vision');
  const source = join(dirname(entry), 'wasm');
  if (!existsSync(source)) {
    throw new Error(`Не найден каталог WASM: ${source}. Установлены ли зависимости?`);
  }
  mkdirSync(wasmDir, { recursive: true });
  cpSync(source, wasmDir, { recursive: true });
  console.log(`WASM скопирован в ${wasmDir}`);
}

async function fetchModel() {
  mkdirSync(modelsDir, { recursive: true });

  if (existsSync(modelPath)) {
    const current = readFileSync(modelPath);
    if (sha256(current) === MODEL.sha256) {
      console.log('Модель уже на месте, SHA-256 совпадает.');
      return;
    }
    console.log('Модель повреждена или устарела — скачиваем заново.');
  }

  console.log(`Скачиваем модель (${(MODEL.bytes / 1024 / 1024).toFixed(1)} МБ)…`);
  const response = await fetch(MODEL.url);
  if (!response.ok) {
    throw new Error(`Не удалось скачать модель: HTTP ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  const digest = sha256(buffer);
  if (digest !== MODEL.sha256) {
    throw new Error(
      `SHA-256 модели не совпадает: ${digest}. Ожидался ${MODEL.sha256}.`,
    );
  }
  writeFileSync(modelPath, buffer);
  console.log(`Модель сохранена: ${modelPath}`);
  console.log(`Размер: ${(statSync(modelPath).size / 1024 / 1024).toFixed(1)} МБ`);
}

try {
  copyWasm();
  await fetchModel();
  console.log('Готово: камера может загрузить модель и WASM.');
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
