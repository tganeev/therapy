package com.healassist.app.data

const val MEASUREMENT_EXERCISE_ID = "ex7"

fun isMeasurementExercise(exerciseId: String): Boolean = exerciseId == MEASUREMENT_EXERCISE_ID

enum class ExerciseType {
    FINGER, SQUAT, MEASUREMENT
}

data class ExerciseModel(
    val id: String,
    val name: String,
    val instruction: String,
    val targetSets: Int,
    val repsPerSet: Int,
    val restBetweenSetsSec: Int,
    val type: ExerciseType
)