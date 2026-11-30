package com.healassist.app.data

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

@Database(
    entities = [
        RehabProgramEntity::class,
        ProgramExerciseEntity::class,
        ScheduledExerciseEntity::class,
        ExerciseSessionEntity::class,
        AppLogEntity::class,
        ChatMessageEntity::class,
        PendingSessionUploadEntity::class,
    ],
    version = 5,
    exportSchema = false,
)
abstract class PoseCounterDatabase : RoomDatabase() {
    abstract fun rehabProgramDao(): RehabProgramDao
    abstract fun programExerciseDao(): ProgramExerciseDao
    abstract fun scheduledExerciseDao(): ScheduledExerciseDao
    abstract fun exerciseSessionDao(): ExerciseSessionDao
    abstract fun appLogDao(): AppLogDao
    abstract fun chatMessageDao(): ChatMessageDao
    abstract fun pendingSessionUploadDao(): PendingSessionUploadDao

    companion object {
        @Volatile
        private var INSTANCE: PoseCounterDatabase? = null

        private val MIGRATION_3_4 = object : Migration(3, 4) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    "CREATE TABLE IF NOT EXISTS `chat_message` (" +
                        "`id` TEXT NOT NULL, " +
                        "`patientId` TEXT NOT NULL, " +
                        "`senderId` TEXT NOT NULL, " +
                        "`senderRole` TEXT NOT NULL, " +
                        "`body` TEXT NOT NULL, " +
                        "`createdAt` TEXT NOT NULL, " +
                        "PRIMARY KEY(`id`))",
                )
                db.execSQL(
                    "CREATE INDEX IF NOT EXISTS `index_chat_message_patientId` " +
                        "ON `chat_message` (`patientId`)",
                )
                db.execSQL(
                    "CREATE INDEX IF NOT EXISTS `index_chat_message_createdAt` " +
                        "ON `chat_message` (`createdAt`)",
                )
            }
        }

        private val MIGRATION_4_5 = object : Migration(4, 5) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    "CREATE TABLE IF NOT EXISTS `pending_session_upload` (" +
                        "`id` TEXT NOT NULL, " +
                        "`patientId` TEXT NOT NULL, " +
                        "`payloadJson` TEXT NOT NULL, " +
                        "`createdAt` INTEGER NOT NULL, " +
                        "PRIMARY KEY(`id`))",
                )
                db.execSQL(
                    "CREATE INDEX IF NOT EXISTS `index_pending_session_upload_patientId` " +
                        "ON `pending_session_upload` (`patientId`)",
                )
            }
        }

        fun get(context: Context): PoseCounterDatabase =
            INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    PoseCounterDatabase::class.java,
                    "heal_assist.db",
                )
                    .addMigrations(MIGRATION_3_4, MIGRATION_4_5)
                    .fallbackToDestructiveMigration()
                    .build()
                    .also { INSTANCE = it }
            }
    }
}
