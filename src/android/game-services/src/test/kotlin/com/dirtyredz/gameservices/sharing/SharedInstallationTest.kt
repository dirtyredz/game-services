package com.dirtyredz.gameservices.sharing

import com.dirtyredz.gameservices.accounts.*
import com.dirtyredz.gameservices.players.*
import com.dirtyredz.gameservices.scores.*
import java.io.IOException
import java.io.InputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.concurrent.thread
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.Assert.*
import org.junit.Test

class SharedInstallationTest {
    private val token = "installation"

    /** A host's own storage: the only place this installation's bearer lives. */
    private open class Tokens : InstallationStorage {
        @Volatile final override var token: String? = null
            private set
        final override fun register(value: String) {
            token = value
        }
    }

    private class Storage :
        Tokens(),
        FamilyStorage {
        private var device = Installation(false, Membership(null), true, age = DeviceAge.Adult)
        override fun load(configured: Boolean) = device
        override fun save(state: Installation) {
            device = state
        }
        override fun deleteFamily(database: String, preferenceSuffix: String) = error("Unexpected deletion")
        override fun open(database: String): BoardData = object : BoardData {
            override fun close() = Unit
            override fun remembered() = emptyList<PlayerName>()
            override val names = object : BoardFlags {
                override fun read() = NameState()
                override fun confirm(keys: Collection<String>) = Unit
                override fun markMissing(keys: Set<String>) = Unit
                override fun hide(key: String) = error("Unexpected hide")
                override fun unhideAll() = error("Unexpected unhide")
                override fun discard(key: String) = error("Unexpected removal")
            }
            override val scores = object : ScoreCache {
                override fun read() = emptyList<Best>()
                override fun update(change: (List<Best>) -> List<Best>) = change(emptyList())
            }
            override val pictures = object : PictureCache {
                override fun read() = emptyList<PictureChoice>()
                override fun save(rows: List<PictureChoice>) = Unit
            }
        }
    }

    private fun InputStream.line() = buildString {
        while (true) {
            val next = read()
            if (next < 0 || next == '\n'.code) break
            if (next != '\r'.code) append(next.toChar())
        }
    }

    private class Server(private val serve: (InputStream) -> Pair<Int, String>) : AutoCloseable {
        private val socket = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
        val base = "http://127.0.0.1:${socket.localPort}"

        init {
            thread(isDaemon = true) {
                while (!socket.isClosed) {
                    val client = try {
                        socket.accept()
                    } catch (_: IOException) {
                        break
                    }
                    client.use {
                        val (status, body) = serve(it.getInputStream())
                        it.getOutputStream().write(
                            (
                                "HTTP/1.1 $status OK\r\nContent-Length: ${body.length}\r\n" +
                                    "Content-Type: application/json\r\nConnection: close\r\n\r\n$body"
                                ).toByteArray()
                        )
                    }
                }
            }
        }

        override fun close() = socket.close()
    }

    @Test fun familyAndAccountShareOneRegistration() = runBlocking {
        val requests = CopyOnWriteArrayList<String>()
        var joined = false
        val server = Server { input ->
            val (method, path) = input.line().split(" ")
            var length = 0
            while (true) {
                val header = input.line()
                if (header.isEmpty()) break
                if (header.startsWith("Content-Length:", true)) length = header.substringAfter(':').trim().toInt()
                if (header.startsWith("Authorization:", true)) assertTrue(header.endsWith(token))
            }
            repeat(length) { input.read() }
            requests.add("$method $path")
            val membership = """{"board":${if (joined) 1 else "null"},"termsVersion":${if (joined) 1 else 0},
                "requiredTermsVersion":1,"sharingEnabled":true}"""
            when (path) {
                "/v1/devices" -> 201 to """{"token":"$token"}"""

                "/v2/board" -> 200 to membership

                "/v2/board/check" -> 200 to """{"requiredTermsVersion":1}"""

                "/v2/board/join" -> {
                    joined = true
                    200 to """{"board":1,"termsVersion":1,"requiredTermsVersion":1}"""
                }

                else -> 200 to """{"scores":[],"roster":[]}"""
            }
        }
        server.use {
            val family = Storage()
            val session = SharingSession.open(family, server.base, this)
            session.checkCode("code")
            session.enter()
            assertEquals(1L, session.state.value.installation.active)
            withTimeout(5000) { session.state.first { it.status == Sharing.Shared } }

            val saved = object : AccountStorage {
                private var state: Fields = emptyMap()
                override val token: String? get() = error("Account-owned bearer read")
                override fun register(value: String) = error("Account-owned bearer written")
                override fun read() = state
                override fun write(state: Fields) {
                    this.state = state
                }
            }
            val api = AccountApi { path, bearer, _, body ->
                assertEquals(token, bearer)
                when (path) {
                    "/v3/eligibility" -> requireNotNull(body)

                    "/v3/auth/key" -> mapOf("key" to "display", "expires" to 2000)

                    "/v3/auth/register" -> mapOf(
                        "account" to "account",
                        "id" to "session",
                        "access" to "access",
                        "refresh" to "refresh",
                        "expires" to 2000,
                        "refreshUntil" to 5000
                    )

                    "/v3/profiles/publish" -> mapOf("published" to true)

                    else -> error("Unexpected path $path")
                }
            }
            val accounts = AccountClient(
                "star-sling",
                saved,
                api,
                { Consent(DeviceAge.Adult, true) },
                { 1000L },
                family
            )
            accounts.submitConsent()
            accounts.confirmSavedKey(accounts.createKey().value).publish("one")

            assertEquals(1, requests.count { it == "POST /v1/devices" })
            session.close()
        }
    }

    @Test fun concurrentFirstUseRegistersOnce() = runBlocking {
        val storage = Storage()
        val issued = CopyOnWriteArrayList<String>()
        val tokens = List(8) {
            async(Dispatchers.IO) { storage.credential { "token${issued.size}".also(issued::add) } }
        }.awaitAll()
        assertEquals(listOf("token0"), issued)
        assertEquals(List(8) { "token0" }, tokens)
    }
}
