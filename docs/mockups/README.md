# Shared game screens · S0 review

Reference for the game teams only (owner ruling 2026-12-26: no shared screens). Each game builds its own.

Open an HTML sheet locally and scroll down through the states. Controls are static. Each PNG stacks the same states at the indicated viewport size. All players, crews and request references are fictional.

| Review sheet                               | Phone · 412 × 915                  | Desktop · 1280 × 800                   |
| ------------------------------------------ | ---------------------------------- | -------------------------------------- |
| [Star Sling](star-sling.html)              | [Phone](star-sling-phone.png)      | [Desktop](star-sling-desktop.png)      |
| [Math Hyperdrive](math-hyperdrive.html)    | [Phone](math-hyperdrive-phone.png) | [Desktop](math-hyperdrive-desktop.png) |
| [Second game](enrollment.html)             | [Phone](enrollment-phone.png)      | [Desktop](enrollment-desktop.png)      |
| [In-game deletion](deletion.html)          | [Phone](deletion-phone.png)        | [Desktop](deletion-desktop.png)        |
| [Public request and receipt](request.html) | [Phone](request-phone.png)         | [Desktop](request-desktop.png)         |

## Decisions for the owner

1. **Do the shared screens fit both games?** Compare the first two sheets in order. Each shows device age, the shared Account & recovery entry, a 13+ nickname, adult setup and a child picking the new player before their first turn. The account entry explains what travels across games. Star Sling keeps its balloons and picture set. Math Hyperdrive uses its cockpit art and pilot badges. Jetpack is a proposed picture name.
2. **Should Family membership stay separate for each game?** The first two enrollment frames start after checking a Star Sling credential, then after checking a Math Hyperdrive invitation. The player can decline either choice. Scores stay separate and World requires its own opt-in. The [last two frames](enrollment.html#child-account) propose recoverable accounts for under-13 devices within the closed family. They omit World and allow only picked names for Family.
3. **Are the two deletion scopes clear before confirmation?** Compare [one game](deletion.html#game) with [both games](deletion.html#all). Each removes the affected players’ entries while preserving other members’ boards. Separate local saves remain. The public form proposes a reply address for verification instructions after uninstall, with no web sign-in. The receipt records a request only. Ownership checks and backup retention still need definition before launch.

The [chosen scope](../plans/game-services.md#chosen-scope) requires approval before UI work. Cross-game sharing with real households needs separate approval. Existing Star Sling credential, recovery, device and board flows remain in its approved `docs/mockups/accounts-index.html`. These sheets reuse artwork from Star Sling’s `accounts-scores.html` and Math Hyperdrive’s `phone-family.html`.
