val ktlint: Configuration by configurations.creating

dependencies {
    ktlint("com.pinterest.ktlint:ktlint-cli:1.8.0") {
        attributes { attribute(Bundling.BUNDLING_ATTRIBUTE, objects.named(Bundling.EXTERNAL)) }
    }
}

// Rules live in the repository's .editorconfig.
val ktlintCheck by tasks.registering(JavaExec::class) {
    classpath = ktlint
    mainClass.set("com.pinterest.ktlint.Main")
    workingDir = rootDir
    args("--relative", "**/*.kt", "**/*.kts", "!**/build/**")
}

tasks.register("fastCheck") {
    dependsOn(ktlintCheck, ":game-services:testDebugUnitTest", ":game-services:assembleDebug")
}
