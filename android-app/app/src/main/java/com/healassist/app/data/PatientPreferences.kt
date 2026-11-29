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

    fun mode(patientId: String): TrainingMode = when (prefs.getString(keyMode(patientId), null)) {
        "SELF_DIRECTED" -> TrainingMode.SELF_DIRECTED
        else -> TrainingMode.ASSIGNED
    }

    fun saveMode(patientId: String, mode: TrainingMode) {
        prefs.edit().putString(keyMode(patientId), mode.name).apply()
    }

    fun onlyCurrentDate(): Boolean = prefs.getBoolean(KEY_ONLY_CURRENT_DATE, true)

    fun saveOnlyCurrentDate(value: Boolean) {
        prefs.edit().putBoolean(KEY_ONLY_CURRENT_DATE, value).apply()
    }

    private fun keyMode(patientId: String): String = "mode_$patientId"

    private companion object {
        const val PREFS_NAME = "patient_preferences"
        const val KEY_ONLY_CURRENT_DATE = "only_current_date"
    }
}
