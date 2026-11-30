package com.healassist.app.ui.calendar

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.healassist.app.data.*
import com.healassist.app.data.SessionUploadQueue
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

fun blockedSessionDate(
    onlyCurrentDate: Boolean,
    selectedDate: LocalDate,
    currentDate: LocalDate = LocalDate.now(),
): LocalDate? = if (onlyCurrentDate && selectedDate != currentDate) selectedDate else null

fun sessionLaunchMessage(date: LocalDate): String =
    "Запуск комплекса будет возможен только " +
        date.format(DateTimeFormatter.ofPattern("d MMMM yyyy", Locale("ru")))

class CalendarViewModel(app: Application) : AndroidViewModel(app) {
    private val db = PoseCounterDatabase.get(app)
    private val scheduledDao = db.scheduledExerciseDao()
    private val sessionStore = AuthSessionStore(app)
    private val patientPreferences = PatientPreferences(app)

    private val _selectedDate = MutableStateFlow(LocalDate.now())
    val selectedDate: StateFlow<LocalDate> = _selectedDate

    private val _onlyCurrentDate = MutableStateFlow(patientPreferences.onlyCurrentDate())
    val onlyCurrentDate: StateFlow<Boolean> = _onlyCurrentDate

    private val _dailyExercises = MutableStateFlow<List<ScheduledExerciseEntity>>(emptyList())
    val dailyExercises: StateFlow<List<ScheduledExerciseEntity>> = _dailyExercises

    init {
        viewModelScope.launch(Dispatchers.IO) {
            loadForDate(LocalDate.now())
        }
        refreshDateRestriction()
    }

    fun refreshDateRestriction() {
        val session = sessionStore.current() ?: return
        viewModelScope.launch(Dispatchers.IO) {
            try {
                SessionUploadQueue.flush(getApplication(), session.token, session.patientId)
            } catch (_: Exception) {
            }
            try {
                val overview = ApiClient.patientOverview(session.token)
                patientPreferences.saveOnlyCurrentDate(overview.onlyCurrentDate)
                _onlyCurrentDate.value = overview.onlyCurrentDate
            } catch (e: Exception) {
                _onlyCurrentDate.value = patientPreferences.onlyCurrentDate()
            }
        }
    }

    fun selectDate(date: LocalDate) {
        _selectedDate.value = date
        viewModelScope.launch(Dispatchers.IO) { loadForDate(date) }
    }

    fun refresh() {
        viewModelScope.launch(Dispatchers.IO) {
            loadForDate(_selectedDate.value)
        }
    }

    private suspend fun loadForDate(date: LocalDate) {
        val dateUtc = date.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
        _dailyExercises.value = scheduledDao.getForDate(
            dateUtc,
            sessionStore.current()?.patientId.orEmpty(),
        )
    }
}