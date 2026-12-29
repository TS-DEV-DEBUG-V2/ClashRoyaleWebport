// Download store for the big game files (game.wasm, image.bin, assets.data), Clash Royale copy: kept in the browser's
// Cache Storage (one cache, "clashroyale-web"), fetched again only when the server copy changes (its size and
// Last-Modified/ETag are part of the key; older copies are deleted). Nothing else is stored on the device: the
// account and the game's saves live on the server. Uses url.gz when the server has it. Game assets are then read
// from memory, file by file.
(() => {
  const CACHE = 'clashroyale-web';
  const abs = u => new URL(u, location.href).href;
  async function head(url) {
    try {
      const h = await fetch(url, {method: 'HEAD', cache: 'no-store'});
      if (h.ok) return {total: +h.headers.get('Content-Length') || 0, version: h.headers.get('Last-Modified') || h.headers.get('ETag') || ''};
    } catch (e) { /* offline */ }
    return null;
  }
  // download with progress; .gz bodies are inflated as they arrive
  async function download(url, gz, total, onProgress) {
    const r = await fetch(url, {cache: 'no-store'});
    if (!r.ok || !r.body) throw new Error(url + ': HTTP ' + r.status);
    let have = 0;
    const counted = r.body.pipeThrough(new TransformStream({transform(chunk, ctl) {
      have += chunk.byteLength; if (onProgress) onProgress({type: 'progress', have, total}); ctl.enqueue(chunk); }}));
    const body = gz ? counted.pipeThrough(new DecompressionStream('gzip')) : counted;
    return await new Response(body).blob();
  }
  // the file as a Blob, from the cache when current
  async function cachedBlob(url, onProgress) {
    let cache = null; try { cache = await caches.open(CACHE); } catch (e) { /* no Cache Storage: plain download */ }
    const gzMeta = await head(url + '.gz'), meta = gzMeta && gzMeta.total ? gzMeta : await head(url);
    const gz = !!(gzMeta && gzMeta.total);
    const base = abs(url) + '?stored=';      // a query: Cache Storage ignores #fragments when matching
    if (!meta) {                                  // offline: whatever copy is stored
      if (cache) for (const k of await cache.keys()) if (k.url.startsWith(base)) { const r = await cache.match(k); if (r) return r.blob(); }
      throw new Error(url + ': offline and not stored');
    }
    const key = base + encodeURIComponent(meta.total + ':' + meta.version + (gz ? ':gz' : ''));
    if (cache) { const hit = await cache.match(key); if (hit) return hit.blob(); }
    const blob = await download(url + (gz ? '.gz' : ''), gz, meta.total, onProgress);
    if (cache) {
      try {
        // older copies of this file: other versions, and entries of an earlier build keyed without the query
        for (const k of await cache.keys()) if ((k.url.startsWith(base) && k.url !== key) || k.url.split('?')[0].split('#')[0] === abs(url) && !k.url.includes('?stored=')) await cache.delete(k);
        await cache.put(key, new Response(blob, {headers: {'Content-Length': String(blob.size)}}));
      } catch (e) { console.warn('[store] could not keep ' + url + ' in Cache Storage:', e); }
    }
    return blob;
  }

  // A file kept in pieces (url.json lists them: {size, sha256, parts}), joined here into one Blob. A piece is asked for
  // again when the connection drops, and pieces that are already here are not downloaded twice.
  async function joinedBlob(url, onProgress) {
    let cache = null; try { cache = await caches.open(CACHE); } catch (e) { /* no Cache Storage: plain download */ }
    const base = abs(url) + '?stored=';
    let list = null; try { const r = await fetch(url + '.json', {cache: 'no-store'}); if (r.ok) list = await r.json(); } catch (e) { /* offline */ }
    if (!list) {
      if (cache) for (const k of await cache.keys()) if (k.url.startsWith(base)) { const r = await cache.match(k); if (r) return r.blob(); }
      throw new Error(url + ': offline and not stored');
    }
    const key = base + list.sha256;
    if (cache) { const hit = await cache.match(key); if (hit) return hit.blob(); }
    const blobs = []; let done = 0;
    for (const part of list.parts) {
      for (let tries = 1; ; tries++) {
        try { blobs.push(await download(part + '?v=' + list.sha256.slice(0, 12), false, 0, p => onProgress && onProgress({type: 'progress', have: done + p.have, total: list.size}))); break; }
        catch (e) { if (tries >= 4) throw e; await new Promise(r => setTimeout(r, 1000 * tries)); }
      }
      done += blobs[blobs.length - 1].size;
    }
    const blob = new Blob(blobs);
    if (blob.size !== list.size) throw new Error(url + ': the pieces do not fit together (' + blob.size + ' of ' + list.size + ' bytes)');
    if (cache) {
      try {
        for (const k of await cache.keys()) if (k.url.startsWith(base) && k.url !== key) await cache.delete(k);
        await cache.put(key, new Response(blob, {headers: {'Content-Length': String(blob.size)}}));
      } catch (e) { console.warn('[store] could not keep ' + url + ' in Cache Storage:', e); }
    }
    return blob;
  }

  // Build /assets/... in MEMFS, file contents read from the assets.data bytes on first use.
  function mountLazy(FS, index, read) {
    const dirs = new Set();
    for (const [path, off, len] of index.files) {
      const full = '/assets/' + path, slash = full.lastIndexOf('/'), dir = full.slice(0, slash);
      if (!dirs.has(dir)) { FS.mkdirTree(dir); dirs.add(dir); }
      const node = FS.createFile(dir, full.slice(slash + 1), null, true, false);
      node._assetOff = off; node._assetLen = len; node.usedBytes = len;
      Object.defineProperty(node, 'contents', {
        get() { return this._own || read(this._assetOff, this._assetLen); },
        set(v) { this._own = v; },
        configurable: true,
      });
    }
    return {stats: {}, cachedBytes: () => 0, clear: () => {}};
  }

  window.AssetStore = {
    opfsOk: false,
    async response(url, type, onProgress) {
      return new Response(await cachedBlob(url, onProgress), {headers: {'Content-Type': type}});
    },
    async bytes(url, onProgress) {
      return new Uint8Array(await (await cachedBlob(url, onProgress)).arrayBuffer());
    },
    async openAssets(onProgress) {
      const index = await (await fetch('assets_index.json', {cache: 'no-store'})).json();
      const all = new Uint8Array(await (await joinedBlob('assets.data', onProgress)).arrayBuffer());
      const read = (offset, len) => all.subarray(offset, offset + len);
      return {index, mode: 'cache storage', mount: FS => mountLazy(FS, index, read)};
    },
  };
})();
