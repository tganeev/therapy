package com.healassist.app.data

import com.google.gson.annotations.SerializedName
import java.time.LocalDate

data class PatientOverviewResponse(
    val patient: PatientDto? = null,
    val program: ProgramDetailDto? = null,
    val sessions: List<SessionDto> = emptyList(),
    @SerializedName("only_current_date") val onlyCurrentDate: Boolean = true,
)

data class PatientDto(
    val id: String = "",
    val login: String = "",
    @SerializedName("full_name") val fullName: String? = null,
)

data class ChatMessageDto(
    val id: String = "",
    @SerializedName("patient_id") val patientId: String = "",
    @SerializedName("sender_id") val senderId: String = "",
    @SerializedName("sender_role") val senderRole: String = "",
    val body: String = "",
    @SerializedName("created_at") val createdAt: String = "",
)

data class ChatMessageInput(val body: String)

data class SessionSummaryDto(
    val slot: String? = null,
    @SerializedName("exercise_id") val exerciseId: String? = null,
)

data class SessionDto(
    val id: String = "",
    val date: String? = null,
    @SerializedName("started_at") val startedAt: String? = null,
    @SerializedName("exercise_id") val exerciseId: String? = null,
    val summary: SessionSummaryDto? = null,
)

data class ProgramDetailDto(
    val assignment: ProgramAssignmentDto? = null,
    val templates: List<SessionTemplateDto> = emptyList(),
    @SerializedName("planned_sessions") val plannedSessions: List<PlannedSessionDto> = emptyList(),
)

data class SessionSummaryUpload(
    @SerializedName("exercise_id") val exerciseId: String,
    @SerializedName("total_reps") val totalReps: Int,
    @SerializedName("correct_reps") val correctReps: Int,
    @SerializedName("correct_ratio") val correctRatio: Double,
    val rom: Map<String, List<Double>> = emptyMap(),
    @SerializedName("technique_counts") val techniqueCounts: Map<String, Int> = emptyMap(),
    @SerializedName("tracking_lost_count") val trackingLostCount: Int = 0,
    @SerializedName("tracked_ratio") val trackedRatio: Double = 1.0,
    @SerializedName("duration_ms") val durationMs: Long,
    @SerializedName("summary_state") val summaryState: String = "completed",
    val slot: String,
    val systolic: Int? = null,
    val diastolic: Int? = null,
    val pulse: Int? = null,
)

data class SessionUpload(
    val id: String,
    @SerializedName("exercise_id") val exerciseId: String,
    @SerializedName("started_at") val startedAt: String,
    val device: String = "android",
    val summary: SessionSummaryUpload,
    val reps: List<Any> = emptyList(),
    @SerializedName("technique_events") val techniqueEvents: List<Any> = emptyList(),
)

data class ProgramInstallDto(
    @SerializedName("assignment_id") val assignmentId: String,
    @SerializedName("installed_at") val installedAt: String,
)

data class ProgramInstallInput(
    @SerializedName("assignment_id") val assignmentId: String? = null,
)

data class ProgramAssignmentDto(
    val id: String = "",
    val title: String = "",
    @SerializedName("period_weeks") val periodWeeks: Int? = null,
    @SerializedName("starts_on") val startsOn: String? = null,
    val settings: ProgramSettingsDto? = null,
)

data class ProgramSettingsDto(
    @SerializedName("duration_days") val durationDays: Int? = null,
    val complexes: Map<String, RehabComplexDto>? = null,
    val exercises: List<ExerciseSettingsDto>? = null,
)

data class RehabComplexDto(
    val enabled: Boolean = true,
    val exercises: List<ExerciseSettingsDto> = emptyList(),
)

data class ExerciseSettingsDto(
    @SerializedName("exercise_id") val exerciseId: String = "",
    val name: String? = null,
    val sets: Int? = null,
    val reps: Int? = null,
    @SerializedName("rest_seconds") val restSeconds: Int? = null,
    val difficulty: String? = null,
    @SerializedName("use_custom_thresholds") val useCustomThresholds: Boolean? = null,
    @SerializedName("custom_thresholds") val customThresholds: ExerciseThresholdsDto? = null,
)

