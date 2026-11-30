package com.healassist.app.data

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "pending_session_upload",
    indices = [Index("patientId")],
)
data class PendingSessionUploadEntity(
    @PrimaryKey val id: String,
    val patientId: String,
    val payloadJson: String,
    val createdAt: Long = System.currentTimeMillis(),
)
