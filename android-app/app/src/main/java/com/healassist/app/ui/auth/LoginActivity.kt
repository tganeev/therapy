package com.healassist.app.ui.auth

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntOffset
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
    var passwordVisible by remember { mutableStateOf(false) }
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
        Spacer(modifier = Modifier.height(24.dp))
        ModeSwitch(
            selectedMode = selectedMode,
            enabled = !loading,
            onModeChange = { selectedMode = it },
        )
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = if (selectedMode == TrainingMode.ASSIGNED) {
                "Занятия по программе назначенной врачом"
            } else {
                "Самостоятельные занятия без учетной записи"
            },
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.fillMaxWidth(),
            textAlign = TextAlign.Center,
        )
        Spacer(modifier = Modifier.height(24.dp))
        Column(modifier = Modifier.fillMaxWidth().height(164.dp)) {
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
                    visualTransformation = if (passwordVisible) {
                        VisualTransformation.None
                    } else {
                        PasswordVisualTransformation()
                    },
                    trailingIcon = {
                        IconButton(onClick = { passwordVisible = !passwordVisible }) {
                            Icon(
                                imageVector = if (passwordVisible) {
                                    Icons.Filled.VisibilityOff
                                } else {
                                    Icons.Filled.Visibility
                                },
                                contentDescription = if (passwordVisible) {
                                    "Скрыть пароль"
                                } else {
                                    "Показать пароль"
                                },
                            )
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
        error?.let {
            Text(
                text = it,
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
            Spacer(modifier = Modifier.height(12.dp))
        }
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
        TextButton(onClick = {}, enabled = !loading) {
            Text("Забыли пароль?")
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

@Composable
private fun ModeSwitch(
    selectedMode: TrainingMode,
    enabled: Boolean,
    onModeChange: (TrainingMode) -> Unit,
) {
    BoxWithConstraints(
        modifier = Modifier
            .fillMaxWidth()
            .height(48.dp)
            .shadow(1.dp, RoundedCornerShape(24.dp))
            .clip(RoundedCornerShape(24.dp))
            .background(MaterialTheme.colorScheme.surface),
    ) {
        val padding = 4.dp
        val thumbHeight = maxHeight - padding * 2
        val thumbWidth = (maxWidth - padding * 2) / 2
        val maxOffset = thumbWidth
        val density = LocalDensity.current
        val maxOffsetPx = with(density) { maxOffset.toPx() }
        var dragOffsetPx by remember { mutableStateOf<Float?>(null) }
        val targetOffset = if (selectedMode == TrainingMode.ASSIGNED) 0f else maxOffsetPx
        val animatedOffset by animateDpAsState(
            targetValue = padding + with(density) { ((dragOffsetPx ?: targetOffset)).toDp() },
            animationSpec = tween(durationMillis = if (dragOffsetPx == null) 200 else 0),
            label = "modeThumbOffset",
        )
        Row(modifier = Modifier.fillMaxSize()) {
            ModeSwitchOption(
                text = "По назначению",
                selected = selectedMode == TrainingMode.ASSIGNED,
                enabled = enabled,
                modifier = Modifier.weight(1f),
                onClick = { onModeChange(TrainingMode.ASSIGNED) },
            )
            ModeSwitchOption(
                text = "Самостоятельно",
                selected = selectedMode == TrainingMode.SELF_DIRECTED,
                enabled = enabled,
                modifier = Modifier.weight(1f),
                onClick = { onModeChange(TrainingMode.SELF_DIRECTED) },
            )
        }
        Box(
            modifier = Modifier
                .offset { IntOffset(animatedOffset.roundToPx(), padding.roundToPx()) }
                .size(width = thumbWidth, height = thumbHeight)
                .shadow(4.dp, RoundedCornerShape(20.dp))
                .clip(RoundedCornerShape(20.dp))
                .background(MaterialTheme.colorScheme.primary)
                .pointerInput(enabled, selectedMode, maxOffsetPx) {
                    if (!enabled) return@pointerInput
                    detectHorizontalDragGestures(
                        onDragStart = {
                            dragOffsetPx = if (selectedMode == TrainingMode.ASSIGNED) 0f else maxOffsetPx
                        },
                        onHorizontalDrag = { _, dragAmount ->
                            dragOffsetPx = ((dragOffsetPx ?: targetOffset) + dragAmount)
                                .coerceIn(0f, maxOffsetPx)
                        },
                        onDragEnd = {
                            val offset = dragOffsetPx ?: targetOffset
                            onModeChange(
                                if (offset < maxOffsetPx / 2f) TrainingMode.ASSIGNED
                                else TrainingMode.SELF_DIRECTED
                            )
                            dragOffsetPx = null
                        },
                        onDragCancel = { dragOffsetPx = null },
                    )
                },
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = if (selectedMode == TrainingMode.ASSIGNED) "По назначению" else "Самостоятельно",
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onPrimary,
            )
        }
    }
}

@Composable
private fun ModeSwitchOption(
    text: String,
    selected: Boolean,
    enabled: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .clickable(
                enabled = enabled,
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