data class ExerciseThresholdsDto(
    @SerializedName("gesture_stable_ms") val gestureStableMs: Int? = null,
    @SerializedName("extension_ratio") val extensionRatio: Double? = null,
    @SerializedName("fan_open_ratio") val fanOpenRatio: Double? = null,
    @SerializedName("fan_close_ratio") val fanCloseRatio: Double? = null,
    @SerializedName("claw_fist_ratio") val clawFistRatio: Double? = null,
    @SerializedName("claw_straight_ratio") val clawStraightRatio: Double? = null,
    @SerializedName("thumb_touch_distance") val thumbTouchDistance: Double? = null,
    @SerializedName("piano_touch_distance") val pianoTouchDistance: Double? = null,
    @SerializedName("wall_stable_frames") val wallStableFrames: Int? = null,
    @SerializedName("wall_lift_delta") val wallLiftDelta: Double? = null,
    @SerializedName("wall_thumb_delta") val wallThumbDelta: Double? = null,
    @SerializedName("wall_release_delta") val wallReleaseDelta: Double? = null,
    @SerializedName("wall_thumb_release_delta") val wallThumbReleaseDelta: Double? = null,
    @SerializedName("wall_down_delta") val wallDownDelta: Double? = null,
)

data class SessionTemplateDto(
    @SerializedName("seq_no") val seqNo: Int = 0,
    val title: String? = null,
    @SerializedName("time_of_day") val timeOfDay: String? = null,
    val exercises: List<SessionExerciseDto> = emptyList(),
)

data class SessionExerciseDto(
    @SerializedName("exercise_id") val exerciseId: String = "",
    @SerializedName("order_in_session") val orderInSession: Int = 0,
)

data class PlannedSessionDto(
    val date: String? = null,
    @SerializedName("time_of_day") val timeOfDay: String? = null,
    val exercises: List<SessionExerciseDto> = emptyList(),
)

data class AssignedProgram(
    val template: RehabProgramTemplate,
    val settings: ProgramSettings,
    val startDate: LocalDate,
    val assignmentId: String? = null,
)

object AssignedProgramMapper {
    private val complexKeys = linkedMapOf(
        "morning" to ComplexType.MORNING,
        "day" to ComplexType.DAY,
        "evening" to ComplexType.EVENING,
    )
    private val complexTitles = linkedMapOf(
        "morning" to "Утренний комплекс",
        "day" to "Дневной комплекс",
        "evening" to "Вечерний комплекс",
    )
    private val exerciseNames = RehabProgramCatalog.STROKE_REHABILITATION
        .exerciseIds
        .zip(RehabProgramCatalog.STROKE_REHABILITATION.exerciseNames)
        .toMap()

    fun map(overview: PatientOverviewResponse): AssignedProgram? {
        val detail = overview.program ?: return null
        val assignment = detail.assignment ?: return null
        val apiSettings = assignment.settings
        val durationDays = apiSettings?.durationDays?.coerceIn(1, 365)
            ?: assignment.periodWeeks?.times(7)?.coerceIn(1, 365)
            ?: 120

        val enabledComplexes = apiSettings?.complexes
            ?.filter { (_, complex) -> complex.enabled && complex.exercises.isNotEmpty() }
            .orEmpty()
        val exercises = when {
            enabledComplexes.isNotEmpty() -> enabledComplexes.values
                .flatMap { it.exercises }
                .distinctBy { it.exerciseId }
                .withMeasurementLast { it.exerciseId }
            !apiSettings?.exercises.isNullOrEmpty() -> apiSettings?.exercises.orEmpty()
                .distinctBy { it.exerciseId }
                .withMeasurementLast { it.exerciseId }
            else -> fallbackExercises(detail)
        }
        if (exercises.isEmpty()) return null

        val exerciseIds = exercises.map { it.exerciseId }
        val complexes = if (enabledComplexes.isNotEmpty()) {
            enabledComplexes.map { (slot, complex) ->
                ProgramComplex(
                    key = complexKeys[slot] ?: ComplexType.MORNING,
                    title = complexTitles[slot] ?: "Комплекс",
                    exerciseIds = complex.exercises.map { it.exerciseId }.withMeasurementLast { it },
                )
            }
        } else {
            listOf(
                ProgramComplex(ComplexType.MORNING, complexTitles.getValue("morning"), exerciseIds),
                ProgramComplex(ComplexType.EVENING, complexTitles.getValue("evening"), exerciseIds),
            )
        }

        val startDate = assignment.startsOn.toLocalDate()
            ?: detail.plannedSessions.firstNotNullOfOrNull { it.date.toLocalDate() }
            ?: LocalDate.now()
        val description = "Назначено врачом: " +
            complexes.joinToString(", ") { it.title } + ". $durationDays дней."

        return AssignedProgram(
            template = RehabProgramTemplate(
                id = assignment.id,
                title = assignment.title.ifBlank { "Назначенная программа" },
                description = description,
                durationDays = durationDays,
                exerciseIds = exerciseIds,
                exerciseNames = exerciseIds.map(::exerciseName),
                complexes = complexes,
            ),
            settings = ProgramSettings(
                durationDays = durationDays,
                exercises = exercises.map(::toExerciseSettings),
            ),
            startDate = startDate,
            assignmentId = assignment.id,
        )
    }

