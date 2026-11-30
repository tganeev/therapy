package com.healassist.app.ui.measurement

import android.os.Bundle
import android.os.SystemClock
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.lifecycleScope
import com.healassist.app.data.ApiClient
import com.healassist.app.data.AuthSessionStore
import com.healassist.app.data.ComplexType
import com.healassist.app.data.MEASUREMENT_EXERCISE_ID
import com.healassist.app.data.PoseCounterDatabase
import com.healassist.app.data.ScheduledStatus
import com.healassist.app.data.SessionSummaryUpload
import com.healassist.app.data.SessionUpload
import com.healassist.app.data.isMeasurementExercise
import com.healassist.app.ui.SessionActivity
import com.healassist.app.ui.SessionFlow
import com.healassist.app.utils.AppLogger
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate
import java.time.ZoneOffset
import java.util.UUID

class MeasurementActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val exerciseId = intent.getStringExtra(SessionActivity.EXTRA_EXERCISE_ID)
            ?: MEASUREMENT_EXERCISE_ID
        val pendingIds = intent.getStringArrayListExtra(SessionActivity.EXTRA_PENDING_LIST)
            ?: arrayListOf(exerciseId)
        val isFirst = intent.getBooleanExtra(SessionActivity.EXTRA_IS_FIRST, false)
        val complexType = intent.getStringExtra(SessionActivity.EXTRA_COMPLEX_TYPE)
            ?: ComplexType.MORNING
        val complexIds = intent.getStringArrayListExtra(SessionActivity.EXTRA_COMPLEX_IDS)
            ?: pendingIds
        val sessionDate = intent.getStringExtra(SessionActivity.EXTRA_DATE)
            ?.let { runCatching { LocalDate.parse(it) }.getOrNull() }
            ?: LocalDate.now()

        if (!isMeasurementExercise(exerciseId)) {
            SessionFlow.open(
                context = this,
                exerciseId = exerciseId,
                pendingIds = pendingIds,
                isFirst = isFirst,
                complexType = complexType,
                complexIds = complexIds,
                date = sessionDate,
            )
            finish()
            return
        }

        setContent {
            MaterialTheme {
                androidx.compose.material3.Surface(modifier = Modifier.fillMaxSize()) {
                    MeasurementScreen(
                        pendingIds = pendingIds.toList(),
                        complexType = complexType,
                        complexIds = complexIds.toList(),
                        date = sessionDate,
                        onDone = { next ->
                            if (next.isEmpty()) {
                                Toast.makeText(this, "Все задания выполнены!", Toast.LENGTH_LONG).show()
                                finish()
                            } else {
                                SessionFlow.open(
                                    context = this,
                                    exerciseId = next.first(),
                                    pendingIds = next,
                                    isFirst = false,
                                    complexType = complexType,
                                    complexIds = complexIds.toList(),
                                    date = sessionDate,
                                )
                                finish()
                            }
                        },
                    )
                }
            }
        }
    }
}

