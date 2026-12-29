# Clash Royale Webport

Webport by TS (pls @) | https://nostaliga.fun

## Run it

```
python serve.py
```

Then open http://localhost:8154. On a website, upload all the files and send these headers with them:
`Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`.

`assets.data` is split into 18 MB pieces (`assets.data.01`, `.02`, ...): the game joins them while loading. Upload all of them,
and `assets.data.json`.

## Server

The game plays on the server set near the top of the script in `index.html`:

```js
const endpoint = "https://nostaliga.fun";
```

The server's code: https://github.com/TS-DEV-DEBUG-V2/ClashRoyaleWebportServer-

# Static recompiled by tsarm32_64recomp-alpha (:
# thank you tsarm32_64recomp-alpha 
# (i made it btw)
