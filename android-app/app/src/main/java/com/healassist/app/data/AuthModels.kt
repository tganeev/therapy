package com.healassist.app.data

import com.google.gson.annotations.SerializedName

data class LoginResponse(
    @SerializedName("access_token") val accessToken: String,
    val role: String,
    @SerializedName("full_name") val fullName: String,
    @SerializedName("patient_id") val patientId: String?,
)

data class PasswordChangeInput(
    @SerializedName("current_password") val currentPassword: String,
    @SerializedName("new_password") val newPassword: String,
)

data class AuthSession(
    val token: String,
    val patientId: String,
    val login: String,
    val fullName: String,
) {
    companion object {
        fun from(response: LoginResponse, login: String): AuthSession {
            require(response.role == "patient") {
                "В мобильном приложении доступен только вход пациента."
            }
            require(!response.patientId.isNullOrBlank()) {
                "В ответе сервера нет идентификатора пациента."
            }
            return AuthSession(
                token = response.accessToken,
                patientId = response.patientId,
                login = login,
                fullName = response.fullName,
            )
        }
    }
}
