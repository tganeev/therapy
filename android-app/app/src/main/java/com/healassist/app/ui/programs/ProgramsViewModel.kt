package com.healassist.app.ui.programs

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.healassist.app.data.ApiClient
import com.healassist.app.data.AssignedProgram
import com.healassist.app.data.AssignedProgramMapper
import com.healassist.app.data.AuthSessionStore
import com.healassist.app.data.PoseCounterDatabase
import com.healassist.app.data.ProgramInstaller
import com.healassist.app.data.ProgramSettings
import com.healassist.app.data.RehabProgramEntity
import com.healassist.app.data.RehabProgramTemplate
import com.healassist.app.utils.AppLogger
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate

class ProgramsViewModel(app: Application) : AndroidViewModel(app) {
    private val db = PoseCounterDatabase.get(app)
    private val sessionStore = AuthSessionStore(app)

    private val _installedProgram = MutableStateFlow<RehabProgramEntity?>(null)
    val installedProgram: StateFlow<RehabProgramEntity?> = _installedProgram

    private val _isInstalling = MutableStateFlow(false)
    val isInstalling: StateFlow<Boolean> = _isInstalling

    private val _assignedProgram = MutableStateFlow<AssignedProgram?>(null)
    val assignedProgram: StateFlow<AssignedProgram?> = _assignedProgram

    private val _isAssignedLoading = MutableStateFlow(false)
    val isAssignedLoading: StateFlow<Boolean> = _isAssignedLoading

    private val _assignedError = MutableStateFlow<String?>(null)
    val assignedError: StateFlow<String?> = _assignedError

    init {
        refresh()
        refreshAssigned()
    }

    fun refresh() {
        val patientId = sessionStore.current()?.patientId.orEmpty()
        viewModelScope.launch {
            _installedProgram.value = withContext(Dispatchers.IO) {
                db.rehabProgramDao().getActive(patientId).firstOrNull()
            }
        }
    }

    fun refreshAssigned() {
        if (_isAssignedLoading.value) return
        val session = sessionStore.current()
        if (session == null) {
            _assignedError.value = "Войдите как пациент, чтобы увидеть назначенную программу"
            return
        }
        _isAssignedLoading.value = true
        _assignedError.value = null
        viewModelScope.launch {
            try {
                val overview = ApiClient.patientOverview(session.token)
                _assignedProgram.value = AssignedProgramMapper.map(overview)
                if (_assignedProgram.value == null) {
                    _assignedError.value = "Назначенной программы пока нет"
                }
            } catch (e: Exception) {
                AppLogger.log("PROGRAM", "Assigned program load failed: ${e.message}")
                _assignedError.value = e.message ?: "Не удалось загрузить программу"
            } finally {
                _isAssignedLoading.value = false
            }
        }
    }

    fun install(
        template: RehabProgramTemplate,
        settings: ProgramSettings,
        startDate: LocalDate,
        assignmentId: String? = null,
        onResult: (Boolean) -> Unit,
    ) {
        if (_isInstalling.value) return
        _isInstalling.value = true
        viewModelScope.launch {
            val success = withContext(Dispatchers.IO) {
                try {
                    val session = sessionStore.current()
                        ?: throw IllegalStateException("Нет активной сессии пациента")
                    ProgramInstaller.install(db, template, settings, startDate, session.patientId)
                    AppLogger.log(
                        "PROGRAM",
                        "Installed ${template.id} from $startDate for ${settings.durationDays} days"
                    )
                    if (assignmentId != null) {
                        ApiClient.markProgramInstalled(session.token, assignmentId)
                        AppLogger.log("PROGRAM", "Marked assignment installed: $assignmentId")
                    }
                    true
                } catch (e: Exception) {
                    AppLogger.log("PROGRAM", "Install failed: ${e.message}")
                    false
                }
            }
            _installedProgram.value = withContext(Dispatchers.IO) {
                db.rehabProgramDao().getActive(sessionStore.current()?.patientId.orEmpty()).firstOrNull()
            }
            _isInstalling.value = false
            onResult(success)
        }
    }
}
