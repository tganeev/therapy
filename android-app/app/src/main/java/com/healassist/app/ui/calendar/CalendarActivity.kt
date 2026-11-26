package com.healassist.app.ui.calendar

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import com.healassist.app.data.AuthSessionStore
import com.healassist.app.ui.auth.LoginActivity

class CalendarActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (AuthSessionStore(this).current() == null) {
            startActivity(Intent(this, LoginActivity::class.java))
            finish()
            return
        }
        setContent {
            MaterialTheme {
                Surface {
                    CalendarScreen()
                }
            }
        }
    }
}