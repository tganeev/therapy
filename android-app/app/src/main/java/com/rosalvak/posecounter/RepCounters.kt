package com.rosalvak.posecounter

/**
 * Порт логики из squat_count.py: те же пороги и гистерезис.
 *
 * Приседание: колено согнулось до угла < [DOWN_ANGLE], затем тело
 * вернулось в стойку (угол > [UP_ANGLE]).
 *
 * Подъём колена: разница нормированных y-координат колена и бедра
 * стала меньше [RAISED_DIFF] (колено у бедра или выше), затем колено
 * опустилось (разница > [LOWERED_DIFF]).
 */
object RepCounters {

    const val DOWN_ANGLE = 90.0     // колено согнуто сильнее этого -> «низ» приседания
    const val UP_ANGLE = 160.0      // колено почти прямое -> «стойка»

    const val RAISED_DIFF = 0.05    // колено у бедра или выше -> «поднято»
    const val LOWERED_DIFF = 0.20   // колено на 20% высоты кадра ниже бедра -> «опущено»

    const val MIN_VISIBILITY = 0.5f // ниже — точке не верим (нога скрыта или её нет)

    // индексы лендмарков MediaPipe Pose (топология из 33 точек)
    const val RIGHT_HIP = 24
    const val RIGHT_KNEE = 26
    const val RIGHT_ANKLE = 28

    const val STATE_UP = "up"               // стойка
    const val STATE_DOWN = "down"           // низ приседания
    const val STATE_RAISED = "raised"       // колено поднято
    const val STATE_LOWERED = "lowered"     // колено опущено

    /** Состояние автомата приседаний: 'up' (стойка) или 'down' (присед) + счётчик. */
    data class SquatState(val state: String = STATE_UP, val count: Int = 0)

    /** Состояние автомата подъёмов: 'lowered' или 'raised' + счётчик. */
    data class RaiseState(val state: String = STATE_LOWERED, val count: Int = 0)

    /** Один шаг счётчика приседаний; гистерезис — два разных порога. */
    fun updateSquatCount(kneeAngle: Double, s: SquatState): SquatState = when {
        s.state == STATE_UP && kneeAngle < DOWN_ANGLE -> SquatState(STATE_DOWN, s.count)
        s.state == STATE_DOWN && kneeAngle > UP_ANGLE -> SquatState(STATE_UP, s.count + 1)
        else -> s
    }

    /**
     * Один шаг счётчика подъёмов колена до уровня бедра.
     * diff = kneeY - hipY (нормированные y растут вниз).
     */
    fun updateKneeRaiseCount(kneeY: Double, hipY: Double, s: RaiseState): RaiseState {
        val diff = kneeY - hipY
        return when {
            s.state == STATE_LOWERED && diff < RAISED_DIFF -> RaiseState(STATE_RAISED, s.count)
            s.state == STATE_RAISED && diff > LOWERED_DIFF -> RaiseState(STATE_LOWERED, s.count + 1)
            else -> s
        }
    }

    /** Угол в точке b (в градусах) между отрезками b-a и b-c, в пиксельных координатах. */
    fun calculateAngle(
        ax: Double, ay: Double,
        bx: Double, by: Double,
        cx: Double, cy: Double,
    ): Double {
        val bax = ax - bx
        val bay = ay - by
        val bcx = cx - bx
        val bcy = cy - by
        val cosine = (bax * bcx + bay * bcy) /
            (kotlin.math.hypot(bax, bay) * kotlin.math.hypot(bcx, bcy))
        return Math.toDegrees(kotlin.math.acos(cosine.coerceIn(-1.0, 1.0)))
    }
}
