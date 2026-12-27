# game-services

Shared game services plugin (accounts and recovery, 13+ age gate, kids names, family boards, world leaderboard) for Star Sling, Math Hyperdrive and later games: database, Worker API and the in-app Android client.

The Worker runs locally with D1. The headless Android library is a scaffold. See `CLAUDE.md` for offline setup and checks, and `STRUCTURE.md` for the source map.

[S1 chosen scope](docs/plans/game-services-s1.md#chosen-scope) covers guarded previews and vault-only operations. game-services is the only authorized production deploy and migration path for the `star-sling` backend.

## One-time enrollment

The owner creates an **account API token** in the Cloudflare dashboard. The command stores it in 1Password. The documented `cf` OAuth grant lacks `account_api_tokens:create`.

1. Run `node scripts/cloudflare/login.mjs` for an offline preview and a prefilled dashboard link.
2. Choose the account containing `game-services-staging` D1 (the command assumes `56ef4f4b38de350ea7be124222d200cc`; pass `--account-id <id>` for another). If needed, open Manage account → Account API tokens → Create token.
3. Name it **Game Services Cloudflare**. Select account-wide **D1 Edit** and **Workers Scripts Edit**, **No expiration**, and nothing else. This one credential serves staging and production: replace broad Workers Scripts access with Specified Workers → Editor for only `game-services-staging` and `star-sling` (dk-86386f99).
4. Review the policy before creating and copying the token. Enrollment verifies active status, expiry and staging D1 identity. Only the dashboard review checks the permission set.
5. Run `node scripts/cloudflare/login.mjs --live` and approve 1Password. At `Copy the token now, then press Enter`, copy the token and press Enter. Nothing typed or pasted at that prompt is shown. The token is read from the Windows clipboard (only its length and last 4 characters are shown). The command never clears the clipboard: after it stores the token, copy something else yourself. A refused value is explained (never shown) and you get three tries. To paste or type it instead, add `--prompt` (interactive terminal, shows `*`; try right-click if Ctrl+V does nothing). The first live run may need network access to install the locked SDK with `npm ci --ignore-scripts` in `scripts/cloudflare/enrollment/`.

Expect `OK`. Enrollment refuses an existing active or archived item. On `FAILED`, inspect Agents before retrying and revoke any unused new token in Cloudflare. Never put the token in a command, file or chat.

### Agent access

For an authorized staging metadata check, use `mcp__onepassword-vault__run_with_secrets` with `cwd` set to the trusted checkout root and `CLOUDFLARE_ACCOUNT_ID` set in the process environment to the owner's account ID.

```json
{
  "command": "node node_modules/wrangler/bin/wrangler.js d1 info game-services-staging --env staging",
  "env": { "CLOUDFLARE_API_TOKEN": "op://Agents/Game Services Cloudflare/credential" }
}
```

The guarded `run.mjs` CLI reaches Cloudflare only with `--live` and reads the token for both staging and production from `GAME_SERVICES_CF_TOKEN` = `op://Agents/Game Services Cloudflare/credential`. Enrollment grants no release authority. Never use this credential on another game's resources.
