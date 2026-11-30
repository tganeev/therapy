package com.healassist.app.data

import com.google.gson.FieldNamingPolicy
import com.google.gson.GsonBuilder
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate

class AssignedProgramMapperTest {
    private val gson = GsonBuilder()
        .setFieldNamingPolicy(FieldNamingPolicy.LOWER_CASE_WITH_UNDERSCORES)
        .create()

    @Test
    fun mapsEnabledComplexesAndServerExerciseSettings() {
        val overview = gson.fromJson(
            """
            {
              "program": {
                "assignment": {
                  "id": "assignment-1",
                  "title": "Реабилитация после инсульта",
                  "period_weeks": 5,
                  "starts_on": "2026-11-26",
                  "settings": {
                    "duration_days": 30,
                    "complexes": {
                      "morning": {
                        "enabled": true,
                        "exercises": [
                          {"exercise_id": "ex1", "sets": 4, "reps": 7, "rest_seconds": 15,
                           "difficulty": "HARD", "use_custom_thresholds": false}
                        ]
                      },
                      "day": {
                        "enabled": true,
                        "exercises": [
                          {"exercise_id": "ex3", "sets": 3, "reps": 6, "rest_seconds": 20,
                           "difficulty": "EASY", "use_custom_thresholds": false}
                        ]
                      },
                      "evening": {"enabled": false, "exercises": []}
                    }
                  }
                },
                "templates": [],
                "planned_sessions": []
              }
            }
            """.trimIndent(),
            PatientOverviewResponse::class.java,
        )

        val assigned = AssignedProgramMapper.map(overview)!!

        assertEquals("assignment-1", assigned.template.id)
        assertEquals(30, assigned.template.durationDays)
        assertEquals(30, assigned.settings.durationDays)
        assertEquals(LocalDate.of(2026, 11, 26), assigned.startDate)
        assertEquals(2, assigned.template.complexes.size)
        assertEquals(ComplexType.MORNING, assigned.template.complexes[0].key)
        assertEquals(ComplexType.DAY, assigned.template.complexes[1].key)
        assertEquals(listOf("ex1"), assigned.template.complexes[0].exerciseIds)
        assertEquals(listOf("ex3"), assigned.template.complexes[1].exerciseIds)
        assertEquals(4, assigned.settings.exercise("ex1").sets)
        assertEquals(7, assigned.settings.exercise("ex1").reps)
        assertEquals(DifficultyLevel.HARD, assigned.settings.exercise("ex1").difficulty)
        assertEquals("Сжатие кулака", assigned.settings.exercise("ex1").name)
    }

    @Test
    fun keepsMeasurementExerciseLastWhenAssignmentOrderIsReversed() {
        val overview = gson.fromJson(
            """
            {
              "program": {
                "assignment": {
                  "id": "assignment-3",
                  "title": "Реабилитация после инсульта",
                  "period_weeks": 5,
                  "starts_on": "2026-11-26",
                  "settings": {
                    "duration_days": 30,
                    "complexes": {
                      "morning": {
                        "enabled": true,
                        "exercises": [
                          {"exercise_id": "ex7", "sets": 1, "reps": 1, "rest_seconds": 0,
                           "difficulty": "MEDIUM", "use_custom_thresholds": false},
                          {"exercise_id": "ex1", "sets": 4, "reps": 7, "rest_seconds": 15,
                           "difficulty": "HARD", "use_custom_thresholds": false}
                        ]
                      },
                      "day": {"enabled": false, "exercises": []},
                      "evening": {"enabled": false, "exercises": []}
                    }
                  }
                },
                "templates": [],
                "planned_sessions": []
              }
            }
            """.trimIndent(),
            PatientOverviewResponse::class.java,
        )

        val assigned = AssignedProgramMapper.map(overview)!!

        assertEquals(listOf("ex1", "ex7"), assigned.template.exerciseIds)
        assertEquals(listOf("ex1", "ex7"), assigned.template.complexes[0].exerciseIds)
        assertEquals(
            listOf("ex1", "ex7"),
            assigned.settings.exercises.map { it.exerciseId },
        )
    }

    @Test
    fun fallsBackToLegacyExercises() {
        val overview = gson.fromJson(
            """
            {
              "program": {
                "assignment": {
                  "id": "assignment-2",
                  "title": "Назначенная программа",
                  "period_weeks": 3,
                  "starts_on": "2026-12-01",
                  "settings": {
                    "exercises": [{"exercise_id": "ex6", "sets": 2, "reps": 5}]
                  }
                },
                "templates": [],
                "planned_sessions": []
              }
            }
            """.trimIndent(),
            PatientOverviewResponse::class.java,
        )

        val assigned = AssignedProgramMapper.map(overview)!!

        assertEquals(21, assigned.settings.durationDays)
        assertEquals(listOf("ex6"), assigned.template.exerciseIds)
        assertEquals(2, assigned.template.complexes.size)
        assertEquals(ComplexType.MORNING, assigned.template.complexes[0].key)
        assertEquals(ComplexType.EVENING, assigned.template.complexes[1].key)
    }
}
