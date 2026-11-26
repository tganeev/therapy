package com.healassist.app.data

import android.content.Context
import androidx.core.content.edit

class AuthSessionStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(
        PREFS_NAME,
        Context.MODE_PRIVATE,
    )

    fun save(session: AuthSession) {
        prefs.edit {
            putString(KEY_TOKEN, session.token)
            putString(KEY_PATIENT_ID, session.patientId)
            putString(KEY_LOGIN, session.login)
            putString(KEY_FULL_NAME, session.fullName)
        }
    }

    fun current(): AuthSession? {
        val token = prefs.getString(KEY_TOKEN, null) ?: return null
        val patientId = prefs.getString(KEY_PATIENT_ID, null) ?: return null
        return AuthSession(
            token = token,
            patientId = patientId,
            login = prefs.getString(KEY_LOGIN, null).orEmpty(),
            fullName = prefs.getString(KEY_FULL_NAME, null).orEmpty(),
        )
    }

    fun clear() {
        prefs.edit { clear() }
    }

    private companion object {
        const val PREFS_NAME = "auth_session"
        const val KEY_TOKEN = "token"
        const val KEY_PATIENT_ID = "patient_id"
        const val KEY_LOGIN = "login"
        const val KEY_FULL_NAME = "full_name"
    }
}
