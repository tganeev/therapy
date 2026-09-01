package com.rosalvak.posecounter

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Те же синтетические последовательности, на которых проверяли
 * питоновские update_squat_count / update_knee_raise_count.
 */
class RepCountersTest {

    @Test
    fun twoSquatsCounted() {
        var s = RepCounters.SquatState()
        // стойка -> низ -> стойка -> низ -> стойка -> низ
        for (angle in listOf(170, 80, 100, 170, 85, 165, 60)) {
            s = RepCounters.updateSquatCount(angle.toDouble(), s)
        }
        assertEquals(2, s.count)
        assertEquals(RepCounters.STATE_DOWN, s.state)
    }

    @Test
    fun chatterNearThresholdDoesNotCount() {
        var s = RepCounters.SquatState(state = RepCounters.STATE_DOWN, count = 2)
        for (angle in listOf(95, 85, 95, 85)) {
            s = RepCounters.updateSquatCount(angle.toDouble(), s)
        }
        assertEquals(2, s.count)
        assertEquals(RepCounters.STATE_DOWN, s.state)
    }

    @Test
    fun twoKneeRaisesCounted() {
        var r = RepCounters.RaiseState()
        val hipY = 0.5
        // стоя -> к бедру -> поднято -> вниз -> опущено -> ещё цикл
        for (kneeY in listOf(0.8, 0.55, 0.48, 0.6, 0.8, 0.45, 0.7, 0.85)) {
            r = RepCounters.updateKneeRaiseCount(kneeY, hipY, r)
        }
        assertEquals(2, r.count)
        assertEquals(RepCounters.STATE_LOWERED, r.state)
    }

    @Test
    fun kneeRaiseChatterBetweenThresholdsDoesNotCount() {
        var r = RepCounters.RaiseState()
        val hipY = 0.5
        // 0.1 -> поднято; 0.75 -> опущено (+1); цикл дважды
        for (kneeY in listOf(0.1, 0.75, 0.1, 0.75)) {
            r = RepCounters.updateKneeRaiseCount(kneeY, hipY, r)
        }
        assertEquals(2, r.count)
        assertEquals(RepCounters.STATE_LOWERED, r.state)
    }

    @Test
    fun kneeRaiseValueExactlyOnLowerThresholdStaysRaised() {
        var r = RepCounters.RaiseState(state = RepCounters.STATE_RAISED, count = 5)
        // diff ровно 0.20: строгий переход (>), состояние не меняется
        r = RepCounters.updateKneeRaiseCount(0.7, 0.5, r)
        assertEquals(5, r.count)
        assertEquals(RepCounters.STATE_RAISED, r.state)
    }

    @Test
    fun rightAngleIs90Degrees() {
        val angle = RepCounters.calculateAngle(
            0.0, 0.0,   // a
            1.0, 0.0,   // b — вершина
            1.0, 1.0,   // c
        )
        assertEquals(90.0, angle, 1e-9)
    }

    @Test
    fun straightLineIs180Degrees() {
        val angle = RepCounters.calculateAngle(
            0.0, 0.0,
            1.0, 0.0,
            2.0, 0.0,
        )
        assertEquals(180.0, angle, 1e-9)
    }
}
