package com.dirtyredz.gameservices.world

import com.dirtyredz.gameservices.accounts.*
import java.io.IOException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext

data class Enrollment(val alias: String, val picture: Int)
data class WorldStatus(val enrolled: Boolean, val alias: String?, val picture: Int?, val best: Int?, val maxStart: Int)
class RankedAttempt internal constructor(
    val id: String,
    val profile: String,
    val startLevel: Int,
    val rules: Int,
    val expires: Long
)
class CompletedAttempt internal constructor(val attempt: RankedAttempt, val score: Int, val durationMs: Long)
data class WorldReceipt(val attempt: String, val best: Int, val maxStart: Int)
class WorldRejected internal constructor(failure: AccountRejected) : AccountRejected(failure.status, failure.decision) {
    init {
        initCause(failure)
    }
}
data class RankedPlayer(val alias: String, val picture: Int, val best: Int, val rank: Long)
data class Standings(val top: List<RankedPlayer>, val own: RankedPlayer?)
enum class ReportReason { Alias, Score }

private fun valid(condition: Boolean) {
    if (!condition) throw IOException("Invalid World response")
}

private fun Fields.int(key: String, range: IntRange): Int {
    val value = number(key)
    valid(value >= range.first && value <= range.last)
    return value.toInt()
}

private fun Fields.maxStart(best: Int?): Int {
    val level = int("maxStart", 1..334)
    valid(level == (best ?: 0) / 30 + 1)
    return level
}

private fun Fields.player() = RankedPlayer(
    string("alias"),
    int("picture", 0..17),
    int("best", 0..9999),
    number("rank").also { valid(it > 0) }
)

private fun Fields.issued() = RankedAttempt(
    string("attempt"),
    string("profile"),
    int("startLevel", 1..334),
    int("rules", 1..1),
    number("expires")
)

private fun Fields.completed() = CompletedAttempt(issued(), number("score").toInt(), number("durationMs"))

class WorldClient internal constructor(private val client: AccountClient, private val session: String) {
    private suspend fun <T> use(block: AccountClient.Operation.() -> T) = client.useSession(session) {
        requireWorld()
        val now = seconds
        val current = attempts.filterValues { it.fields().number("expires") > now }
        if (current.size != attempts.size) updateAttempts(current)
        block().also { requireWorld() }
    }

    suspend fun enroll(profile: String, revision: Long, picture: Int, optIn: Boolean): Enrollment = use {
        require(optIn && revision > 0 && picture in 0..17)
        val result = call(
            "world/enroll",
            mapOf("profile" to profile, "revision" to revision, "picture" to picture, "optIn" to true)
        )
        valid(result.number("picture") == picture.toLong())
        Enrollment(result.string("alias"), picture)
    }

    private fun AccountClient.Operation.readStatus(profile: String): WorldStatus {
        val result = call("world/status", mapOf("profile" to profile))
        val enrolled = result["enrolled"] as? Boolean ?: throw IOException("Missing enrollment")
        val best = result["best"]?.let { result.int("best", 0..9999) }
        return WorldStatus(
            enrolled,
            if (enrolled) result.string("alias") else null,
            result["picture"]?.let { result.int("picture", 0..17) },
            best,
            result.maxStart(best)
        )
    }

    suspend fun status(profile: String): WorldStatus = use { readStatus(profile) }

    suspend fun issue(profile: String, startLevel: Int): RankedAttempt = use {
        val status = readStatus(profile)
        require(status.enrolled && startLevel in 1..status.maxStart)
        val result = call("world/attempt", mapOf("profile" to profile, "startLevel" to startLevel))
        val entry = mapOf(
            "profile" to profile,
            "attempt" to result.string("attempt"),
            "startLevel" to result.number("startLevel"),
            "rules" to result.number("rules"),
            "expires" to result.number("expires")
        )
        val attempt = entry.issued()
        valid(attempt.startLevel == startLevel && attempt.expires > seconds && attempt.id !in attempts)
        updateAttempts(attempts + (attempt.id to entry))
        attempt
    }

    suspend fun complete(attempt: RankedAttempt, score: Int, durationMs: Long): CompletedAttempt =
        withContext(NonCancellable) {
            use {
                val issued = attempts[attempt.id]?.fields() ?: error("Attempt unavailable")
                check(issued["profile"] == attempt.profile && "score" !in issued)
                val entry = issued + mapOf("score" to score, "durationMs" to durationMs)
                updateAttempts(attempts + (attempt.id to entry))
                entry.completed()
            }
        }

    suspend fun pending(): List<CompletedAttempt> = use {
        attempts.values.mapNotNull { raw -> raw.fields().takeIf { "score" in it }?.completed() }
    }

    suspend fun submit(turn: CompletedAttempt): WorldReceipt = use {
        val id = turn.attempt.id
        val entry = attempts[id]?.fields() ?: error("Attempt unavailable")
        check(entry["profile"] == turn.attempt.profile && "score" in entry)
        val result = try {
            call("world/submit", entry - "expires")
        } catch (failure: WorldRejected) {
            if (failure.status == 409 || failure.status == 422) updateAttempts(attempts - id)
            throw failure
        }
        val best = result.int("best", 0..9999)
        valid(result.string("attempt") == id && best >= entry.number("score"))
        val receipt = WorldReceipt(id, best, result.maxStart(best))
        updateAttempts(attempts - id)
        receipt
    }

    suspend fun standings(profile: String): Standings = use {
        val result = call("world/standings", mapOf("profile" to profile))
        val top = result.rows("top")
        valid(top.size <= 100 && "own" in result)
        Standings(top.map { it.player() }, result["own"]?.fields()?.player())
    }

    suspend fun block(profile: String, target: RankedPlayer) = use {
        valid(call("world/block", mapOf("profile" to profile, "target" to target.alias))["blocked"] == true)
    }

    suspend fun blocked(profile: String): List<String> = use {
        call("world/blocked", mapOf("profile" to profile)).rows("blocked").map { it.string("alias") }
    }

    suspend fun unblock(profile: String, target: String) = use {
        valid(call("world/unblock", mapOf("profile" to profile, "target" to target))["blocked"] == false)
    }

    suspend fun report(profile: String, target: RankedPlayer, reason: ReportReason) = use {
        valid(
            call(
                "world/report",
                mapOf(
                    "profile" to profile,
                    "target" to target.alias,
                    "reason" to reason.name.lowercase()
                )
            )["reported"] == true
        )
    }

    suspend fun withdraw(profile: String) = use {
        valid(call("world/withdraw", mapOf("profile" to profile))["withdrawn"] == true)
        updateAttempts(attempts.filterValues { it.fields()["profile"] != profile })
    }
}
