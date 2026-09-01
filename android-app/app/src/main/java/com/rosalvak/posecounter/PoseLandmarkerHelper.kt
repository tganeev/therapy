package com.rosalvak.posecounter

import android.content.Context
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.framework.image.MPImage
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.core.Delegate
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarkerResult

/**
 * Обёртка над MediaPipe Pose Landmarker в режиме LIVE_STREAM.
 * Пробует GPU-делегат, при неудаче откатывается на CPU.
 */
class PoseLandmarkerHelper(
    context: Context,
    private val onResult: (PoseLandmarkerResult, imageWidth: Int, imageHeight: Int) -> Unit,
    private val onError: (String) -> Unit,
) : AutoCloseable {

    private var poseLandmarker: PoseLandmarker? = null

    init {
        poseLandmarker = create(context, Delegate.GPU) ?: create(context, Delegate.CPU)
        if (poseLandmarker == null) {
            onError("не удалось создать PoseLandmarker (GPU и CPU)")
        }
    }

    private fun create(context: Context, delegate: Delegate): PoseLandmarker? =
        try {
            val baseOptions = BaseOptions.builder()
                .setModelAssetPath(MODEL_FILE)
                .setDelegate(delegate)
                .build()
            val options = PoseLandmarker.PoseLandmarkerOptions.builder()
                .setBaseOptions(baseOptions)
                .setRunningMode(RunningMode.LIVE_STREAM)
                .setNumPoses(1)
                .setResultListener { result, image ->
                    onResult(result, image.width, image.height)
                }
                .setErrorListener { e -> onError(e.message ?: "ошибка инференса") }
                .build()
            PoseLandmarker.createFromOptions(context, options)
        } catch (e: Exception) {
            null
        }

    /** Вызывать строго из одного потока (у нас — executor анализатора камеры). */
    fun detectAsync(image: MPImage, timestampMs: Long) {
        poseLandmarker?.detectAsync(image, timestampMs)
    }

    override fun close() {
        poseLandmarker?.close()
        poseLandmarker = null
    }

    companion object {
        /** Для мобильного full быстрее heavy; заменить файл в assets + эту строку. */
        const val MODEL_FILE = "pose_landmarker_full.task"
    }
}
