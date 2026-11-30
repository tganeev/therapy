package com.healassist.app.data

import androidx.room.withTransaction
import java.time.LocalDate
import java.time.ZoneOffset
import java.util.UUID

data class ProgramComplex(
    val key: String,
    val title: String,
    val exerciseIds: List<String>,
)

data class RehabProgramTemplate(
    val id: String,
    val title: String,
    val description: String,
    val durationDays: Int,
    val exerciseIds: List<String>,
    val exerciseNames: List<String> = emptyList(),
    val isAvailable: Boolean = true,
    val complexes: List<ProgramComplex> = listOf(
        ProgramComplex(ComplexType.MORNING, "Утренний комплекс", exerciseIds),
        ProgramComplex(ComplexType.EVENING, "Вечерний комплекс", exerciseIds),
    ),
)

object RehabProgramCatalog {
    val STROKE_REHABILITATION = RehabProgramTemplate(
        id = "stroke-rehabilitation-120",
        title = "Реабилитация после инсульта",
        description = "120-дневная программа восстановления мелкой моторики рук. " +
            "Каждый день включает утренний и вечерний комплексы из 7 заданий.",
        durationDays = 120,
        exerciseIds = listOf("ex1", "ex2", "ex3", "ex4", "ex5", "ex6", MEASUREMENT_EXERCISE_ID),
        exerciseNames = listOf(
            "Сжатие кулака",
            "Веер",
            "Когти",
            "Подушечки",
            "Стена",
            "Пианино",
            "Замер давления и пульса",
        ),
    )

    val all: List<RehabProgramTemplate> = listOf(
        STROKE_REHABILITATION,
    )
}

object ProgramInstaller {
    suspend fun install(
        db: PoseCounterDatabase,
        template: RehabProgramTemplate,
        settings: ProgramSettings,
        startDate: LocalDate,
        patientId: String,
    ): RehabProgramEntity {
        val durationDays = settings.durationDays.coerceAtLeast(1)
        val startUtc = startDate.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
        val lastDate = startDate.plusDays((durationDays - 1).toLong())
        val endUtc = lastDate.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()

        val programId = "${template.id}_$patientId"
        val exerciseIds = template.exerciseIds.withMeasurementLast { it }
        val complexExercises = template.complexes.map { complex ->
            complex.copy(exerciseIds = complex.exerciseIds.withMeasurementLast { it })
        }
        return db.withTransaction {
            db.rehabProgramDao().getActive(patientId).forEach { existing ->
                db.programExerciseDao().deleteForProgram(existing.id)
            }
            db.scheduledExerciseDao().deleteForPatient(patientId)
            db.rehabProgramDao().deleteForPatient(patientId)

            val program = RehabProgramEntity(
                id = programId,
                patientId = patientId,
                title = template.title,
                description = template.description,
                startDate = startUtc,
                endDate = endUtc,
                status = "ACTIVE",
            )
            db.rehabProgramDao().upsert(program)

            val exercises = exerciseIds.mapIndexed { index, exerciseId ->
                val exerciseSettings = settings.exercise(exerciseId)
                ProgramExerciseEntity(
                    id = exerciseId,
                    programId = program.id,
                    exerciseType = if (isMeasurementExercise(exerciseId)) "MEASUREMENT" else "FINGER",
                    targetReps = exerciseSettings.reps,
                    targetSets = exerciseSettings.sets,
                    restSeconds = exerciseSettings.restSeconds,
                    orderIndex = index,
                    durationDays = durationDays,
                )
            }
            db.programExerciseDao().upsertAll(exercises)

            val scheduled = ArrayList<ScheduledExerciseEntity>(
                durationDays * exerciseIds.size * complexExercises.size
            )
            for (day in 0 until durationDays) {
                val dateUtc = startDate.plusDays(day.toLong())
                    .atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
                for (complex in complexExercises) {
                    for (exerciseId in complex.exerciseIds) {
                        scheduled += ScheduledExerciseEntity(
                            id = UUID.randomUUID().toString(),
                            patientId = patientId,
                            exerciseId = exerciseId,
                            scheduledDate = dateUtc,
                            complexType = complex.key,
                            status = ScheduledStatus.PLANNED,
                        )
                    }
                }
            }
            db.scheduledExerciseDao().upsertAll(scheduled)

            program
        }
    }
}
