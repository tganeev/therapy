package com.healassist.app.ui.stats

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.healassist.app.data.AuthSessionStore
import com.healassist.app.data.PoseCounterDatabase
import com.healassist.app.data.ScheduledStatus
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class ExerciseStat(
    val exerciseId: String,
    val planned: Int,
    val done: Int,
    val sessions: Int,
    val reps: Int,
)

class StatsViewModel(app: Application) : AndroidViewModel(app) {
    private val db = PoseCounterDatabase.get(app)
    private val sessionStore = AuthSessionStore(app)

    private val _stats = MutableStateFlow<List<ExerciseStat>>(emptyList())
    val stats: StateFlow<List<ExerciseStat>> = _stats

    init {
        refresh()
    }

    fun refresh() {
        val patientId = sessionStore.current()?.patientId.orEmpty()
        viewModelScope.launch {
            _stats.value = withContext(Dispatchers.IO) {
                val scheduled = db.scheduledExerciseDao().getAllForPatient(patientId)
                val sessions = db.exerciseSessionDao().getAllForPatient(patientId)
                val ids = (scheduled.map { it.exerciseId } + sessions.map { it.exerciseId })
                    .distinct()
                    .sorted()
                ids.map { id ->
                    ExerciseStat(
                        exerciseId = id,
                        planned = scheduled.count { it.exerciseId == id },
                        done = scheduled.count {
                            it.exerciseId == id && it.status == ScheduledStatus.DONE
                        },
                        sessions = sessions.count { it.exerciseId == id },
                        reps = sessions.filter { it.exerciseId == id }.sumOf { it.completedReps },
                    )
                }
            }
        }
    }
}
