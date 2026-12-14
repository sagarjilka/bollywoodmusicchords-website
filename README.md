# Bandish Live (formerly Bollywood Music Chords)

Public website for the Bandish Live app, published with GitHub Pages at:

```text
https://bollywoodmusicchords.com
```

- `index.html` + `site.css` + `site.js`: the home (landing) page
- `privacy.html`, `terms.html`, `support.html` + `site.css` + `legal.css`: the pages the app and the App Store listing link to (keep these URLs working)
- `songs.html` + `songs.css` + `songs.js`: the public song list (no song count anywhere, by choice)
- `icon-512.png`, `icon-180.png`, `favicon-64.png`: the app icon for link previews and browser tabs
- `CNAME`: the custom domain

## Refreshing the song list

`songs.html` has a copy of the list baked in, so it shows at once and without JavaScript; in the browser, `songs.js` then swaps in the live list from the server's public endpoint. To update the baked copy, run `node tools/refresh-songs.mjs` (Node 22, no install) and commit `songs.html`. It rewrites only the part between the `songs:start` and `songs:end` comments, and writes nothing if the server is down or the list comes back empty (`--check` previews, `--url` or `--from file.json` use another source). Run it as soon as the endpoint is live, and again when songs are added: until the baked copy has film, year and singers, the search box offers song titles only while the live list loads.

The reviewer dashboard and the chart pipeline live in a separate private repository. Don't link to them from this public site.
