package com.rosalvak.posecounter

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.util.AttributeSet
import android.view.View
import com.google.mediapipe.tasks.components.containers.NormalizedLandmark
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker

/**
 * Рисует скелет поверх превью камеры. Координаты лендмарков нормированы
 * к кадру инференса, поэтому применяется тот же трансформ, что у
 * PreviewView в режиме FILL_CENTER: масштаб до заполнения + центрирование.
 */
class OverlayView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    private var landmarks: List<NormalizedLandmark> = emptyList()
    private var frameWidth = 0
    private var frameHeight = 0

    /**
     * PreviewView зеркалит превью фронтальной камеры, а лендмарки приходят
     * из незеркального кадра анализа — для фронта отражаем x, чтобы
     * скелет совпадал с картинкой.
     */
    var mirrored: Boolean = false
        set(value) {
            field = value
            invalidate()
        }

    private val linePaint = Paint().apply {
        color = Color.GREEN
        strokeWidth = 6f
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        isAntiAlias = true
    }
    private val pointPaint = Paint().apply {
        color = Color.RED
        style = Paint.Style.FILL
        isAntiAlias = true
    }
    private val legPaint = Paint().apply {
        color = Color.YELLOW
        style = Paint.Style.FILL
        isAntiAlias = true
    }

    fun setFrame(lm: List<NormalizedLandmark>, imageWidth: Int, imageHeight: Int) {
        landmarks = lm
        frameWidth = imageWidth
        frameHeight = imageHeight
        invalidate()
    }

    fun clearFrame() {
        landmarks = emptyList()
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        if (landmarks.isEmpty() || frameWidth == 0 || frameHeight == 0 || width == 0) return

        // FILL_CENTER: масштаб до заполнения вью и центрирование
        val scale = maxOf(
            width.toFloat() / frameWidth,
            height.toFloat() / frameHeight,
        )
        val dx = (width - frameWidth * scale) / 2f
        val dy = (height - frameHeight * scale) / 2f

        fun x(l: NormalizedLandmark): Float {
            val nx = if (mirrored) 1f - l.x() else l.x()
            return nx * frameWidth * scale + dx
        }
        fun y(l: NormalizedLandmark) = l.y() * frameHeight * scale + dy

        for (conn in PoseLandmarker.POSE_LANDMARKS) {
            val start = landmarks.getOrNull(conn.start()) ?: continue
            val end = landmarks.getOrNull(conn.end()) ?: continue
            canvas.drawLine(x(start), y(start), x(end), y(end), linePaint)
        }
        for ((i, l) in landmarks.withIndex()) {
            val rightLeg = i in RIGHT_LEG_INDICES
            val radius = if (rightLeg) 10f else 5f
            canvas.drawCircle(x(l), y(l), radius, if (rightLeg) legPaint else pointPaint)
        }
    }

    companion object {
        // правая нога — на ней работают счётчики, подсвечиваем крупнее
        private val RIGHT_LEG_INDICES = setOf(
            RepCounters.RIGHT_HIP,
            RepCounters.RIGHT_KNEE,
            RepCounters.RIGHT_ANKLE,
        )
    }
}
