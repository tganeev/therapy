package com.healassist.app.ui.auth

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.healassist.app.data.ApiClient
import com.healassist.app.data.AuthSession
import com.healassist.app.data.AuthSessionStore
import com.healassist.app.data.CredentialStore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

class LoginViewModel(app: Application) : AndroidViewModel(app) {
    private val sessionStore = AuthSessionStore(app)
    private val credentialStore = CredentialStore(app)

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading

    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error

    private val _session = MutableStateFlow<AuthSession?>(null)
    val session: StateFlow<AuthSession?> = _session

    fun login(login: String, password: String, remember: Boolean) {
        if (_isLoading.value) return
        val cleanLogin = login.trim()
        if (cleanLogin.isBlank() || password.isBlank()) {
            _error.value = "Введите логин и пароль"
            return
        }
        _isLoading.value = true
        _error.value = null
        viewModelScope.launch {
            try {
                val response = ApiClient.login(cleanLogin, password)
                val authenticated = AuthSession.from(response, cleanLogin)
                sessionStore.save(authenticated)
                if (remember) {
                    credentialStore.save(cleanLogin, password)
                } else {
                    credentialStore.clear()
                }
                _session.value = authenticated
            } catch (e: Exception) {
                _error.value = e.message ?: "Не удалось войти"
            } finally {
                _isLoading.value = false
            }
        }
    }
}
