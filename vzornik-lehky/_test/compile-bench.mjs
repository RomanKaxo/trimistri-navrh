// Laboratoř pro dobu překladu shaderů na studené mezipaměti ovladače (bez disku): jak dlouho trvá první kreslení programu.
// Použití: node compile-bench.mjs <URL> [varianty čárkou]; zapisuje do vysledky/compile-<štítek>.json
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { sh, launchZ, openZ, startMon, sleep } from './zatez-lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const [base, label = 'bench', only = ''] = process.argv.slice(2);
const b = await launchZ(['--disable-gpu-shader-disk-cache'], { __GL_SHADER_DISK_CACHE: '0', __GL_SHADER_DISK_CACHE_SKIP_CLEANUP: '1' });
const mon = startMon({ satMs: 30000 });
const o = await openZ(b, base, { timers: false });
const p = o.page;
await p.waitForFunction(() => window.TM_TRAVERTIN && window.TM_VZ_MAT, null, { timeout: 30000 });
const VARS = JSON.parse(fs.readFileSync(path.join(HERE, 'compile-variants.json'), 'utf8'));
const res = {};
for (const [name, v] of Object.entries(VARS)) {
  if (only && !only.split(',').includes(name)) continue;
  const t0 = Date.now(); const c0 = mon.cpuSum(t0 - 1, t0);
  const r = await p.evaluate(async ([v, name]) => {
    const MAT = window.TM_VZ_MAT;
    const src = v.src === 'trav' ? window.TM_TRAVERTIN : v.src === 'light' ? null : (v.mrt ? MAT.HEAD_MRT : MAT.HEAD) + MAT.T[v.src];
    let s = src;
    for (const [from, to] of v.repl || []) { if (!s.includes(from)) throw new Error('chybí ' + from.slice(0, 40)); s = s.split(from).join(to); }
    s = '// ' + name + Math.random() + '\n' + s;
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const gl = cv.getContext('webgl', { preserveDrawingBuffer: true }); gl.getExtension('OES_standard_derivatives');
    const db = v.mrt ? gl.getExtension('WEBGL_draw_buffers') : null;
    const VERT = 'attribute vec2 a;varying vec2 vUv;void main(){vUv=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
    const mk = (t, x) => { const o = gl.createShader(t); gl.shaderSource(o, x); gl.compileShader(o); return o; };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const t0 = performance.now();
    const vs = mk(gl.VERTEX_SHADER, VERT), fs = mk(gl.FRAGMENT_SHADER, s); const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr);
    const ok = gl.getProgramParameter(pr, gl.LINK_STATUS); const t1 = performance.now();
    if (!ok) return { err: (gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(pr)).slice(0, 300) };
    gl.useProgram(pr); gl.viewport(0, 0, 256, 256);
    if (v.mrt) { const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); const ts = [0, 1, 2].map(i => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, db.COLOR_ATTACHMENT0_WEBGL + i, gl.TEXTURE_2D, t, 0); return t; }); db.drawBuffersWEBGL([db.COLOR_ATTACHMENT0_WEBGL, db.COLOR_ATTACHMENT1_WEBGL, db.COLOR_ATTACHMENT2_WEBGL]); }
    const U = n => gl.getUniformLocation(pr, n); if (U('uFp')) gl.uniform1f(U('uFp'), .002); if (U('uSpan')) gl.uniform2f(U('uSpan'), 2, 1); if (U('uRes')) gl.uniform2f(U('uRes'), 256, 256);
    if (U('uMode') && v.mode !== undefined) gl.uniform1f(U('uMode'), v.mode);
    gl.drawArrays(gl.TRIANGLES, 0, 3); const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t2 = performance.now();
    return { link: Math.round(t1 - t0), firstDraw: Math.round(t2 - t1), total: Math.round(t2 - t0), len: s.length, err: gl.getError() };
  }, [v, name]).catch(e => ({ exc: String(e.message).slice(0, 200) }));
  const t1 = Date.now(); r.cpu = mon.cpuSum(t0, t1); res[name] = r; console.log(name.padEnd(28), JSON.stringify(r)); await sleep(1200);
}
fs.writeFileSync(path.join(HERE, 'vysledky', 'zatez', `compile-${label}.json`), JSON.stringify(res, null, 1));
mon.stop(); await b.close(); process.exit(0);
