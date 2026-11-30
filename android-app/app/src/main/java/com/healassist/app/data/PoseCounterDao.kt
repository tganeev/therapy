package com.healassist.app.data

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query

@Dao
interface RehabProgramDao {
    @Query("SELECT * FROM rehab_program WHERE status = 'ACTIVE' AND patientId = :patientId ORDER BY startDate DESC")
    suspend fun getActive(patientId: String): List<RehabProgramEntity>

    @Query("SELECT * FROM rehab_program WHERE id = :id LIMIT 1")
    suspend fun findById(id: String): RehabProgramEntity?

    @Query("SELECT * FROM rehab_program ORDER BY startDate DESC LIMIT 1")
    suspend fun getLatest(): RehabProgramEntity?

    @Query("DELETE FROM rehab_program WHERE patientId = :patientId")
    suspend fun deleteForPatient(patientId: String)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(program: RehabProgramEntity)
}

@Dao
interface ProgramExerciseDao {
    @Query("SELECT * FROM program_exercise WHERE programId = :programId ORDER BY orderIndex ASC")
    suspend fun getForProgram(programId: String): List<ProgramExerciseEntity>

    @Query("SELECT * FROM program_exercise WHERE id = :id LIMIT 1")
    suspend fun findById(id: String): ProgramExerciseEntity?

    @Query("DELETE FROM program_exercise WHERE programId = :programId")
    suspend fun deleteForProgram(programId: String)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(exercises: List<ProgramExerciseEntity>)
}

@Dao
interface ScheduledExerciseDao {
    @Query("""
        SELECT se.* FROM scheduled_exercise se
        INNER JOIN program_exercise pe ON se.exerciseId = pe.id
        WHERE se.scheduledDate = :date AND se.patientId = :patientId
        ORDER BY pe.orderIndex ASC
    """)
    suspend fun getForDate(date: Long, patientId: String): List<ScheduledExerciseEntity>

    @Query("SELECT * FROM scheduled_exercise WHERE patientId = :patientId ORDER BY scheduledDate DESC")
    suspend fun getAllForPatient(patientId: String): List<ScheduledExerciseEntity>

    @Query("DELETE FROM scheduled_exercise WHERE patientId = :patientId")
    suspend fun deleteForPatient(patientId: String)

    @Query("UPDATE scheduled_exercise SET status = :status, sessionId = :sessionId, updatedAt = :now WHERE id = :id")
    suspend fun markStatus(id: String, status: String, sessionId: String?, now: Long = System.currentTimeMillis())

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: ScheduledExerciseEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<ScheduledExerciseEntity>)
}

@Dao
interface ExerciseSessionDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(session: ExerciseSessionEntity)

    @Query("SELECT * FROM exercise_session WHERE patientId = :patientId ORDER BY startedAt DESC")
    suspend fun getAllForPatient(patientId: String): List<ExerciseSessionEntity>
}

@Dao
interface PendingSessionUploadDao {
    @Query("SELECT * FROM pending_session_upload WHERE patientId = :patientId ORDER BY createdAt ASC")
    suspend fun getForPatient(patientId: String): List<PendingSessionUploadEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: PendingSessionUploadEntity)

    @Query("DELETE FROM pending_session_upload WHERE id = :id")
    suspend fun delete(id: String)

    @Query("SELECT COUNT(*) FROM pending_session_upload WHERE patientId = :patientId")
    suspend fun countForPatient(patientId: String): Int
}
