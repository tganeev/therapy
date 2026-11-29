package com.healassist.app.ui.chat

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.healassist.app.data.ApiClient
import com.healassist.app.data.AuthSessionStore
import com.healassist.app.data.ChatMessageDto
import com.healassist.app.data.ChatMessageEntity
import com.healassist.app.data.PoseCounterDatabase
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

private val timeFormatter = DateTimeFormatter.ofPattern("dd.MM HH:mm")

private fun formatTime(value: String): String = try {
    LocalDateTime.parse(value).format(timeFormatter)
} catch (_: Exception) {
    value.take(16).replace('T', ' ')
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatScreen(token: String, onBack: () -> Unit) {
    val context = LocalContext.current
    val chatDao = remember { PoseCounterDatabase.get(context).chatMessageDao() }
    val patientId = remember { AuthSessionStore(context).current()?.patientId.orEmpty() }
    val messages = remember { mutableStateListOf<ChatMessageDto>() }
    val listState = rememberLazyListState()
    val scope = rememberCoroutineScope()
    var draft by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(true) }
    var sending by remember { mutableStateOf(false) }

    LaunchedEffect(token, patientId) {
        loading = true
        error = null
        try {
            val cached = withContext(Dispatchers.IO) { chatDao.getForPatient(patientId) }
            messages.clear()
            messages.addAll(cached.map { it.toDto() })
        } catch (e: Exception) {
            error = e.message ?: "Не удалось загрузить сохранённые сообщения"
        }
        try {
            val remote = ApiClient.chatMessages(token)
            withContext(Dispatchers.IO) {
                chatDao.deleteForPatient(patientId)
                chatDao.upsertAll(remote.map { ChatMessageEntity.from(it, patientId) })
            }
            messages.clear()
            messages.addAll(remote)
        } catch (e: Exception) {
            error = "Нет соединения. Показаны сохранённые сообщения."
        } finally {
            loading = false
        }
    }

    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) listState.animateScrollToItem(messages.size - 1)
    }

    fun send() {
        val body = draft.trim()
        if (body.isEmpty() || sending || token.isEmpty()) return
        scope.launch {
            sending = true
            error = null
            try {
                val sent = ApiClient.sendChatMessage(token, body)
                messages.add(sent)
                withContext(Dispatchers.IO) {
                    chatDao.upsertAll(listOf(ChatMessageEntity.from(sent, patientId)))
                }
                draft = ""
            } catch (e: Exception) {
                error = e.message ?: "Не удалось отправить сообщение"
            } finally {
                sending = false
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Чат") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Назад")
                    }
                }
            )
        }
    ) { padding ->
        Column(modifier = Modifier.padding(padding).fillMaxSize()) {
            if (loading) {
                Box(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                    Text("Загрузка…")
                }
            }
            error?.let {
                Text(
                    text = it,
                    color = MaterialTheme.colorScheme.error,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                )
            }
            LazyColumn(
                state = listState,
                modifier = Modifier.fillMaxWidth().weight(1f).padding(horizontal = 12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(messages, key = { it.id }) { message ->
                    val own = message.senderRole == "patient"
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = if (own) {
                            Arrangement.End
                        } else {
                            Arrangement.Start
                        },
                    ) {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = if (own) {
                                MaterialTheme.colorScheme.primary
                            } else {
                                MaterialTheme.colorScheme.surfaceVariant
                            },
                            contentColor = if (own) {
                                MaterialTheme.colorScheme.onPrimary
                            } else {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            },
                        ) {
                            Column(modifier = Modifier.padding(10.dp).padding(horizontal = 4.dp)) {
                                Text(message.body)
                                Text(
                                    text = formatTime(message.createdAt),
                                    style = MaterialTheme.typography.labelSmall,
                                )
                            }
                        }
                    }
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth().padding(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                OutlinedTextField(
                    value = draft,
                    onValueChange = { draft = it },
                    modifier = Modifier.weight(1f),
                    placeholder = { Text("Напишите сообщение") },
                    singleLine = true,
                    shape = RoundedCornerShape(24.dp),
                )
                IconButton(onClick = { send() }, enabled = !sending && draft.isNotBlank()) {
                    Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Отправить")
                }
            }
        }
    }
}
