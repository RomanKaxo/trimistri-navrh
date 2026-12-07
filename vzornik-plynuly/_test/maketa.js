/* Maketa vykreslovače WebGL pro automatické testy vzorníku (bez grafické karty, deterministická).
   Nahradí canvas.getContext('webgl') falešným kontextem, který nic nekreslí, ale eviduje:
   - kreslení podle druhu programu (bake = pečení map, draw = světelný průchod nebo beton/travertino, present = složení na plátno),
   - jednotky textur (limit MAX_TEXTURE_IMAGE_UNITS), obsah textury na jednotce v okamžiku kreslení a nahrání obrázků,
   - ztrátu a obnovu kontextu (zdroje ze staré epochy po obnově jsou neplatné),
   - načítání obrázků podle URL (Image.src).
   Nastavení se předává před načtením stránky: window.__MK = { units: 8, mrt: false, mrtFail: false }. Výsledky v window.__mk. */
(() => {
  const CFG = Object.assign({ units: 8, mrt: false, mrtFail: false, drawBuffers: 4, compileMs: 0 }, window.__MK || {});
  const mk = window.__mk = {
    cfg: CFG, errors: [], events: [], uploads: [], imgLoads: {}, allocs: [], ctxs: [], links: [], spans: [], qDel: 0, queries: 0,
    n: { room: {}, detail: {}, other: {} },
    count(ctx, cls) { return (this.n[ctx] || {})[cls] || 0; },
    reset() { this.errors = []; this.events = []; this.uploads = []; this.imgLoads = {}; this.allocs = []; this.links = []; this.spans = []; this.qDel = 0; this.queries = 0; this.n = { room: {}, detail: {}, other: {} }; },
    uploadsOf(name, ctx) { return this.uploads.filter(u => u.name === name && (!ctx || u.ctx === ctx)).length; },
    loadsOf(name) { return Object.entries(this.imgLoads).filter(([u]) => u.split('?')[0].endsWith(name)).reduce((s, [, n]) => s + n, 0); }
  };
  const base = u => String(u).split('?')[0].split('/').pop();

  /* počítání načtení obrázků (každé přiřazení Image.src je jedno načtení z pohledu stránky) */
  const sd = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    configurable: true, enumerable: true, get() { return sd.get.call(this); },
    set(v) { mk.imgLoads[v] = (mk.imgLoads[v] || 0) + 1; sd.set.call(this, v); }
  });

  const realGet = HTMLCanvasElement.prototype.getContext;
  const GLC = {}; Object.getOwnPropertyNames(WebGLRenderingContext).forEach(k => { if (typeof WebGLRenderingContext[k] === 'number') GLC[k] = WebGLRenderingContext[k]; });
  const ctxName = cv => (cv.hasAttribute('data-vzornik-canvas') ? 'room' : cv.hasAttribute('data-vzornik-detail') ? 'detail' : 'other');
  const cls = fs => (/uOrg/.test(fs) ? 'bake' : /uPrev/.test(fs) ? 'blit' : /uSample/.test(fs) ? 'trav' : /uPh0/.test(fs) ? 'beton' : /uT0/.test(fs) ? 'light' : 'other');

  function make(cv) {
    const name = ctxName(cv);
    let epoch = 0, lost = false, ids = 0;
    const S = { unit: 0, units: {}, fbo: null, prog: null, texCount: 0 };
    const err = m => { mk.errors.push(name + ': ' + m); };
    const alive = (o, what) => { if (o && o.epoch !== epoch) err('zdroj ze staré epochy (' + what + ')'); };
    const ext = {
      OES_standard_derivatives: {}, KHR_parallel_shader_compile: { COMPLETION_STATUS_KHR: 0x91B1 },
      WEBGL_draw_buffers: CFG.mrt ? { COLOR_ATTACHMENT0_WEBGL: 0x8CE0, COLOR_ATTACHMENT1_WEBGL: 0x8CE1, COLOR_ATTACHMENT2_WEBGL: 0x8CE2, COLOR_ATTACHMENT3_WEBGL: 0x8CE3, MAX_DRAW_BUFFERS_WEBGL: 0x8824, drawBuffersWEBGL() { S.drawBuffers = true; } } : null,
      EXT_disjoint_timer_query: CFG.timer ? { TIME_ELAPSED_EXT: 0x88BF, QUERY_RESULT_EXT: 0x8866, QUERY_RESULT_AVAILABLE_EXT: 0x8867, GPU_DISJOINT_EXT: 0x8FBB,
        createQueryEXT: () => ({ t0: 0, t1: 0 }), beginQueryEXT(t, q) { q.t0 = performance.now(); q.tile = !!S.scissor; S.q = q; }, endQueryEXT() { if (S.q) S.q.t1 = performance.now(); S.q.ms = S.q.tile ? (CFG.tileGpuMs || 0) : CFG.gpuMs; mk.queries = (mk.queries || 0) + 1; },
        getQueryObjectEXT(q, p) { return p === 0x8867 ? performance.now() >= q.t1 + q.ms : q.ms * 1e6; }, deleteQueryEXT() { mk.qDel++; } } : null,
      WEBGL_lose_context: {
        loseContext() { if (lost) return; lost = true; const e = new Event('webglcontextlost', { cancelable: true }); cv.dispatchEvent(e); },
        restoreContext() { if (!lost) return; setTimeout(() => { lost = false; epoch++; S.unit = 0; S.units = {}; S.fbo = null; S.prog = null; cv.dispatchEvent(new Event('webglcontextrestored')); }, 0); }
      }
    };
    const api = {
      canvas: cv, drawingBufferWidth: cv.width, drawingBufferHeight: cv.height,
      isContextLost: () => lost,
      getExtension: n => (n in ext ? ext[n] : null),
      getParameter: p => (p === GLC.MAX_TEXTURE_IMAGE_UNITS || p === GLC.MAX_COMBINED_TEXTURE_IMAGE_UNITS ? CFG.units : p === 0x8824 ? CFG.drawBuffers : p === GLC.VERSION ? 'WebGL 1.0 (maketa)' : 0),
      getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
      createBuffer: () => ({ epoch }), bindBuffer() { }, bufferData() { }, enableVertexAttribArray() { }, vertexAttribPointer() { }, disable(k) { if(k===GLC.SCISSOR_TEST)S.scissor=false; }, enable(k) { if(k===GLC.SCISSOR_TEST)S.scissor=true; }, viewport() { }, pixelStorei() { },
      createShader: type => ({ type, src: '', epoch }), shaderSource: (s, src) => { s.src = src; }, compileShader() { }, getShaderInfoLog: () => '',
      createProgram: () => ({ id: ++ids, vs: null, fs: null, uni: {}, epoch }),
      attachShader: (p, s) => { if (s.type === GLC.FRAGMENT_SHADER) p.fs = s; else p.vs = s; },
      bindAttribLocation() { }, linkProgram(p) { p.tl = performance.now(); p.cls = cls(p.fs ? p.fs.src : ''); const f = p.fs ? p.fs.src : ''; mk.links.push({ ctx: name, cls: p.cls, t: performance.now(), travConst: /const float uTech=3\./.test(f), modeConst: (/const float uMode=([01])\./.exec(f) || [])[1] || null, len: f.length }); }, getProgramInfoLog: () => '',
      getProgramParameter(p, q) {
        if (q === GLC.LINK_STATUS) return !(CFG.mrtFail && p.fs && /GL_EXT_draw_buffers/.test(p.fs.src));
        if (q === 0x91B1) { const ok = performance.now() - p.tl >= CFG.compileMs; if (ok && !p.tc) { p.tc = performance.now(); mk.spans.push({ ctx: name, cls: p.cls, a: p.tl, b: p.tc }); } return ok; }
        return 1;
      },
      useProgram(p) { alive(p, 'program'); S.prog = p; },
      getUniformLocation(p, n) { const nn = n.replace(/\[0\]$/, ''); const src = (p.fs ? p.fs.src : '') + (p.vs ? p.vs.src : ''); if (!new RegExp('uniform[^;]*\\b' + nn + '\\b').test(src)) return null; return { p, n: nn, sampler: new RegExp('sampler2D[^;]*\\b' + nn + '\\b').test(src) }; },
      uniform1i(l, v) { if (!l) return; l.p.uni[l.n] = v; if (l.sampler && v >= CFG.units) err('sampler ' + l.n + ' na jednotce ' + v + ' (limit ' + CFG.units + ')'); },
      uniform1f(l, v) { if (l) l.p.uni[l.n] = v; }, uniform2f() { }, uniform3f() { }, uniform2fv() { }, uniform3fv() { }, uniform4fv() { }, uniformMatrix3fv() { },
      createTexture: () => ({ id: ++S.texCount, content: null, uploads: 0, epoch }),
      activeTexture(e) { const u = e - GLC.TEXTURE0; if (u < 0 || u >= CFG.units) { err('activeTexture na jednotce ' + u + ' (limit ' + CFG.units + ')'); S.unit = -1; return; } S.unit = u; },
      bindTexture(t, tex) { if (S.unit < 0) return; alive(tex, 'textura'); S.units[S.unit] = tex; },
      texParameteri() { }, generateMipmap() { },
      texImage2D(...a) {
        const t = S.units[S.unit]; if (!t) { if (S.unit >= 0) err('texImage2D bez navázané textury'); return; }
        if (a.length === 6) { const img = a[5]; t.content = img && img.src ? base(img.src) : '?'; t.uploads++; mk.uploads.push({ ctx: name, name: t.content, unit: S.unit, tex: t.id }); }
        else if (a.length >= 9) { t.content = a[8] ? 'data' : 'prazdna'; mk.allocs.push({ ctx: name, w: a[3], h: a[4], unit: S.unit, tex: t.id }); }
      },
      createFramebuffer: () => ({ id: ++ids, att: [], epoch }),
      bindFramebuffer(t, f) { S.fbo = f; }, framebufferTexture2D(t, att, tt, tex) { if (S.fbo) S.fbo.att[att - 0x8CE0 < 0 ? 0 : att - 0x8CE0] = tex; },
      checkFramebufferStatus: () => GLC.FRAMEBUFFER_COMPLETE, deleteTexture() { },
      readPixels(x, y, w, h, f, t, px) { mk.readPixels = (mk.readPixels || 0) + 1; },
      getError: () => 0,
      drawArrays() {
        if (lost) return;
        const p = S.prog; if (!p) { err('kreslení bez programu'); return; }
        alive(p, 'program');
        const c = p.cls, samp = {};
        Object.keys(p.uni).forEach(k => {
          const loc = api.getUniformLocation(p, k); if (!loc || !loc.sampler) return;
          const u = p.uni[k], t = S.units[u];
          if (u >= CFG.units) err('vzorkování z jednotky ' + u + ' (limit ' + CFG.units + ')');
          else if (!t) err('sampler ' + k + ' bez textury na jednotce ' + u);
          else { alive(t, 'textura ' + k); samp[k] = t.content; }
        });
        const draws = S.fbo ? S.fbo.att.filter(Boolean).length : 0;
        const kind = c === 'blit' ? 'present' : c === 'bake' ? 'bake' : 'draw';
        const n = mk.n[name]; n[kind] = (n[kind] || 0) + 1; if (kind !== c) n[c] = (n[c] || 0) + 1;
        if (c === 'bake') { n.bakeTargets = (n.bakeTargets || 0) + Math.max(1, S.fbo ? S.fbo.att.filter(Boolean).length : 1); }
        mk.events.push({ ctx: name, cls: c, kind, t: performance.now(), samp, fbo: !!S.fbo, w: cv.width, h: cv.height });
      }
    };
    return new Proxy(api, {
      get(t, k) { if (k in t) return t[k]; if (k in GLC) return GLC[k]; return () => { }; },
      has(t, k) { return k in t || k in GLC; }
    });
  }
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    if (type !== 'webgl') return realGet.call(this, type, attrs);
    if (!this.__fake) { this.__fake = make(this); mk.ctxs.push(this.__fake); }
    return this.__fake;
  };
})();
