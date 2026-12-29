# Instructions for AI agents

This is a GlidingApp application: a static website with plain HTML, CSS and JavaScript (no build step, no framework) that GlidingApp shows in a frame. It shows the METAR of the airfield. Read `README.md` first, and the README of https://github.com/GlidingApp/app_boilerplate for the API.

## Commands

- `pnpm install` once, then `pnpm start` (port 3000) to serve the folder.
- There is no build and there are no tests. Check by opening the app in GlidingApp.

## Structure

- `glidingConnector/index.js`: the connection with GlidingApp. **Never change it.**
- `main.js`: finds the ICAO code (day, then club, then the config answer `icao`), fetches the METAR and shows it.
- `manifest.json`: what the app needs. A change here must also be made in the app settings in GlidingApp; tell the user to do that.
- `glidingapp-app.txt`: the token that proves the address. Leave it unless the user gives you the token.

## Rules that never bend

- Keep it plain: no framework, no bundler, no dependencies in the page.
- Do not store club data or personal data on a server, and send none to any other service. Only the ICAO code goes to the METAR service.
- Never put passwords, API keys or tokens in the code or in the configuration answers.
- Do not add tracking or error reporting that sends club or member data.
- Signing in to GitHub, creating the app in GlidingApp, approving scopes and the privacy declaration are for the user to do.