@Composable
fun MeasurementScreen(
    pendingIds: List<String>,
    complexType: String,
    complexIds: List<String>,
    date: LocalDate,
    onDone: (List<String>) -> Unit,
) {
    val context = LocalContext.current
    val activity = context as ComponentActivity
    val startedAtMs = remember { SystemClock.elapsedRealtime() }

    var systolic by remember { mutableStateOf("") }
    var diastolic by remember { mutableStateOf("") }
    var pulse by remember { mutableStateOf("") }
    var isSaving by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }

    fun save() {
        val systolicValue = systolic.toIntOrNull()
        val diastolicValue = diastolic.toIntOrNull()
        val pulseValue = pulse.toIntOrNull()
        when {
            systolicValue == null || systolicValue !in 70..250 -> {
                message = "Систолическое давление: 70–250"
            }
            diastolicValue == null || diastolicValue !in 40..150 -> {
                message = "Диастолическое давление: 40–150"
            }
            systolicValue <= diastolicValue -> {
                message = "Верхнее давление должно быть больше нижнего"
            }
            pulseValue == null || pulseValue !in 30..220 -> {
                message = "Пульс: 30–220"
            }
            else -> {
                isSaving = true
                message = null
                activity.lifecycleScope.launch {
                    var uploadError: String? = null
                    val session = AuthSessionStore(context).current()
                    withContext(Dispatchers.IO) {
                        try {
                            val db = PoseCounterDatabase.get(context)
                            val todayUtc = date
                                .atStartOfDay(ZoneOffset.UTC)
                                .toInstant()
                                .toEpochMilli()
                            val schedule = db.scheduledExerciseDao()
                                .getForDate(todayUtc, session?.patientId.orEmpty())
                                .find {
                                    it.exerciseId == MEASUREMENT_EXERCISE_ID &&
                                        it.complexType == complexType
                                }
                            if (schedule != null) {
                                db.scheduledExerciseDao()
                                    .markStatus(schedule.id, ScheduledStatus.DONE, null)
                            }
                        } catch (e: Exception) {
                            AppLogger.log("DB", "Measurement status save failed: ${e.message}")
                        }

                        if (session != null) {
                            val slot = when (complexType) {
                                ComplexType.MORNING -> "morning"
                                ComplexType.DAY -> "day"
                                ComplexType.EVENING -> "evening"
                                else -> "morning"
                            }
                            val today = date.toString()
                            val id = UUID.nameUUIDFromBytes(
                                "${session.patientId}|$today|$slot|$MEASUREMENT_EXERCISE_ID"
                                    .toByteArray()
                            ).toString()
                            val upload = SessionUpload(
                                id = id,
                                exerciseId = MEASUREMENT_EXERCISE_ID,
                                startedAt = date.atStartOfDay().toString(),
                                summary = SessionSummaryUpload(
                                    exerciseId = MEASUREMENT_EXERCISE_ID,
                                    totalReps = 1,
                                    correctReps = 1,
                                    correctRatio = 1.0,
                                    durationMs = SystemClock.elapsedRealtime() - startedAtMs,
                                    slot = slot,
                                    systolic = systolicValue,
                                    diastolic = diastolicValue,
                                    pulse = pulseValue,
                                ),
                            )
                            try {
                                ApiClient.saveSession(session.token, upload)
                                AppLogger.log("API", "Measurement saved: $id")
                            } catch (e: Exception) {
                                uploadError = e.message
                                AppLogger.log("API", "Measurement upload failed: ${e.message}")
                            }
                        }
                    }

                    isSaving = false
                    if (uploadError != null) {
                        message = "Сохранено на устройстве, но не отправлено: $uploadError"
                        return@launch
                    }

                    onDone(pendingIds.filterNot(::isMeasurementExercise))
                }
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surface)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text("Замер давления и пульса", style = MaterialTheme.typography.headlineSmall)
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = "Введите показания без камеры. Значения попадут в историю и график врача.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(modifier = Modifier.height(24.dp))
        OutlinedTextField(
            value = systolic,
            onValueChange = { systolic = it },
            label = { Text("Давление сверху (систолическое)") },
            singleLine = true,
            enabled = !isSaving,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(modifier = Modifier.height(12.dp))
        OutlinedTextField(
            value = diastolic,
            onValueChange = { diastolic = it },
            label = { Text("Давление снизу (диастолическое)") },
            singleLine = true,
            enabled = !isSaving,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(modifier = Modifier.height(12.dp))
        OutlinedTextField(
            value = pulse,
            onValueChange = { pulse = it },
            label = { Text("Пульс") },
            singleLine = true,
            enabled = !isSaving,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(modifier = Modifier.height(12.dp))
        message?.let {
            Text(
                text = it,
                color = if (it.startsWith("Сохранено")) {
                    MaterialTheme.colorScheme.onSurfaceVariant
                } else {
                    MaterialTheme.colorScheme.error
                },
            )
            Spacer(modifier = Modifier.height(12.dp))
        }
        Button(
            onClick = { save() },
            enabled = !isSaving,
            modifier = Modifier.fillMaxWidth().height(52.dp),
        ) {
            if (isSaving) {
                CircularProgressIndicator(modifier = Modifier.height(20.dp), strokeWidth = 2.dp)
            } else {
                Text("Сохранить показания")
            }
        }
    }
}
