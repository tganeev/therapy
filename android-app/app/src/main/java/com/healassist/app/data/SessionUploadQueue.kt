package com.healassist.app.data

import android.content.Context
import com.google.gson.FieldNamingPolicy
import com.google.gson.GsonBuilder
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

object SessionUploadQueue {
    private val gson = GsonBuilder()
        .setFieldNamingPolicy(FieldNamingPolicy.LOWER_CASE_WITH_UNDERSCORES)
        .create()
    private val mutex = Mutex()

    suspend fun enqueue(context: Context, patientId: String, session: SessionUpload) {
        val db = PoseCounterDatabase.get(context)
        db.pendingSessionUploadDao().upsert(
            PendingSessionUploadEntity(
                id = session.id,
                patientId = patientId,
                payloadJson = gson.toJson(session),
            ),
        )
    }

    suspend fun flush(context: Context, token: String, patientId: String): FlushResult = mutex.withLock {
        val db = PoseCounterDatabase.get(context)
        val pending = db.pendingSessionUploadDao().getForPatient(patientId)
        var uploaded = 0
        var firstError: String? = null
        for (item in pending) {
            val upload = try {
                gson.fromJson(item.payloadJson, SessionUpload::class.java)
            } catch (e: Exception) {
                db.pendingSessionUploadDao().delete(item.id)
                continue
            }
            try {
                ApiClient.saveSession(token, upload)
                db.pendingSessionUploadDao().delete(item.id)
                uploaded++
            } catch (e: Exception) {
                firstError = e.message ?: firstError
                break
            }
        }
        FlushResult(
            uploaded = uploaded,
            remaining = db.pendingSessionUploadDao().countForPatient(patientId),
            error = firstError,
        )
    }

    data class FlushResult(
        val uploaded: Int,
        val remaining: Int,
        val error: String? = null,
    )
}
