package com.healassist.app.ui.auth

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.healassist.app.data.CredentialStore
import com.healassist.app.data.PatientPreferences
import com.healassist.app.data.TrainingMode
import com.healassist.app.ui.calendar.CalendarActivity

class LoginActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    LoginScreen(onAuthenticated = {
                        startActivity(Intent(this, CalendarActivity::class.java))
                        finish()
                    })
                }
            }
        }
    }
}

@Composable
private fun LoginScreen(
    onAuthenticated: () -> Unit,
    vm: LoginViewModel = viewModel(),
) {
    val context = LocalContext.current
    val credentialStore = remember { CredentialStore(context) }
    val patientPreferences = remember { PatientPreferences(context) }
    var login by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showSaveDialog by remember { mutableStateOf(false) }
    var selectedMode by remember { mutableStateOf(patientPreferences.mode()) }
    val loading by vm.isLoading.collectAsState()
    val error by vm.error.collectAsState()
    val session by vm.session.collectAsState()

    LaunchedEffect(Unit) {
        val saved = credentialStore.load()
        if (saved != null) {
            login = saved.login
            password = saved.password
        }
    }

    LaunchedEffect(session) {
        val current = session ?: return@LaunchedEffect
        if (current.patientId == LoginViewModel.SELF_DIRECTED_PATIENT_ID ||
            credentialStore.hasCredentials()
        ) {
            onAuthenticated()
        } else {
            showSaveDialog = true
        }
    }

    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            text = "Вход для пациента",
            style = MaterialTheme.typography.headlineMedium,
        )
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = if (selectedMode == TrainingMode.ASSIGNED) {
                "Используйте логин и пароль, выданные администратором."
            } else {
                "Самостоятельные занятия без учётной записи врача."
            },
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(modifier = Modifier.height(24.dp))
        if (selectedMode == TrainingMode.ASSIGNED) {
            OutlinedTextField(
                value = login,
                onValueChange = { login = it },
                label = { Text("Логин") },
                singleLine = true,
                enabled = !loading,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(modifier = Modifier.height(12.dp))
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Пароль") },
                singleLine = true,
                enabled = !loading,
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(modifier = Modifier.height(12.dp))
        }
        error?.let {
            Text(
                text = it,
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
            Spacer(modifier = Modifier.height(12.dp))
        }
        Text(
            text = "Заниматься",
            style = MaterialTheme.typography.titleMedium,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(modifier = Modifier.height(4.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            RadioButton(
                selected = selectedMode == TrainingMode.ASSIGNED,
                onClick = { selectedMode = TrainingMode.ASSIGNED },
            )
            Text("По назначению")
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            RadioButton(
                selected = selectedMode == TrainingMode.SELF_DIRECTED,
                onClick = { selectedMode = TrainingMode.SELF_DIRECTED },
            )
            Text("Самостоятельно")
        }
        Spacer(modifier = Modifier.height(12.dp))
        Button(
            onClick = {
                patientPreferences.saveMode(selectedMode)
                if (selectedMode == TrainingMode.SELF_DIRECTED) {
                    vm.loginSelfDirected()
                } else {
                    vm.login(login, password)
                }
            },
            enabled = !loading,
            modifier = Modifier.fillMaxWidth().height(52.dp),
        ) {
            if (loading) {
                CircularProgressIndicator(
                    modifier = Modifier.height(20.dp),
                    strokeWidth = 2.dp,
                    color = MaterialTheme.colorScheme.onPrimary,
                )
            } else {
                Text("Войти")
            }
        }
    }

    val activeSession = session
    if (activeSession != null && showSaveDialog) {
        AlertDialog(
            onDismissRequest = {},
            title = { Text("Сохранить логин и пароль?") },
            text = { Text("При следующем входе поля будут заполнены автоматически.") },
            confirmButton = {
                TextButton(onClick = {
                    credentialStore.save(activeSession.login, password)
                    showSaveDialog = false
                    onAuthenticated()
                }) { Text("Сохранить") }
            },
            dismissButton = {
                TextButton(onClick = {
                    credentialStore.clear()
                    showSaveDialog = false
                    onAuthenticated()
                }) { Text("Не сохранять") }
            },
        )
    }
}
