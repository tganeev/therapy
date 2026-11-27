package com.healassist.app.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.core.content.edit
import com.healassist.app.utils.AppLogger
import java.security.KeyPairGenerator
import java.security.KeyStore
import javax.crypto.Cipher

data class SavedCredentials(
    val login: String,
    val password: String,
)

class CredentialStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(
        PREFS_NAME,
        Context.MODE_PRIVATE,
    )

    fun save(login: String, password: String) {
        val encrypted = encrypt(password)
        if (encrypted == null) {
            clear()
            return
        }
        prefs.edit {
            putString(KEY_LOGIN, login)
            putString(KEY_PASSWORD, encrypted)
        }
    }

    fun load(): SavedCredentials? {
        val login = prefs.getString(KEY_LOGIN, null) ?: return null
        val encrypted = prefs.getString(KEY_PASSWORD, null) ?: return null
        val password = decrypt(encrypted) ?: return null
        return SavedCredentials(login, password)
    }

    fun hasCredentials(): Boolean = prefs.getString(KEY_PASSWORD, null) != null

    fun clear() {
        prefs.edit { clear() }
    }

    private fun ensureKey() {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        if (keyStore.containsAlias(KEY_ALIAS)) return
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_ECB)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_PKCS1)
            .setKeySize(2048)
            .build()
        KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, ANDROID_KEYSTORE)
            .apply { initialize(spec) }
            .generateKeyPair()
    }

    private fun encrypt(value: String): String? = try {
        ensureKey()
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val cipher = Cipher.getInstance(CIPHER_TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, keyStore.getCertificate(KEY_ALIAS).publicKey)
        Base64.encodeToString(cipher.doFinal(value.toByteArray(Charsets.UTF_8)), Base64.NO_WRAP)
    } catch (e: Exception) {
        AppLogger.log("AUTH", "Не удалось сохранить пароль: ${e.message}")
        null
    }

    private fun decrypt(value: String): String? = try {
        ensureKey()
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val entry = keyStore.getEntry(KEY_ALIAS, null) as? KeyStore.PrivateKeyEntry ?: return null
        val cipher = Cipher.getInstance(CIPHER_TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, entry.privateKey)
        String(cipher.doFinal(Base64.decode(value, Base64.NO_WRAP)), Charsets.UTF_8)
    } catch (e: Exception) {
        AppLogger.log("AUTH", "Не удалось прочитать сохранённый пароль: ${e.message}")
        null
    }

    private companion object {
        const val PREFS_NAME = "healassist_credentials"
        const val KEY_LOGIN = "login"
        const val KEY_PASSWORD = "password"
        const val KEY_ALIAS = "healassist_saved_password"
        const val ANDROID_KEYSTORE = "AndroidKeyStore"
        const val CIPHER_TRANSFORMATION = "RSA/ECB/PKCS1Padding"
    }
}
