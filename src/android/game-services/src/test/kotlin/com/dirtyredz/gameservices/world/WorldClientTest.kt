package com.dirtyredz.gameservices.world

import com.dirtyredz.gameservices.accounts.*
import com.dirtyredz.gameservices.sharing.DeviceAge
import java.io.IOException
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class WorldClientTest {
    private val storage = object : AccountStorage {
        override var token: String? = null
        var state: Fields = emptyMap()
        override fun read() = state
        override fun write(state: Fields) {
            this.state = state
        }
        override fun register(value: String) {
            token = value
        }
    }
    private var consent = Consent(DeviceAge.Teen, true, true)
    private var now = 1000L
    private var generation = 0
    private var rotations = 0
    private var issued = 0
    private var enrolled = true
    private var best: Int? = null
    private var statusLimit: Number? = null
    private var receiptLimit: Number = 2
    private var loseReply = false
    private var wrongReceipt = false
    private var submitStatus: Int? = null
    private var refreshStatus: Int? = null
    private var accountStatus: Int? = null
    private var restrictDuringRead = false
    private val requests = mutableListOf<Pair<String, Fields>>()
    private val alias = "Blue Star 007"

    private fun session(): Fields = mapOf(
        "account" to "account",
        "id" to "session$generation",
        "access" to "access$rotations",
        "refresh" to "refresh$rotations",
        "expires" to now + 600,
        "refreshUntil" to now + 5000
    )

    private val api = AccountApi { path, token, access, body ->
        when (path) {
            "/v1/devices" -> mapOf("token" to "installation")

            "/v3/eligibility" -> requireNotNull(body)

            "/v3/auth/register" -> {
                generation++
                session()
            }

            "/v3/auth/refresh" -> {
                refreshStatus?.let { throw AccountRejected(it) }
                rotations++
                session()
            }

            "/v3/accounts/devices" -> {
                assertNull(body)
                assertEquals("access$rotations", access)
                accountStatus?.let { throw AccountRejected(it) }
                mapOf("current" to "session$generation", "devices" to emptyList<Fields>())
            }

            "/v3/auth/sign-out" -> mapOf("signedOut" to true)

            else -> {
                assertEquals("installation", token)
                assertEquals("access$rotations", access)
                requireNotNull(body)
                requests.add(path to body)
                when (path) {
                    "/v3/world/enroll" -> {
                        enrolled = true
                        mapOf("alias" to alias, "picture" to 3)
                    }

                    "/v3/world/status" -> mapOf(
                        "enrolled" to enrolled,
                        "alias" to alias.takeIf { enrolled },
                        "picture" to 3.takeIf { enrolled },
                        "best" to best,
                        "maxStart" to (statusLimit ?: (1 + (best ?: 0) / 30))
                    )

                    "/v3/world/attempt" -> mapOf(
                        "attempt" to "turn${++issued}",
                        "rules" to 1,
                        "expires" to now + 1800,
                        "startLevel" to body["startLevel"]
                    )

                    "/v3/world/submit" -> {
                        submitStatus?.let { throw AccountRejected(it) }
                        if (loseReply) throw IOException()
                        mapOf(
                            "attempt" to if (wrongReceipt) "other" else body["attempt"],
                            "best" to 30,
                            "maxStart" to receiptLimit
                        )
                    }

                    "/v3/world/standings" -> {
                        if (restrictDuringRead) consent = Consent(null, true, true)
                        val top = List(100) {
                            mapOf(
                                "alias" to "Gold Star $it",
                                "picture" to 1,
                                "best" to 99,
                                "rank" to 1
                            )
                        }
                        mapOf(
                            "top" to top,
                            "own" to best?.let {
                                mapOf("alias" to alias, "picture" to 3, "best" to it, "rank" to 101)
                            }
                        )
                    }

                    "/v3/world/block" -> mapOf("blocked" to true)

                    "/v3/world/blocked" -> mapOf("blocked" to listOf(mapOf("alias" to "Gold Star 0")))

                    "/v3/world/unblock" -> mapOf("blocked" to false)

                    "/v3/world/report" -> mapOf("reported" to true)

                    "/v3/world/withdraw" -> mapOf("withdrawn" to true)

                    else -> error("Unexpected route")
                }
            }
        }
    }

    private fun client(game: String = "star-sling") = AccountClient(game, storage, api, { consent }, { now })

    private suspend fun start(client: AccountClient = client()): AccountSession {
        client.submitConsent()
        return client.confirmSavedKey("synthetic")
    }

    private suspend inline fun <reified T : Throwable> refused(block: suspend () -> Unit) {
        try {
            block()
            fail("Expected refusal")
        } catch (failure: Throwable) {
            if (failure !is T) throw failure
        }
    }

    @Test fun enrollmentAndPublicFields() = runBlocking {
        val world = start().world
        enrolled = false
        assertFalse(world.status("p").enrolled)
        refused<IllegalArgumentException> { world.enroll("p", 2L, 3, false) }
        assertFalse(enrolled)
        assertEquals(Enrollment(alias, 3), world.enroll("p", 2L, 3, true))
        assertEquals(
            mapOf("profile" to "p", "revision" to 2L, "picture" to 3, "optIn" to true),
            requests.last().second
        )
        assertNull(world.standings("p").own)
        best = 30
        val board = world.standings("p")
        assertEquals(100, board.top.size)
        assertEquals(101L, requireNotNull(board.own).rank)
        assertEquals(1L, board.top.last().rank)
        assertFalse(storage.read().toString().contains("Gold Star"))
        world.block("p", board.top.first())
        assertEquals(mapOf("profile" to "p", "target" to "Gold Star 0"), requests.last().second)
        val blocked = world.blocked("p")
        assertEquals(listOf("Gold Star 0"), blocked)
        assertEquals(mapOf("profile" to "p"), requests.last().second)
        assertFalse(storage.read().toString().contains("Gold Star"))
        world.unblock("p", blocked.single())
        assertEquals(mapOf("profile" to "p", "target" to "Gold Star 0"), requests.last().second)
        world.report("p", board.top.first(), ReportReason.Score)
        assertEquals(
            mapOf("profile" to "p", "target" to "Gold Star 0", "reason" to "score"),
            requests.last().second
        )
    }

    @Test fun savedStartsCanExceedPublicProgress() = runBlocking {
        val world = start().world
        statusLimit = 5
        assertNull(world.status("p").best)
        assertEquals(5, world.issue("p", 5).startLevel)
        best = 30
        statusLimit = 334
        assertEquals(334, world.issue("p", 334).startLevel)
        val turn = world.complete(world.issue("p", 2), 30, 0)
        receiptLimit = 334
        assertEquals(WorldReceipt(turn.attempt.id, 30, 334), world.submit(turn))
        assertTrue(world.pending().isEmpty())
    }

    @Test fun invalidStartLimitsPreventIssueAndKeepPendingCompletions() = runBlocking {
        val world = start().world
        best = 30
        val turn = world.complete(world.issue("p", 1), 30, 2500)
        for (invalid in listOf<Number>(0, 1, 2.5, 335)) {
            statusLimit = invalid
            refused<IOException> { world.issue("p", 1) }
            assertEquals(1, issued)
            receiptLimit = invalid
            refused<IOException> { world.submit(turn) }
            assertEquals(turn.attempt.id, world.pending().single().attempt.id)
        }
        receiptLimit = 5
        assertEquals(WorldReceipt(turn.attempt.id, 30, 5), world.submit(turn))
    }

    @Test fun durableRetryAcrossRestartAndRefresh() = runBlocking {
        val world = start().world
        val attempt = world.issue("p", 1)
        val completed = world.complete(attempt, 30, 2500)
        refused<IllegalStateException> { world.complete(attempt, 60, 5000) }
        loseReply = true
        refused<IOException> { world.submit(completed) }
        val original = requests.last().second
        assertEquals(
            mapOf(
                "profile" to "p",
                "attempt" to attempt.id,
                "rules" to 1L,
                "startLevel" to 1L,
                "score" to 30,
                "durationMs" to 2500L
            ),
            original
        )
        now += 601
        val resumed = requireNotNull(client().current()).world
        val pending = resumed.pending().single()
        refused<IllegalArgumentException> { resumed.issue("p", 2) }
        assertEquals(1, issued)
        assertEquals(1, rotations)
        loseReply = false
        wrongReceipt = true
        refused<IOException> { resumed.submit(pending) }
        assertEquals(30, resumed.pending().single().score)
        wrongReceipt = false
        assertEquals(WorldReceipt(attempt.id, 30, 2), resumed.submit(pending))
        assertEquals(original, requests.last().second)
        assertTrue(resumed.pending().isEmpty())
        best = 30
        assertEquals(2, resumed.issue("p", 2).startLevel)
    }

    @Test fun terminalRejectionRemovesOnlySubmittedTurnAcrossRestart() = runBlocking {
        for (status in listOf(422, 409)) {
            val session = start()
            val save = session.attach("slot$status", PlayerSave(30))
            val world = session.world
            val first = world.complete(world.issue("p", 1), 30, 1)
            val sibling = world.complete(world.issue("p", 1), 10, 500)
            val unfinished = world.issue("q", 1)
            now += 601
            submitStatus = status
            try {
                world.submit(first)
                fail("Expected rejection")
            } catch (failure: WorldRejected) {
                assertEquals(status, failure.status)
            }
            val reopened = requireNotNull(client().current())
            assertEquals(save.operation, reopened.status().single { it.localId == save.localId }.pending?.operation)
            val resumed = reopened.world
            assertEquals(sibling.attempt.id, resumed.pending().single().attempt.id)
            refused<IllegalStateException> { resumed.submit(first) }
            refused<IllegalArgumentException> { resumed.issue("p", 2) }
            resumed.complete(unfinished, 3, 500)
            assertEquals(2, resumed.pending().size)
        }
    }

    @Test fun rejectedRefreshNeverRestoresSessionOrAttempts() = runBlocking {
        for (status in listOf(409, 422)) {
            val world = start().world
            val turn = world.complete(world.issue("p", 1), 30, 2500)
            world.complete(world.issue("q", 1), 5, 500)
            now += 601
            refreshStatus = status
            try {
                world.submit(turn)
                fail("Expected refresh rejection")
            } catch (failure: AccountRejected) {
                assertFalse(failure is WorldRejected)
                assertEquals(status, failure.status)
            }
            assertFalse(requests.any { it.first == "/v3/world/submit" })
            assertNull(client().current())
            assertFalse("attempts" in storage.read())
        }
    }

    @Test fun temporaryRejectionsKeepIdenticalSubmission() = runBlocking {
        val world = start().world
        val turn = world.complete(world.issue("p", 1), 30, 2500)
        for (status in listOf(429, 503)) {
            submitStatus = status
            refused<WorldRejected> { world.submit(turn) }
        }
        submitStatus = null
        val resumed = requireNotNull(client().current()).world
        assertEquals(WorldReceipt(turn.attempt.id, 30, 2), resumed.submit(resumed.pending().single()))
        assertEquals(1, requests.takeLast(3).distinct().size)
    }

    @Test fun worldRefusalPreservesSessionButAuthenticationFailureClearsIt() = runBlocking {
        for (status in listOf(401, 403)) {
            val world = start().world
            val turn = world.complete(world.issue("p", 1), 30, 2500)
            submitStatus = 403
            accountStatus = 409
            refused<AccountRejected> { world.submit(turn) }
            accountStatus = null
            refused<WorldRejected> { world.submit(turn) }
            assertEquals(turn.attempt.id, requireNotNull(client().current()).world.pending().single().attempt.id)
            submitStatus = status
            accountStatus = 403
            refused<AccountRejected> { world.submit(turn) }
            assertNull(client().current())
            assertFalse("attempts" in storage.read())
        }
    }

    @Test fun expiryWithdrawalAndSessionScope() = runBlocking {
        val client = client()
        val world = start(client).world
        val first = world.complete(world.issue("p", 1), 30, 1)
        assertEquals(1, world.pending().size)
        now = first.attempt.expires
        assertTrue(world.pending().isEmpty())
        refused<IllegalStateException> { world.submit(first) }
        world.complete(world.issue("p", 1), 2, 500)
        world.complete(world.issue("q", 1), 1, 500)
        world.withdraw("p")
        assertEquals("q", world.pending().single().attempt.profile)
        val replacement = client.confirmSavedKey("synthetic")
        refused<RecoveryRequired> { world.pending() }
        assertTrue(replacement.world.pending().isEmpty())
        replacement.world.complete(replacement.world.issue("q", 1), 1, 500)
        replacement.signOut()
        assertFalse("attempts" in storage.read())
    }

    @Test fun blockedBeforeRefreshOrWorldRequest() = runBlocking {
        val world = start().world
        now += 601
        for (age in listOf(null, DeviceAge.Under13)) {
            consent = Consent(age, true, true)
            refused<AccountUnavailable> { world.standings("p") }
            refused<AccountUnavailable> { world.pending() }
        }
        val child = start().world
        refused<AccountUnavailable> { child.status("p") }
        consent = Consent(DeviceAge.Adult, true, false)
        val disabled = start().world
        refused<AccountUnavailable> { disabled.issue("p", 1) }
        consent = consent.copy(world = true)
        val math = start(client("math-hyperdrive")).world
        refused<AccountUnavailable> { math.status("p") }
        assertTrue(requests.isEmpty())
        assertEquals(0, rotations)
    }

    @Test fun ageChangeDropsInflightRanking() = runBlocking {
        val world = start().world
        restrictDuringRead = true
        refused<AccountUnavailable> { world.standings("p") }
        refused<AccountUnavailable> { world.standings("p") }
        assertEquals(1, requests.size)
        assertFalse(storage.read().toString().contains("Gold Star"))
    }
}