    private fun fallbackExercises(detail: ProgramDetailDto): List<ExerciseSettingsDto> {
        val fromTemplates = detail.templates
            .flatMap { it.exercises }
            .sortedBy { it.orderInSession }
            .map { ExerciseSettingsDto(exerciseId = it.exerciseId) }
        if (fromTemplates.isNotEmpty()) {
            return fromTemplates.distinctBy { it.exerciseId }.withMeasurementLast { it.exerciseId }
        }
        return detail.plannedSessions
            .flatMap { it.exercises }
            .distinctBy { it.exerciseId }
            .map { ExerciseSettingsDto(exerciseId = it.exerciseId) }
            .withMeasurementLast { it.exerciseId }
    }

    private fun toExerciseSettings(dto: ExerciseSettingsDto): ExerciseSettings {
        val difficulty = DifficultyLevel.from(dto.difficulty)
        return ExerciseSettings(
            exerciseId = dto.exerciseId,
            name = dto.name?.takeIf { it.isNotBlank() } ?: exerciseName(dto.exerciseId),
            sets = dto.sets?.coerceIn(1, 20) ?: 2,
            reps = dto.reps?.coerceIn(1, 50) ?: 5,
            restSeconds = dto.restSeconds?.coerceIn(0, 300) ?: 10,
            difficulty = difficulty,
            useCustomThresholds = dto.useCustomThresholds ?: false,
            customThresholds = dto.customThresholds
                ?.let { thresholds(it, difficulty) }
                ?: ExerciseThresholds.forDifficulty(difficulty),
        )
    }

    private fun thresholds(
        dto: ExerciseThresholdsDto,
        difficulty: DifficultyLevel,
    ): ExerciseThresholds {
        val defaults = ExerciseThresholds.forDifficulty(difficulty)
        fun ratio(value: Double?, fallback: Float) =
            value?.toFloat()?.coerceIn(0.1f, 10f) ?: fallback
        fun distance(value: Double?, fallback: Float) =
            value?.toFloat()?.coerceIn(0f, 1f) ?: fallback
        return ExerciseThresholds(
            gestureStableMs = dto.gestureStableMs?.coerceIn(50, 2000)
                ?: defaults.gestureStableMs,
            extensionRatio = ratio(dto.extensionRatio, defaults.extensionRatio),
            fanOpenRatio = ratio(dto.fanOpenRatio, defaults.fanOpenRatio),
            fanCloseRatio = ratio(dto.fanCloseRatio, defaults.fanCloseRatio),
            clawFistRatio = ratio(dto.clawFistRatio, defaults.clawFistRatio),
            clawStraightRatio = ratio(dto.clawStraightRatio, defaults.clawStraightRatio),
            thumbTouchDistance = distance(dto.thumbTouchDistance, defaults.thumbTouchDistance),
            pianoTouchDistance = distance(dto.pianoTouchDistance, defaults.pianoTouchDistance),
            wallStableFrames = dto.wallStableFrames?.coerceIn(1, 30)
                ?: defaults.wallStableFrames,
            wallLiftDelta = distance(dto.wallLiftDelta, defaults.wallLiftDelta),
            wallThumbDelta = distance(dto.wallThumbDelta, defaults.wallThumbDelta),
            wallReleaseDelta = distance(dto.wallReleaseDelta, defaults.wallReleaseDelta),
            wallThumbReleaseDelta = distance(
                dto.wallThumbReleaseDelta,
                defaults.wallThumbReleaseDelta,
            ),
            wallDownDelta = distance(dto.wallDownDelta, defaults.wallDownDelta),
        )
    }

    private fun exerciseName(id: String): String = exerciseNames[id] ?: "Упражнение $id"

    private fun String?.toLocalDate(): LocalDate? = this?.let {
        runCatching { LocalDate.parse(it) }.getOrNull()
    }
}
