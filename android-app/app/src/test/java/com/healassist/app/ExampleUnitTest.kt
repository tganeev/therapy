package com.healassist.app

import com.healassist.app.ui.calendar.blockedSessionDate
import com.healassist.app.ui.calendar.sessionLaunchMessage
import org.junit.Test

import org.junit.Assert.*
import java.time.LocalDate

/**
 * Example local unit test, which will execute on the development machine (host).
 *
 * See [testing documentation](http://d.android.com/tools/testing).
 */
class ExampleUnitTest {
    @Test
    fun addition_isCorrect() {
        assertEquals(4, 2 + 2)
    }

    @Test
    fun futureSessionLaunchIsBlockedOnlyWhenRestrictionIsEnabled() {
        val today = LocalDate.of(2026, 11, 29)
        val future = LocalDate.of(2026, 12, 6)

        assertNull(blockedSessionDate(false, future, today))
        assertNull(blockedSessionDate(true, today, today))
        assertEquals(future, blockedSessionDate(true, future, today))
        assertEquals(
            "Запуск комплекса будет возможен только 6 декабря 2026",
            sessionLaunchMessage(future),
        )
    }
}