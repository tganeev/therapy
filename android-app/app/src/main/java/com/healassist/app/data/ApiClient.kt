package com.healassist.app.data

import com.google.gson.FieldNamingPolicy
import com.google.gson.GsonBuilder
import com.google.gson.JsonParser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL

class ApiException(message: String, val code: Int = 0) : Exception(message)

object ApiClient {
    const val BASE_URL = "http://2.26.73.137/api/v1"

    private val gson = GsonBuilder()
        .setFieldNamingPolicy(FieldNamingPolicy.LOWER_CASE_WITH_UNDERSCORES)
        .create()

    suspend fun login(login: String, password: String): LoginResponse = withContext(Dispatchers.IO) {
        val body = gson.toJson(mapOf("login" to login, "password" to password))
        val json = request("POST", "/auth/login", token = null, body = body)
        gson.fromJson(json, LoginResponse::class.java) ?: throw ApiException("Пустой ответ сервера")
    }

    suspend fun changePassword(
        token: String,
        currentPassword: String,
        newPassword: String,
    ) = withContext(Dispatchers.IO) {
        val body = gson.toJson(PasswordChangeInput(currentPassword, newPassword))
        request("POST", "/patient/change-password", token = token, body = body)
        Unit
    }

    suspend fun patientOverview(token: String): PatientOverviewResponse =
        withContext(Dispatchers.IO) {
            val json = request("GET", "/patient/overview", token = token, body = null)
            gson.fromJson(json, PatientOverviewResponse::class.java)
                ?: throw ApiException("Пустой ответ сервера")
        }

    suspend fun saveSession(token: String, session: SessionUpload): SessionDto =
        withContext(Dispatchers.IO) {
            val json = request("POST", "/patient/sessions", token = token, body = gson.toJson(session))
            gson.fromJson(json, SessionDto::class.java)
                ?: throw ApiException("Пустой ответ сервера")
        }

    suspend fun markProgramInstalled(
        token: String,
        assignmentId: String,
    ): ProgramInstallDto = withContext(Dispatchers.IO) {
        val body = gson.toJson(ProgramInstallInput(assignmentId))
        val json = request("POST", "/patient/program/install", token = token, body = body)
        gson.fromJson(json, ProgramInstallDto::class.java)
            ?: throw ApiException("Пустой ответ сервера")
    }

    suspend fun chatMessages(token: String): List<ChatMessageDto> = withContext(Dispatchers.IO) {
        val json = request("GET", "/patient/messages", token = token, body = null)
        val messages = gson.fromJson(json, Array<ChatMessageDto>::class.java) ?: emptyArray()
        messages.toList()
    }

    suspend fun sendChatMessage(token: String, body: String): ChatMessageDto =
        withContext(Dispatchers.IO) {
            val json = request(
                "POST",
                "/patient/messages",
                token = token,
                body = gson.toJson(ChatMessageInput(body)),
            )
            gson.fromJson(json, ChatMessageDto::class.java)
                ?: throw ApiException("Пустой ответ сервера")
        }

    private fun request(
method: String, path: String, token: String?, body: String?): String {
        val connection = URL("$BASE_URL$path").openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.connectTimeout = TIMEOUT_MS
            connection.readTimeout = TIMEOUT_MS
            connection.setRequestProperty("Accept", "application/json")
            if (token != null) {
                connection.setRequestProperty("Authorization", "Bearer $token")
            }
            if (body != null) {
                connection.setRequestProperty("Content-Type", "application/json")
                connection.doOutput = true
                connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            }

            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val message = if (code == 401 && token != null) {
                    "Сессия истекла. Войдите снова."
                } else {
                    errorMessage(text, code)
                }
                throw ApiException(message, code)
            }
            return text
        } catch (e: SocketTimeoutException) {
            throw ApiException("Сервер недоступен. Проверьте соединение.", 0)
        } catch (e: java.io.IOException) {
            throw ApiException("Ошибка сети: ${e.message ?: "неизвестная ошибка"}", 0)
        } finally {
            connection.disconnect()
        }
    }

    private fun errorMessage(text: String, code: Int): String = try {
        val detail = JsonParser.parseString(text).asJsonObject.get("detail")
        when {
            detail == null || detail.isJsonNull -> "Ошибка сервера ($code)"
            detail.isJsonPrimitive -> detail.asString
            detail.isJsonArray -> detail.asJsonArray.joinToString("; ") { item ->
                if (item.isJsonObject && item.asJsonObject.has("msg")) {
                    item.asJsonObject.get("msg").asString
                } else {
                    item.toString()
                }
            }
            else -> detail.toString()
        }
    } catch (_: Exception) {
        "Ошибка сервера ($code)"
    }

    private const val TIMEOUT_MS = 15_000
}
