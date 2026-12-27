package com.dirtyredz.gameservices.accounts

import com.dirtyredz.gameservices.sharing.DeviceAge
import java.io.IOException
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class AccountClientTest {
    private class Memory : AccountStorage {
        override var token: String? = null
        private var data: Fields = emptyMap()
        override fun register(value: String) {
            token = value
        }
        override fun read() = data
        override fun write(state: Fields) {
            data = state
        }
    }

    private val storage = Memory()
    private var consent = Consent(DeviceAge.Adult, true)
    private var now = 1000L
    private var account = "first"
    private var generation = 0
    private var rotations = 0
    private var offlinePath: String? = null
    private var rejection: AccountRejected? = null
    private var wrongReceipt = false
    private val paths = mutableListOf<String>()
    private val bodies = mutableListOf<Fields?>()
    private val inventory = mapOf(
        "reachedLevel" to 7,
        "ownedIds" to listOf("unknown.v2", "sky"),
        "background" to "sky",
        "launcher" to "wood",
        "balloons" to "red"
    )
    private val profile = mapOf(
        "id" to "one",
        "picture" to 1,
        "name" to null,
        "best" to 12,
        "progress" to 1,
        "rules" to 1,
        "saved" to 900,
        "revision" to 1
    )

    private fun pair(): Fields = mapOf(
        "account" to account,
        "id" to "device$generation",
        "access" to "a$rotations",
        "refresh" to "r$rotations",
        "expires" to now + 600,
        "refreshUntil" to now + 10000
    )

    private val api = AccountApi { path, token, access, body ->
        paths.add(path)
        bodies.add(body)
        assertEquals(if (path == "/v1/devices") null else "installation", token)
        if (path == offlinePath) throw IOException()
        rejection?.let { throw it }
        when (path) {
            "/v1/devices" -> mapOf("token" to "installation")

            "/v3/eligibility" -> requireNotNull(body)

            "/v3/auth/nonce" -> mapOf("nonce" to "challenge", "expires" to now + 300)

            "/v3/auth/key", "/v3/accounts/key" -> mapOf("key" to "display", "expires" to now + 300)

            "/v3/auth/register", "/v3/auth/recover", "/v3/accounts/enroll" -> {
                generation++
                pair()
            }

            "/v3/auth/refresh" -> {
                assertNull(access)
                assertEquals("r$rotations", body?.get("refresh"))
                rotations++
                pair()
            }

            else -> {
                assertEquals("a$rotations", access)
                when (path) {
                    "/v3/profiles" -> {
                        assertNull(body)
                        mapOf("profiles" to listOf(profile + inventory, profile + ("id" to "two")))
                    }

                    "/v3/profiles/preview" -> mapOf(
                        "current" to profile + inventory,
                        "best" to 12,
                        "progress" to 1,
                        "pictureConflict" to true
                    )

                    "/v3/profiles/attach", "/v3/saves" -> mapOf(
                        "operation" to if (wrongReceipt) "wrong" else body?.get("operation"),
                        "profile" to (body?.get("profile") ?: "one"),
                        "revision" to if (path.endsWith("attach")) 1 else 2,
                        "saved" to now
                    )

                    "/v3/accounts/devices" -> mapOf(
                        "current" to "device$generation",
                        "devices" to listOf(
                            mapOf(
                                "id" to "other",
                                "game" to "star-sling",
                                "authenticated" to 500,
                                "lastSeen" to 880,
                                "signedIn" to 0
                            )
                        )
                    )

                    "/v3/accounts/revoke" -> mapOf("revoked" to true)

                    "/v3/accounts/rotate" -> mapOf("rotated" to true)

                    "/v3/accounts/sign-out-everywhere", "/v3/auth/sign-out" -> mapOf("signedOut" to true)

                    "/v3/profiles/delete", "/v3/accounts/delete", "/v3/accounts/remove-game" ->
                        mapOf("deleted" to body?.get("confirm"))

                    else -> error("Unexpected path")
                }
            }
        }
    }

    private fun client(game: String = "star-sling") = AccountClient(game, storage, api, { consent }, { now })
    private val client = client()
    private val proof = Proof.Key("synthetic")
    private suspend fun start(): AccountSession {
        client.submitConsent()
        return client.confirmSavedKey(client.createKey().value)
    }

    private suspend inline fun <reified T : Throwable> refused(block: () -> Unit) {
        try {
            block()
            fail("Expected refusal")
        } catch (failure: Throwable) {
            if (failure !is T) throw failure
        }
    }

    @Test fun eligibilityAndChildRetry() = runBlocking {
        consent = Consent(null, true)
        client.submitConsent()
        refused<AccountUnavailable> { client.createKey() }
        assertTrue(paths.isEmpty())
        consent = Consent(DeviceAge.Adult, true)
        val old = start()
        val queued = old.attach("slot", PlayerSave(2, name = "Sentinel"))
        consent = Consent(DeviceAge.Under13, true, true)
        refused<AccountUnavailable> { old.sync(queued) }
        client.submitConsent()
        assertEquals(false, bodies.last()?.get("world"))
        val child = client.recover(proof).session
        refused<AccountUnavailable> { child.sync(queued) }
        refused<AccountUnavailable> { child.publish("one") }
        child.discard(queued)
        child.sync(child.attach("slot", PlayerSave(20000, name = "Sentinel", ownedIds = listOf("sky"))))
        assertFalse(bodies.any { it?.containsKey("name") == true })
        assertEquals(9999, bodies.last()?.get("best"))
        consent = consent.copy(saves = false)
        refused<AccountUnavailable> { child.restore() }
        client.submitConsent()
        assertEquals(false, bodies.last()?.get("saves"))
    }

    @Test fun googleDecisionsAndAllPlayers() = runBlocking {
        client.submitConsent()
        val google = Proof.Google("synthetic", client.googleNonce().value)
        rejection = AccountRejected(401, "switch_credential")
        refused<AccountRejected> { client.recover(google) }
        rejection = AccountRejected(409, "enrollment_required")
        refused<AccountRejected> { client.recover(google) }
        assertFalse("/v3/auth/register" in paths)
        rejection = null
        client.enroll(Proof.Google("synthetic", client.googleNonce().value))
        assertEquals("/v3/accounts/enroll", paths.last())
        val result = client.recover(Proof.Google("synthetic", client.googleNonce().value))
        assertEquals(listOf("one", "two"), result.profiles.map { it.id })
        assertEquals(mapOf("idToken" to "synthetic", "nonce" to "challenge"), bodies.dropLast(1).last())
    }

    @Test fun serializedRotationAndLostRefresh() = runBlocking {
        val session = start()
        assertEquals(true, bodies.last()?.get("saved"))
        now += 600
        List(3) { async { session.restore() } }.awaitAll()
        assertEquals(1, rotations)
        session.refresh()
        assertEquals(2, rotations)
        offlinePath = "/v3/auth/refresh"
        refused<IOException> { session.refresh() }
        assertNull(client().current())
        refused<RecoveryRequired> { session.restore() }
    }

    @Test fun durablePendingReceiptAndConflict() = runBlocking {
        val session = start()
        val pending = session.attach("slot", PlayerSave(10))
        offlinePath = "/v3/profiles/attach"
        refused<IOException> { session.sync(pending) }
        val original = bodies.last()
        val reopened = requireNotNull(client().current())
        offlinePath = null
        wrongReceipt = true
        refused<IOException> { reopened.sync(requireNotNull(reopened.status().single().pending)) }
        wrongReceipt = false
        val receipt = reopened.sync(pending)
        assertEquals(original, bodies.last())
        assertNull(reopened.status().single().pending)
        val edit = PlayerSave(11, clearPicture = true)
        val preview = reopened.preview(edit, "one")
        assertTrue(preview.pictureConflict)
        assertTrue(requireNotNull(bodies.last()).containsKey("picture"))
        val change = reopened.save("slot", edit, requireNotNull(preview.current))
        rejection = AccountRejected(409)
        refused<AccountRejected> { reopened.sync(change) }
        assertEquals(receipt, reopened.status().single().receipt)
        rejection = null
        assertEquals(2L, reopened.sync(change).revision)
    }

    @Test fun restoreAndQueueEquipmentWithoutANewBest() = runBlocking {
        val session = start()
        val oversized = PlayerSave(12, ownedIds = List(150) { "x".repeat(64) })
        refused<IllegalArgumentException> { session.attach("slot", oversized) }
        assertTrue(session.status().isEmpty())
        val (one, two) = session.restore()
        assertEquals(7, one.reachedLevel)
        assertEquals(listOf("unknown.v2", "sky"), one.ownedIds)
        assertEquals("sky", one.background)
        assertEquals("wood", one.launcher)
        assertEquals("red", one.balloons)
        assertTrue(two.ownedIds.isEmpty())
        assertNull(two.balloons)
        val ids = mutableListOf("blue")
        val edit = PlayerSave(one.best, reachedLevel = 8, ownedIds = ids, balloons = "blue")
        assertEquals(one.ownedIds, session.preview(edit, one.id).current?.ownedIds)
        session.save("slot", edit, one)
        ids.clear()
        val reopened = requireNotNull(client().current())
        reopened.sync(requireNotNull(reopened.status().single().pending))
        val body = requireNotNull(bodies.last())
        assertEquals(8, body["reachedLevel"])
        assertEquals(listOf("blue"), body["ownedIds"])
        assertEquals("blue", body["balloons"])
        assertFalse("name" in body || "background" in body || "launcher" in body)
    }

    @Test fun switchAndScopedErasure() = runBlocking {
        val first = start()
        val profiles = first.restore()
        first.save("a", PlayerSave(12), profiles.first())
        first.save("b", PlayerSave(14), profiles.last())
        account = "second"
        assertTrue(client.recover(proof).session.status().isEmpty())
        refused<RecoveryRequired> { first.deleteAccount() }
        account = "first"
        client.recover(proof).session.deleteProfile("one")
        assertNull(client.current())
        val recovered = client.recover(proof).session
        assertEquals("b", recovered.status().single().localId)
        recovered.removeGame()
        assertEquals("game", bodies.last()?.get("confirm"))
        assertNull(client.current())
        assertFalse(storage.read()["accounts"].fields().containsKey(account))
    }

    @Test fun devicesAndInvalidation() = runBlocking {
        val session = start()
        val other = session.devices().devices.single()
        assertFalse(other.signedIn)
        session.revoke(other.id)
        session.confirmReplacementSaved(session.replacementKey().value)
        assertEquals(true, bodies.last()?.get("saved"))
        assertNull(client.current())
        client.recover(proof).session.signOutEverywhere()
        assertNull(client.current())
        client.recover(proof).session.signOut()
        assertNull(client.current())
        client.recover(proof).session.deleteAccount()
        assertEquals("account", bodies.last()?.get("confirm"))
        assertNull(client.current())
    }

    @Test fun mathPracticeLimits() = runBlocking {
        val math = client("math-hyperdrive")
        math.submitConsent()
        val session = math.registerGoogle(Proof.Google("synthetic", math.googleNonce().value))
        refused<IllegalArgumentException> { session.attach("slot", PlayerSave(7, 1)) }
        session.sync(session.attach("slot", PlayerSave(6, 42)))
        assertEquals(42L, bodies.last()?.get("progress"))
    }
}
