# Счётчик повторов (Android)

Порт `../squat_count.py`: приседания и подъёмы колена до уровня бедра
на MediaPipe Pose Landmarker (Tasks API, режим LIVE_STREAM, GPU с
фолбэком на CPU). Скелет рисуется поверх превью камеры, правая нога
подсвечена жёлтым — на ней работают счётчики.

## Сборка

Нужен Android SDK и JDK 17+; путь к SDK — в `local.properties`.

    ./gradlew :app:assembleDebug

APK: `app/build/outputs/apk/debug/app-debug.apk`

Юнит-тесты логики счётчиков (порт питоновских проверок):

    ./gradlew :app:testDebugUnitTest

## Установка на телефон

Включите на телефоне «Отладку по USB» и:

    adb install app/build/outputs/apk/debug/app-debug.apk

Либо просто скопируйте APK на телефон и откройте его
(потребуется разрешить установку из неизвестных источников).

## Настройка

Пороги счётчиков и индексы лендмарков — в
`app/src/main/java/com/rosalvak/posecounter/RepCounters.kt`
(те же значения, что в `squat_count.py`: 90°/160° и 0.05/0.20).

Модель — `app/src/main/assets/pose_landmarker_full.task` и константа
`MODEL_FILE` в `PoseLandmarkerHelper.kt`. Для максимальной точности
можно положить `pose_landmarker_heavy.task` из корня репозитория
и поменять константу, ценой FPS.

Debug-APK большой (~58 МБ) из-за нативных библиотек под четыре
архитектуры; в release можно добавить `ndk.abiFilters += "arm64-v8a"`.
