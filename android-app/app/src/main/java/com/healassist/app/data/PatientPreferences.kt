package com.healassist.app.data

import android.content.Context

enum class TrainingMode {
    ASSIGNED,
    SELF_DIRECTED,
}

class PatientPreferences(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(
        PREFS_NAME,
        Context.MODE_PRIVATE,
    )

    fun mode(): TrainingMode = when (prefs.getString(KEY_MODE, null)) {
        "SELF_DIRECTED" -> TrainingMode.SELF_DIRECTED
        else -> TrainingMode.ASSIGNED
    }

    fun saveMode(mode: TrainingMode) {
        prefs.edit().putString(KEY_MODE, mode.name).apply()
    }

    fun onlyCurrentDate(): Boolean = prefs.getBoolean(KEY_ONLY_CURRENT_DATE, true)

    fun saveOnlyCurrentDate(value: Boolean) {
        prefs.edit().putBoolean(KEY_ONLY_CURRENT_DATE, value).apply()
    }

    private companion object {
        const val PREFS_NAME = "patient_preferences"
        const val KEY_MODE = "training_mode"
        const val KEY_ONLY_CURRENT_DATE = "only_current_date"
    }
}
