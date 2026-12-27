package com.dirtyredz.gameservices

import org.junit.Assert.assertEquals
import org.junit.Test

class GameServicesConfigTest {
    @Test
    fun retainsGameIdSuppliedByHost() {
        val config = GameServicesConfig(gameId = "example-game")

        assertEquals("example-game", config.gameId)
    }
}
