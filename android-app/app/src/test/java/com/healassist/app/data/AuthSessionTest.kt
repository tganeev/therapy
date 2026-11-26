package com.healassist.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AuthSessionTest {
    @Test
    fun patientLoginIsAccepted() {
        val session = AuthSession.from(
            LoginResponse(
                accessToken = "token",
                role = "patient",
                fullName = "kindstep",
                patientId = "patient-1",
            ),
            login = "kindstep",
        )

        assertEquals("token", session.token)
        assertEquals("patient-1", session.patientId)
        assertEquals("kindstep", session.login)
    }

    @Test
    fun doctorLoginIsRejected() {
        val error = runCatching {
            AuthSession.from(
                LoginResponse(
                    accessToken = "token",
                    role = "doctor",
                    fullName = "Admin",
                    patientId = null,
                ),
                login = "admin",
            )
        }.exceptionOrNull()

        assertTrue(error is IllegalArgumentException)
        assertTrue(error!!.message!!.contains("только вход пациента"))
    }
}
