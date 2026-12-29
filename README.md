# METAR

A GlidingApp widget that shows the current METAR of your airfield, decoded for the things a pilot looks for first: wind, visibility, clouds, temperature and QNH. It is plain HTML, CSS and JavaScript, with no build step and no framework.

Built from the [application boilerplate](https://github.com/GlidingApp/app_boilerplate): read its README for how apps work, how to try an app in your club and how to publish it.

## Which airfield

1. The airfield of the day (`day.read`), if it has an ICAO code.
2. Otherwise the first airfield of the club with an ICAO code (`club.read`).
3. Otherwise the ICAO code that the application admin fills in as the answer to the question in the manifest.

The METAR comes from `metar.vatsim.net` and is refreshed every 10 minutes. Only the ICAO code is sent there, no club or member data.

## Try it on your computer

1. Run `pnpm install`, then `pnpm start`. The app runs on `http://localhost:3000`.
2. In GlidingApp, go to **Admin** > **Apps**, create an app and in the **Configuration** tab enter port `3000`.
3. Copy `manifest.json` into the form: the two scopes with their reason, the place (**dashboard widget**) and the question under **Extra configuration**.
4. Open the dashboard.

## Publish it

1. Push this folder to GitHub and set **Settings** > **Pages** > **Source** to **GitHub Actions**. Every push to `main` publishes the app at `https://glidingapp.github.io/app_metar/`.
2. Put the token of the app in `glidingapp-app.txt` and push.
3. In GlidingApp, fill in the address under **Publication**, check the domain and publish the app to private.

## Files

| File | What it is |
|---|---|
| `index.html`, `style.css` | The page |
| `main.js` | Finds the ICAO code, loads the METAR and shows it |
| `glidingConnector/` | The connection with GlidingApp. Do not change it |
| `manifest.json` | What the app needs, copy it into the app settings in GlidingApp |
| `glidingapp-app.txt` | The token that proves the address |
