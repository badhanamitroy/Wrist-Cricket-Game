# Crease Clash

Browser-based wrist cricket with offline bot play and online two-player rooms.

Repository: [Wrist Cricket Game](https://github.com/badhanamitroy/Wrist-Cricket-Game)

Licensed under the [Apache License 2.0](LICENSE).

## File integrity

The included `SHA256SUMS` lists SHA-256 hashes for the project files. Run
`npm run verify` to check them. After intentionally changing project files,
run `npm run checksums` and review the updated manifest before committing.
The generator normalizes project text files to LF line endings.

## Local run

Use Node.js 22 or newer.

```powershell
npm ci
npm test
npm start
```

Open http://localhost:3000. Select Online Multiplayer, create a room and share its Game ID or invite link. The second player can join from any internet connection. For local testing use a second browser or private window.

The host chooses overs and wickets, then both players press Ready. The host calls the finger toss and both pick 1–6. The toss winner chooses bat or bowl. Start each innings to play. The server resolves both picks, wickets, targets and super overs. Missing picks are randomly selected after eight seconds. Players can reconnect to their seat for 45 seconds using the same browser tab.

## Render deployment

1. Put this project in a Git repository. Include package-lock.json, server/, src/, assets/, index.html, style.css and render.yaml. Exclude node_modules and .env.
2. In Render choose New → Blueprint and connect the repository.
3. After deployment, open the HTTPS URL. Create or join a room using that URL.

Manual Web Service settings are Node, Free, build `npm ci`, start `npm start`, health check `/health`. The server listens on Render's PORT and serves both the website and Socket.IO on the same port.

## Storage and limitations

Rooms live in one server process. Restarting or redeploying clears active rooms. Render Free can sleep after inactivity and take roughly a minute to wake. Offline stats remain in browser localStorage. Online accounts, persistent match history, admin ads and global leaderboard are not included. Rewarded wicket saves are unavailable in online matches.

Room codes identify rooms. Separate secret tokens identify seats for reconnect. Picks stay private until reveal. The server validates actions and decides results. Do not run multiple server instances with this in-memory room manager.
