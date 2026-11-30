package com.healassist.app.ui

import android.content.Context
import android.content.Intent
import com.healassist.app.data.ComplexType
import com.healassist.app.data.isMeasurementExercise
import com.healassist.app.data.withMeasurementLast
import com.healassist.app.ui.measurement.MeasurementActivity
import java.time.LocalDate

object SessionFlow {
    fun open(
        context: Context,
        exerciseId: String,
        pendingIds: List<String>,
        isFirst: Boolean = false,
        complexType: String = ComplexType.MORNING,
        complexIds: List<String> = pendingIds,
        date: LocalDate,
    ) {
        if (pendingIds.isEmpty()) return
        val orderedPendingIds = pendingIds.withMeasurementLast { it }
        val target = if (isMeasurementExercise(exerciseId)) {
            MeasurementActivity::class.java
        } else {
            SessionActivity::class.java
        }
        val intent = Intent(context, target).apply {
            putExtra(SessionActivity.EXTRA_EXERCISE_ID, exerciseId)
            putExtra(SessionActivity.EXTRA_PENDING_LIST, ArrayList(orderedPendingIds))
            putExtra(SessionActivity.EXTRA_IS_FIRST, isFirst)
            putExtra(SessionActivity.EXTRA_COMPLEX_TYPE, complexType)
            putExtra(SessionActivity.EXTRA_COMPLEX_IDS, ArrayList(complexIds.withMeasurementLast { it }))
            putExtra(SessionActivity.EXTRA_DATE, date.toString())
        }
        context.startActivity(intent)
    }
}
