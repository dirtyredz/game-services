tasks.register("fastCheck") {
    dependsOn(":game-services:testDebugUnitTest", ":game-services:assembleDebug")
}
