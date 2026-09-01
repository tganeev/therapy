package com.rosalvak.posecounter

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Matrix
import android.os.Bundle
import android.os.SystemClock
import android.widget.Button
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.updatePadding
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarkerResult
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private lateinit var viewFinder: PreviewView
    private lateinit var overlay: OverlayView
    private lateinit var squatCountText: TextView
    private lateinit var raiseCountText: TextView
    private lateinit var statusText: TextView

    private var helper: PoseLandmarkerHelper? = null
    private var cameraProvider: ProcessCameraProvider? = null
    private val cameraExecutor: ExecutorService = Executors.newSingleThreadExecutor()

    private var lensFacing = CameraSelector.LENS_FACING_FRONT
    private var cameraStarted = false
    private var lastTimestampMs = 0L

    private var squat = RepCounters.SquatState()
    private var raise = RepCounters.RaiseState()

    private val requestPermission =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) {
                startCamera()
            } else {
                Toast.makeText(this, R.string.camera_denied, Toast.LENGTH_LONG).show()
                finish()
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        viewFinder = findViewById(R.id.viewFinder)
        overlay = findViewById(R.id.overlay)
        squatCountText = findViewById(R.id.squatCount)
        raiseCountText = findViewById(R.id.raiseCount)
        statusText = findViewById(R.id.status)
        findViewById<Button>(R.id.resetButton).setOnClickListener { resetCounters() }
        findViewById<Button>(R.id.switchCameraButton).setOnClickListener { switchCamera() }
        applyWindowInsets()
        updateCountersUi()
    }

    /** Рисуем на весь экран, но панели UI отодвигаем от системных баров и выреза. */
    private fun applyWindowInsets() {
        val topPanel = findViewById<android.view.View>(R.id.topPanel)
        val bottomPanel = findViewById<android.view.View>(R.id.bottomPanel)
        val topBase = topPanel.paddingTop
        val bottomBase = bottomPanel.paddingBottom
        WindowCompat.setDecorFitsSystemWindows(window, false)
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.rootLayout)) { _, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                    WindowInsetsCompat.Type.displayCutout())
            topPanel.updatePadding(top = topBase + bars.top)
            bottomPanel.updatePadding(bottom = bottomBase + bars.bottom)
            insets
        }
    }

    override fun onResume() {
        super.onResume()
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED
        ) {
            startCamera()
        } else {
            requestPermission.launch(Manifest.permission.CAMERA)
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        cameraExecutor.shutdown()
        helper?.close()
        helper = null
    }

    private fun startCamera() {
        if (cameraStarted) return
        cameraStarted = true

        helper = PoseLandmarkerHelper(
            context = this,
            onResult = { result, w, h -> runOnUiThread { processResult(result, w, h) } },
            onError = { msg -> runOnUiThread { statusText.text = msg } },
        )

        val future = ProcessCameraProvider.getInstance(this)
        future.addListener({
            cameraProvider = future.get()
            bindCamera()
        }, ContextCompat.getMainExecutor(this))
    }

    private fun bindCamera() {
        val provider = cameraProvider ?: return
        val preview = Preview.Builder().build().also {
            it.setSurfaceProvider(viewFinder.surfaceProvider)
        }
        val analysis = ImageAnalysis.Builder()
            .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
            .build()
        analysis.setAnalyzer(cameraExecutor, ::analyzeFrame)

        val selector = CameraSelector.Builder().requireLensFacing(lensFacing).build()
        overlay.mirrored = lensFacing == CameraSelector.LENS_FACING_FRONT
        try {
            provider.unbindAll()
            provider.bindToLifecycle(this, selector, preview, analysis)
        } catch (e: Exception) {
            Toast.makeText(this, R.string.camera_error, Toast.LENGTH_LONG).show()
        }
    }

    /** Кадр из CameraX -> вертикальный Bitmap -> mp.Image -> LIVE_STREAM инференс. */
    private fun analyzeFrame(proxy: ImageProxy) {
        val h = helper
        val rotation = proxy.imageInfo.rotationDegrees
        val bitmap = try {
            proxy.toBitmap()
        } catch (e: Exception) {
            proxy.close()
            return
        }
        proxy.close()
        if (h == null) return

        val ts = SystemClock.uptimeMillis()
        if (ts <= lastTimestampMs) return // timestamp обязан строго расти
        lastTimestampMs = ts

        val upright = if (rotation == 0) bitmap else rotateBitmap(bitmap, rotation)
        h.detectAsync(BitmapImageBuilder(upright).build(), ts)
    }

    private fun rotateBitmap(src: Bitmap, degrees: Int): Bitmap {
        val m = Matrix().apply { postRotate(degrees.toFloat()) }
        return Bitmap.createBitmap(src, 0, 0, src.width, src.height, m, false)
    }

    private fun processResult(
        result: PoseLandmarkerResult,
        imageWidth: Int,
        imageHeight: Int,
    ) {
        val lm = result.landmarks().firstOrNull()
        if (lm == null) {
            overlay.clearFrame()
            statusText.text = getString(R.string.status_no_pose)
            return
        }
        overlay.setFrame(lm, imageWidth, imageHeight)

        val hip = lm[RepCounters.RIGHT_HIP]
        val knee = lm[RepCounters.RIGHT_KNEE]
        val ankle = lm[RepCounters.RIGHT_ANKLE]

        // visibility() возвращает Optional — пустое значение считаем нулём
        val visibility = minOf(
            hip.visibility().orElse(0f),
            knee.visibility().orElse(0f),
            ankle.visibility().orElse(0f),
        )
        if (visibility < RepCounters.MIN_VISIBILITY) {
            statusText.text = getString(R.string.status_leg_hidden)
            return
        }

        // углы в нормированных координатах искажаются на неквадратном кадре —
        // переводим в пиксели, как в squat_count.py
        val kneeAngle = RepCounters.calculateAngle(
            hip.x().toDouble() * imageWidth, hip.y().toDouble() * imageHeight,
            knee.x().toDouble() * imageWidth, knee.y().toDouble() * imageHeight,
            ankle.x().toDouble() * imageWidth, ankle.y().toDouble() * imageHeight,
        )
        squat = RepCounters.updateSquatCount(kneeAngle, squat)
        // подъём колена считаем по нормированным y — вертикальная ось одна и та же
        raise = RepCounters.updateKneeRaiseCount(
            knee.y().toDouble(), hip.y().toDouble(), raise)

        statusText.text =
            "колено ${kneeAngle.toInt()}° [${squat.state}/${raise.state}]"
        updateCountersUi()
    }

    private fun updateCountersUi() {
        squatCountText.text = getString(R.string.squats_format, squat.count)
        raiseCountText.text = getString(R.string.raises_format, raise.count)
    }

    private fun resetCounters() {
        squat = RepCounters.SquatState()
        raise = RepCounters.RaiseState()
        updateCountersUi()
    }

    private fun switchCamera() {
        lensFacing = if (lensFacing == CameraSelector.LENS_FACING_FRONT) {
            CameraSelector.LENS_FACING_BACK
        } else {
            CameraSelector.LENS_FACING_FRONT
        }
        bindCamera()
    }
}
