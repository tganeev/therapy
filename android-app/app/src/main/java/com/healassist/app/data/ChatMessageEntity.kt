package com.healassist.app.data

import androidx.room.Dao
import androidx.room.Entity
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query

@Entity(
    tableName = "chat_message",
    indices = [Index("patientId"), Index("createdAt")],
)
data class ChatMessageEntity(
    @PrimaryKey val id: String,
    val patientId: String,
    val senderId: String,
    val senderRole: String,
    val body: String,
    val createdAt: String,
) {
    fun toDto(): ChatMessageDto = ChatMessageDto(
        id = id,
        patientId = patientId,
        senderId = senderId,
        senderRole = senderRole,
        body = body,
        createdAt = createdAt,
    )

    companion object {
        fun from(dto: ChatMessageDto, patientId: String): ChatMessageEntity = ChatMessageEntity(
            id = dto.id,
            patientId = patientId,
            senderId = dto.senderId,
            senderRole = dto.senderRole,
            body = dto.body,
            createdAt = dto.createdAt,
        )
    }
}

@Dao
interface ChatMessageDao {
    @Query("SELECT * FROM chat_message WHERE patientId = :patientId ORDER BY createdAt ASC")
    suspend fun getForPatient(patientId: String): List<ChatMessageEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<ChatMessageEntity>)

    @Query("DELETE FROM chat_message WHERE patientId = :patientId")
    suspend fun deleteForPatient(patientId: String)
}
