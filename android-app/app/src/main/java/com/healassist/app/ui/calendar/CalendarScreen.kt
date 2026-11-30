package com.healassist.app.ui.calendar

import android.app.Activity
import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import com.healassist.app.data.AuthSessionStore
import com.healassist.app.data.ComplexType
import com.healassist.app.data.PatientPreferences
import com.healassist.app.data.ScheduledExerciseEntity
import com.healassist.app.data.ScheduledStatus
import com.healassist.app.data.TrainingMode
import com.healassist.app.data.withMeasurementLast
import com.healassist.app.ui.SessionFlow
import com.healassist.app.ui.auth.LoginActivity
import com.healassist.app.ui.chat.ChatScreen
import com.healassist.app.ui.logs.LogsScreen
import com.healassist.app.ui.profile.ProfileScreen
import com.healassist.app.ui.programs.ProgramsScreen
import com.healassist.app.ui.stats.StatsScreen
import com.healassist.app.utils.AppLogger
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.format.TextStyle
import java.time.temporal.TemporalAdjusters
import java.util.Locale

private val ColorGreen = Color(0xFF4CAF50)

/** Понедельник недели, содержащей [date]. */
private fun weekStartMonday(date: LocalDate): LocalDate =
    date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CalendarScreen(vm: CalendarViewModel = viewModel()) {
    val context = LocalContext.current
    val selectedDate by vm.selectedDate.collectAsState()
    val dailyExercises by vm.dailyExercises.collectAsState()
    val onlyCurrentDate by vm.onlyCurrentDate.collectAsState()

    var showLogs by remember { mutableStateOf(false) }
    var showStats by remember { mutableStateOf(false) }

    // Состояние "показать экран программ"
    var showPrograms by remember { mutableStateOf(false) }

    var showProfile by remember { mutableStateOf(false) }

    var showChat by remember { mutableStateOf(false) }

    val currentSession = remember { AuthSessionStore(context).current() }
    val patientPreferences = remember { PatientPreferences(context) }
    val isSelfDirected = remember {
        patientPreferences.mode() == TrainingMode.SELF_DIRECTED
    }
    // Состояние меню-бургера
    var menuExpanded by remember { mutableStateOf(false) }

    val weekStart = remember(selectedDate) { weekStartMonday(selectedDate) }
    val weekDays = remember(weekStart) { (0L..6L).map { weekStart.plusDays(it) } }

    val lifecycleOwner = LocalLifecycleOwner.current

    // Обновляем данные при каждом возврате на экран
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                AppLogger.log("CALENDAR", "ON_RESUME triggered, refreshing data")
                vm.refresh()
                vm.refreshDateRestriction()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }


    if (showChat && currentSession != null) {
        ChatScreen(
            token = currentSession.token,
            onBack = { showChat = false },
        )
        return
    }

    if (showProfile && currentSession != null) {
        ProfileScreen(
            session = currentSession,
            onBack = {
                showProfile = false
                vm.refresh()
            },
        )
        return
    }

    if (showPrograms) {
        ProgramsScreen(onBack = {
            showPrograms = false
            vm.refresh()
            vm.refreshDateRestriction()
        })
        return
    }

    if (showStats) {
        StatsScreen(onBack = {
            showStats = false
            vm.refresh()
        })
        return
    }

    if (showLogs) {
        LogsScreen(onBack = { showLogs = false })
        return
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("HealAssist") },
                actions = {
                    Box {
                        IconButton(onClick = { menuExpanded = true }) {
                            Icon(Icons.Default.Menu, contentDescription = "Меню")
                        }
                        DropdownMenu(
                            expanded = menuExpanded,
                            onDismissRequest = { menuExpanded = false }
                        ) {
                            if (!isSelfDirected) {
                                DropdownMenuItem(
                                    text = { Text("Личный кабинет") },
                                    onClick = {
                                        menuExpanded = false
                                        showProfile = true
                                    }
                                )
                            }
                            DropdownMenuItem(
                                text = { Text("Программы") },
                                onClick = {
                                    menuExpanded = false
                                    showPrograms = true
                                }
                            )
                            DropdownMenuItem(
                                text = { Text("Статистика") },
                                onClick = {
                                    menuExpanded = false
                                    showStats = true
                                }
                            )
                            DropdownMenuItem(
                                text = { Text("Логи") },
                                onClick = {
                                    menuExpanded = false
                                    showLogs = true
                                }
                            )
                            DropdownMenuItem(
                                text = { Text("Выйти") },
                                onClick = {
                                    menuExpanded = false
                                    AuthSessionStore(context).clear()
                                    val intent = Intent(context, LoginActivity::class.java).apply {
                                        flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                                            Intent.FLAG_ACTIVITY_CLEAR_TASK
                                    }
                                    context.startActivity(intent)
                                    (context as? Activity)?.finish()
                                }
                            )
                        }
                    }
                }
            )
        },
        floatingActionButton = {
            if (!isSelfDirected && currentSession != null) {
                FloatingActionButton(onClick = { showChat = true }) {
                    Icon(Icons.AutoMirrored.Filled.Chat, contentDescription = "Чат")
                }
            }
        }
    ) { padding ->
        Column(modifier = Modifier.padding(padding).fillMaxSize()) {

            // Заголовок: месяц выбранной даты + стрелки (сдвиг ровно на неделю)
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(
                    onClick = { vm.selectDate(selectedDate.minusWeeks(1)) },
                ) { Icon(Icons.Default.ChevronLeft, "Предыдущая неделя") }

                Text(
                    text = selectedDate.month
                        .getDisplayName(TextStyle.FULL, Locale("ru"))
                        .replaceFirstChar { it.uppercase() } + " " + selectedDate.year,
                    fontSize = 18.sp, fontWeight = FontWeight.Bold
                )
                IconButton(
                    onClick = { vm.selectDate(selectedDate.plusWeeks(1)) },
                ) { Icon(Icons.Default.ChevronRight, "Следующая неделя") }
            }

            // Лента дней: ровно пн–вс недели, содержащей selectedDate
            DaysStrip(
                days = weekDays,
                selectedDate = selectedDate,
                onDateClick = { vm.selectDate(it) },
            )
            HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp))

            // Список комплексов на день
            if (dailyExercises.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            "На этот день упражнений нет.",
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(modifier = Modifier.height(12.dp))
                        Button(onClick = { showPrograms = true }) {
                            Text("Открыть программы")
                        }
                    }
                }
            } else {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    listOf(
                        ComplexType.MORNING to "Утренний комплекс",
                        ComplexType.DAY to "Дневной комплекс",
                        ComplexType.EVENING to "Вечерний комплекс"
                    ).forEach { (complexType, title) ->
                        val exercises = dailyExercises.filter { it.complexType == complexType }
                        if (exercises.isNotEmpty()) {
                            ComplexCard(
                                title = title,
                                exercises = exercises,
                                onStart = { pendingIds, allIds ->
                                    val blockedDate = blockedSessionDate(onlyCurrentDate, selectedDate)
                                    if (blockedDate != null) {
                                        Toast.makeText(
                                            context,
                                            sessionLaunchMessage(blockedDate),
                                            Toast.LENGTH_LONG,
                                        ).show()
                                    } else {
                                        SessionFlow.open(
                                            context = context,
                                            exerciseId = pendingIds.first(),
                                            pendingIds = pendingIds,
                                            complexIds = allIds,
                                            isFirst = pendingIds.contains("ex1"),
                                            complexType = complexType,
                                            date = selectedDate,
                                        )
                                    }
                                }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ComplexCard(
    title: String,
    exercises: List<ScheduledExerciseEntity>,
    onStart: (List<String>, List<String>) -> Unit,
) {
    val doneCount = exercises.count { it.status == ScheduledStatus.DONE }
    val totalCount = exercises.size
    val isAllDone = totalCount > 0 && doneCount == totalCount

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(enabled = !isAllDone) {
                val allIds = exercises.map { it.exerciseId }.withMeasurementLast { it }
                val pendingIds = exercises
                    .filter { it.status == ScheduledStatus.PLANNED }
                    .map { it.exerciseId }
                    .withMeasurementLast { it }
                if (pendingIds.isNotEmpty()) onStart(pendingIds, allIds)
            },
        colors = CardDefaults.cardColors(
            containerColor = if (isAllDone) MaterialTheme.colorScheme.surfaceVariant
            else MaterialTheme.colorScheme.surface
        )
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "Выполнено $doneCount из $totalCount упражнений",
                    fontSize = 14.sp,
                    color = if (isAllDone) ColorGreen else MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            if (isAllDone) {
                Icon(
                    Icons.Default.CheckCircle,
                    contentDescription = null,
                    tint = ColorGreen,
                    modifier = Modifier.size(28.dp)
                )
            } else {
                Icon(
                    Icons.Default.PlayArrow,
                    contentDescription = "Начать",
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(28.dp)
                )
            }
        }
    }
}

@Composable
private fun DaysStrip(
    days: List<LocalDate>,
    selectedDate: LocalDate,
    onDateClick: (LocalDate) -> Unit
) {
    LazyRow(
        modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
        contentPadding = PaddingValues(horizontal = 16.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        items(days) { date ->
            val isSelected = date == selectedDate
            Column(
                modifier = Modifier
                    .width(48.dp)
                    .clip(CircleShape)
                    .clickable { onDateClick(date) }
                    .padding(vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    text = date.dayOfWeek
                        .getDisplayName(TextStyle.SHORT, Locale("ru"))
                        .take(2)
                        .replaceFirstChar { it.uppercase() },
                    fontSize = 11.sp,
                    color = if (isSelected) MaterialTheme.colorScheme.primary
                    else MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(modifier = Modifier.height(4.dp))
                Box(
                    modifier = Modifier
                        .size(36.dp)
                        .clip(CircleShape)
                        .background(
                            if (isSelected) MaterialTheme.colorScheme.primary
                            else Color.Transparent
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = date.dayOfMonth.toString(),
                        fontSize = 15.sp,
                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                        color = if (isSelected) MaterialTheme.colorScheme.onPrimary
                        else MaterialTheme.colorScheme.onSurface
                    )
                }
            }
        }
    }
}