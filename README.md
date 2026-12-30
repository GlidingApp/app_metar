# METAR

A first test app for GlidingApp that shows the current METAR of your airfield, with a wind rose: the runway with its numbers, the wind arrow, and the crosswind. It is plain HTML, CSS and JavaScript, with no build step and no framework.

Clubs are free to use it as it is, or to adapt it to their own needs. Copy the code, change it and publish your own version.

Built from the [application boilerplate](https://github.com/GlidingApp/app_boilerplate): read its README for how apps work, how to try an app in your club and how to publish it.

## Which airfield

1. The ICAO code that the application admin fills in as `override_airfield`.
2. Otherwise the first airfield of the club with an ICAO code (`club.read`).

The optional `airfield_orientation` (for example `31/13`) draws the runway in the wind rose and shows the crosswind as an arrow with `L` or `R`.

The METAR comes from `metar.vatsim.net` and is refreshed every 10 minutes. Only the ICAO code is sent there, no club or member data.

## Files

| File | What it is |
|---|---|
| `index.html`, `style.css` | The page |
| `main.js` | Finds the ICAO code, loads the METAR and draws the wind rose |
| `glidingConnector/` | The connection with GlidingApp. Do not change it |
| `manifest.json` | What the app needs, copy it into the app settings in GlidingApp |
| `glidingapp-app.txt` | The token that proves the address |
