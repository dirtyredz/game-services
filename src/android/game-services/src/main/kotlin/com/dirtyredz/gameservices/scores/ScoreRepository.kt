package com.dirtyredz.gameservices.scores

import com.dirtyredz.gameservices.players.allowedOn
import com.dirtyredz.gameservices.sharing.Installation
import com.dirtyredz.gameservices.players.PictureChoice
import com.dirtyredz.gameservices.players.PictureRepository
import com.dirtyredz.gameservices.players.PlayerName
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

enum class Sharing { Local, Refreshing, Cached, Shared, Rejected, Full, Invalid, Removed }

internal class ScoreRepository(
    private val cache: ScoreCache,
    private val api: ScoreApi?,
    private val pictures: PictureRepository? = null,
    private val names: NameCache? = null,
    private val onNames: (NameState) -> Unit = {},
    private val onRoster: (List<PlayerName>) -> Unit = {},
    private val installation: Installation? = null,
    private val display: (List<Best>) -> Unit
) {
    private val storage = Mutex()
    private val sync = Mutex()
    private val discarded = mutableSetOf<String>()

    suspend fun load() = storage.withLock {
        reloadNames()
        display(withContext(Dispatchers.IO) { cache.read() })
    }

    private suspend fun update(change: (List<Best>) -> List<Best>) = storage.withLock {
        display(withContext(Dispatchers.IO) { cache.update(change) })
    }

    // Leaving the activity cancels the caller, so a finished run's save must complete regardless.
    suspend fun record(player: PlayerName, score: Int, durationMs: Long, startLevel: Int = 1) = withContext(NonCancellable) {
        update { if (player.key in discarded) it else it.record(player, score, durationMs, startLevel) }
    }

    private suspend fun merge(remote: List<Best>, snapshot: Boolean = false) = update { current ->
        val rows = current.filter { names != null || !snapshot || it.recent || it.pending }.associateByTo(linkedMapOf()) { it.player.key }
        for (row in remote) {
            if (row.player.key in discarded) continue
            val old = rows[row.player.key]
            if (old == null || row.score >= old.score) {
                rows[row.player.key] = row.copy(pending = false, recent = old?.recent == true)
            }
        }
        rows.values.toList()
    }

    private suspend fun reloadNames(): NameState {
        val state = withContext(Dispatchers.IO) { names?.read() } ?: NameState()
        discarded.addAll(state.removed)
        onNames(state)
        return state
    }

    suspend fun discard(key: String) = storage.withLock {
        discarded.add(key)
        pictures?.discard(key)
        withContext(Dispatchers.IO) {
            if (names == null) cache.update { rows -> rows.filterNot { it.player.key == key } }
            else names.discard(key)
        }
        reloadNames()
        display(withContext(Dispatchers.IO) { cache.read() })
    }

    private suspend fun reject(key: String, error: ScoreRejected, score: Best? = null, edit: PictureChoice? = null): Sharing {
        if (!error.terminal) throw error
        if (error.status == 410) {
            withContext(NonCancellable) { discard(key) }
        } else {
            if (score != null) update { rows ->
                rows.map {
                    if (it.player.key == key && it.score == score.score) it.copy(pending = false) else it
                }
            }
            if (edit != null) pictures?.reject(edit)
        }
        return when (error.status) {
            409 -> Sharing.Full
            410 -> Sharing.Removed
            else -> Sharing.Invalid
        }
    }

    suspend fun refresh(allowUpload: Boolean = true, verifyEmpty: () -> Unit = { check(names == null) }): Sharing = sync.withLock {
        val server = api ?: return@withLock Sharing.Local
        try {
            suspend fun standings() = withContext(Dispatchers.IO) {
                server.standings().also { if (it.isEmpty()) verifyEmpty() }
            }
            var status = Sharing.Shared
            val state = reloadNames()
            val before = if (state.confirmed.isEmpty() && installation?.pickedNamesOnly != true) null else standings()
            val current = before.orEmpty().associateBy { it.player.key }
            fun eligible(player: PlayerName): Boolean {
                if (!state.visible(player.key) || player.key in discarded) return false
                val device = installation ?: return true
                val existing = current[player.key]?.player
                return player.allowedOn(device.active, existing != null, device.pickedNamesOnly)
            }
            fun shared(player: PlayerName) = if (installation?.pickedNamesOnly == true)
                current[player.key]?.player ?: player else player
            // Absence suspends uploads. Only removal or 410 deletes saved work.
            val missing = before?.let { state.missing(it) }.orEmpty()
            if (missing.isNotEmpty()) {
                withContext(Dispatchers.IO) { names?.markMissing(missing) }
                reloadNames()
                status = Sharing.Removed
            }
            val pending = if (!allowUpload) emptyList() else withContext(Dispatchers.IO) {
                cache.read().filter { it.pending && it.durationMs != null }
            }
            val queuedPictures = pictures?.pending().orEmpty().associateBy { it.player.key }
            for (row in pending) {
                if (!eligible(row.player) || row.player.key in missing) continue
                try {
                    val ack = withContext(Dispatchers.IO) { server.submit(row.copy(player = shared(row.player))) }
                    check(ack.player.key == row.player.key && ack.score >= row.score)
                    withContext(Dispatchers.IO) { names?.confirm(listOf(ack.player.key)) }
                    merge(listOf(ack))
                } catch (error: ScoreRejected) {
                    status = reject(row.player.key, error, row, queuedPictures[row.player.key])
                }
            }
            val edits = if (allowUpload) pictures?.pending().orEmpty().filterNot {
                !eligible(it.player) || it.player.key in missing
            } else emptyList()
            for (choice in edits) {
                try {
                    withContext(Dispatchers.IO) { server.putPicture(choice.copy(player = shared(choice.player))) }
                    pictures?.acknowledge(choice)
                } catch (error: ScoreRejected) {
                    status = reject(choice.player.key, error, edit = choice)
                }
            }
            val standings = (if (before != null && pending.isEmpty() && edits.isEmpty()) before
                else standings()).filterNot { it.player.key in discarded }
            val absent = reloadNames().missing(standings)
            if (absent.isNotEmpty()) {
                withContext(Dispatchers.IO) { names?.markMissing(absent) }
                status = Sharing.Removed
            }
            withContext(Dispatchers.IO) { names?.confirm(standings.map { it.player.key }) }
            reloadNames()
            pictures?.merge(standings.mapNotNull { row ->
                row.picture?.let { PictureChoice(row.player, it, pending = false) }
            })
            merge(standings.mapNotNull { row -> row.score?.let { Best(row.player, it) } }, snapshot = true)
            onRoster(standings.filter { it.score == null }.map { it.player })
            status
        } catch (failure: DeviceRevoked) {
            throw failure
        } catch (failure: UnknownToken) {
            throw failure
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: ScoreRejected) {
            Sharing.Rejected
        } catch (_: Exception) {
            Sharing.Cached
        }
    }
}
