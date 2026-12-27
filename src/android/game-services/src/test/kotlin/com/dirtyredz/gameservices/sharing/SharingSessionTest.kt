package com.dirtyredz.gameservices.sharing

import com.dirtyredz.gameservices.players.*
import com.dirtyredz.gameservices.scores.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class SharingSessionTest {
    private val files = mutableListOf<String>()
    private var opened = false
    private var device = Installation(true, Membership(0, termsVersion), true, age = DeviceAge.Under13)
    private val storage = object : FamilyStorage {
        override val token = "fixture"
        override fun load(configured: Boolean) = device
        override fun register(value: String) = error("Unexpected registration")
        override fun save(state: Installation) {
            device = state
        }
        override fun deleteFamily(database: String, preferenceSuffix: String) = error("Unexpected deletion")
        override fun open(database: String): BoardData {
            check(!opened)
            opened = true
            files.add(database)
            return object : BoardData {
                override fun close() {
                    opened = false
                }
                override fun remembered() = emptyList<PlayerName>()
                override val names = object : BoardFlags {
                    private var flags = NameState()
                    override fun read() = flags
                    override fun hide(key: String) {
                        flags = flags.copy(hidden = setOf(key))
                    }
                    override fun unhideAll() {
                        flags = NameState()
                    }
                    override fun confirm(keys: Collection<String>) = error("Unexpected sync")
                    override fun markMissing(keys: Set<String>) = error("Unexpected sync")
                    override fun discard(key: String) = error("Unexpected removal")
                }
                override val scores = object : ScoreCache {
                    private var rows = emptyList<Best>()
                    override fun read() = rows
                    override fun update(change: (List<Best>) -> List<Best>): List<Best> {
                        rows = change(rows)
                        return rows
                    }
                }
                override val pictures = object : PictureCache {
                    override fun read() = emptyList<PictureChoice>()
                    override fun save(rows: List<PictureChoice>) = error("Unexpected picture")
                }
            }
        }
    }

    @Test fun pickedOnlyAndHiddenPlayersAreCheckedAgainAtCommit() = runBlocking {
        val session = SharingSession.open(storage, "https://example.invalid", this)
        val family = session.state.value
        val typed = PlayerName.parse("Zyxsentinel")!!
        val fox = PlayerName.parse("Fox")!!
        assertNull(family.typed("Fox"))
        assertEquals(18, family.catalogue.size)
        assertFalse(session.choose(family.origin, typed, PlayerPicture.Fox))
        assertFalse(session.record(family.origin, typed, 10, 4000, 1))
        assertTrue(session.record(family.origin, fox, 0, 4000, 1))
        assertEquals(0, session.state.value.standings.single().score)
        session.hide(fox)
        assertFalse(session.record(family.origin, fox, 2, 4000, 1))
        assertTrue(session.state.value.standings.isEmpty())
        assertTrue(session.state.value.recents.isEmpty())
        assertFalse(PlayerPicture.Fox in session.state.value.catalogue)
        session.close()
        assertFalse(opened)
    }

    @Test fun ageCorrectionClosesOldScopeAndKeepsLocalPlayOffline() = runBlocking {
        val session = SharingSession.open(storage, "https://example.invalid", this)
        val child = session.state.value
        session.clearAge()
        assertNull(device.age)
        val local = session.state.value
        val player = requireNotNull(local.typed("Zyxsentinel"))
        assertFalse(child.origin.canRequest)
        assertFalse(session.record(child.origin, player, 7, 3000, 1))
        assertTrue(session.record(local.origin, player, 7, 3000, 1))
        session.selectFamily(false)
        session.setAge(DeviceAge.Adult)
        assertEquals(DeviceAge.Adult, device.age)
        assertEquals(listOf("board-0.db", "local.db", "local.db", "local.db"), files)
        session.close()
        assertFalse(opened)
    }
}
