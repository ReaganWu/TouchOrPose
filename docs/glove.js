// The 217 glove cells as a landscape of bars. One canvas shows one or several gloves; a horizontal drag turns them together.
import * as T from "three";

export const VMAX = 0.5;
const RAMP = [[0, 0x2b323d], [0.06, 0x43395f], [0.25, 0x8a2f78], [0.5, 0xdd4452], [0.75, 0xf98e3c], [1, 0xffe3a1]].map(([t, c]) => [t, new T.Color(c)]);
export function heat(v, out = new T.Color()) {
  const t = Math.min(Math.max(v / VMAX, 0), 1); let i = 1; while (i < RAMP.length - 1 && t > RAMP[i][0]) i++;
  const [a, ca] = RAMP[i - 1], [b, cb] = RAMP[i]; return out.copy(ca).lerp(cb, (t - a) / (b - a));
}
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

// grid column u (thumb to little finger) and row v (finger tips to wrist) to the drawing plane; palm cells are longer than wide, the thumb is turned
function place(u, v, thumb) {
  v = 12.5 + (v - 12.5) * (v > 12.5 ? 1.95 : 1.3);
  if (thumb) { const a = -24 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), x = u - 3.5, y = v - 13.5; u = 3.1 + c * x - s * y; v = 15 + s * x + c * y; }
  return [u - 10, v - 12];
}
function slab(u0, u1, v0, v1, r, thumb) {
  const p = [], N = 8;
  for (const [cu, cv, a0] of [[u1 - r, v1 - r, 0], [u0 + r, v1 - r, 90], [u0 + r, v0 + r, 180], [u1 - r, v0 + r, 270]])
    for (let k = 0; k <= N; k++) { const a = (a0 + 90 * k / N) * Math.PI / 180, [x, z] = place(cu + r * Math.cos(a), cv + r * Math.sin(a), thumb); p.push(new T.Vector2(x, -z)); }
  const g = new T.ExtrudeGeometry(new T.Shape(p), { depth: 0.8, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 }); g.rotateX(-Math.PI / 2); g.translate(0, -0.95, 0); return g;
}
class Hand {
  constructor(cells, height) {
    this.height = height; this.group = new T.Group(); this.n = cells.length;
    const skin = new T.MeshStandardMaterial({ color: 0x1b212a, roughness: 0.75, metalness: 0.1 });
    for (const q of [[0.3, 3.7, 5.2, 13.2, 1.5, true], ...[0, 1, 2, 3].map(f => [4.3 + 4 * f, 7.7 + 4 * f, 1.2, 13.4, 1.6, false]), [0.2, 19.8, 12.3, 17.9, 1.2, false]]) this.group.add(new T.Mesh(slab(...q), skin));
    const box = new T.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    this.bars = new T.InstancedMesh(box, new T.MeshStandardMaterial({ roughness: 0.42, metalness: 0.05 }), this.n); this.bars.frustumCulled = false; this.group.add(this.bars);
    this.pos = cells.map(([v, u]) => { const th = u <= 3 && v < 12.5, [x, z] = place(u, v, th); return { x, z, th, len: v > 12.5 ? 1.6 : 1.07, order: (18 - v) / 18 }; });
    this.from = new Float32Array(this.n); this.now = new Float32Array(this.n); this.to = new Float32Array(this.n); this.t = 1; this.obj = new T.Object3D(); this.col = new T.Color(); this.write();
  }
  set(values, right) { this.from.set(this.now); this.to.set(values); this.t = calm ? 1 : 0; this.bars.parent.scale.x = right ? -1 : 1; if (calm) { this.now.set(this.to); this.write(); } }
  snap(values, right) { this.now.set(values); this.to.set(values); this.t = 1; this.bars.parent.scale.x = right ? -1 : 1; this.write(); }      // no easing: one call per video frame
  step(dt) {
    if (this.t >= 1) return false; this.t = Math.min(1, this.t + dt / 0.95);
    for (let k = 0; k < this.n; k++) { const s = Math.min(Math.max(this.t * 1.5 - this.pos[k].order * 0.5, 0), 1), e = 1 - (1 - s) ** 4; this.now[k] = this.from[k] + (this.to[k] - this.from[k]) * e; }
    this.write(); return true;
  }
  write() {
    this.pos.forEach((p, k) => {
      this.obj.position.set(p.x, 0, p.z); this.obj.rotation.y = p.th ? 24 * Math.PI / 180 : 0; this.obj.scale.set(0.8, 0.1 + this.now[k] / VMAX * this.height, p.len); this.obj.updateMatrix();
      this.bars.setMatrixAt(k, this.obj.matrix); this.bars.setColorAt(k, heat(this.now[k], this.col));
    });
    this.bars.instanceMatrix.needsUpdate = true; this.bars.instanceColor.needsUpdate = true;
  }
}
export class GloveView {
  constructor(canvas, cells, { count = 1, tilt = 0.86, yaw = -0.42, sway = 0, gap = 25, fit = 27, height = 8, aim = 1.2 } = {}) {
    Object.assign(this, { canvas, tilt, yaw, sway, fit, count, gap, aim, dirty: true, visible: false, last: 0, grab: null });
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(26, 1, 1, 400);
    this.scene.add(new T.HemisphereLight(0xdfe8ff, 0x20242c, 1.5)); const key = new T.DirectionalLight(0xffffff, 2.6); key.position.set(-14, 30, 16); const rim = new T.DirectionalLight(0x7fb0ff, 1.1); rim.position.set(20, 12, -22); this.scene.add(key, rim);
    this.hands = Array.from({ length: count }, (_, i) => { const h = new Hand(cells, height), g = new T.Group(); g.add(h.group); g.position.x = (i - (count - 1) / 2) * gap; this.scene.add(g); h.pivot = g; return h; });
    canvas.addEventListener("pointerdown", e => { this.grab = { x: e.clientX, y: e.clientY, yaw: this.yaw, tilt: this.tilt }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", e => { if (!this.grab) return; this.yaw = this.grab.yaw + (e.clientX - this.grab.x) * 0.009; if (e.pointerType === "mouse") this.tilt = Math.min(1.45, Math.max(0.25, this.grab.tilt + (e.clientY - this.grab.y) * 0.006)); this.sway = 0; this.dirty = true; });
    for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, () => { this.grab = null; });
    canvas.addEventListener("keydown", e => { const d = { ArrowLeft: -0.15, ArrowRight: 0.15 }[e.key]; if (d) { this.yaw += d; this.sway = 0; this.dirty = true; e.preventDefault(); } });
    new ResizeObserver(() => { this.dirty = true; }).observe(canvas); new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.dirty = true; }).observe(canvas);
    requestAnimationFrame(t => this.loop(t));
  }
  set(i, values, right = false) { this.hands[i].set(values, right); this.dirty = true; }
  snap(i, values, right = false) { this.hands[i].snap(values, right); this.dirty = true; }
  loop(t) {
    requestAnimationFrame(q => this.loop(q)); const dt = Math.min((t - this.last) / 1000, 0.05); this.last = t; if (!this.visible) return;
    let move = this.dirty; for (const h of this.hands) move = h.step(dt) || move; if (this.sway && !calm) move = true; if (move) this.draw(t);
  }
  draw(t = 0) {
    this.dirty = false; const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    if (this.w !== w || this.h !== h) { this.renderer.setSize(w, h, false); this.w = w; this.h = h; this.cam.aspect = w / h; }
    const f = Math.tan(this.cam.fov * Math.PI / 360), need = Math.max(this.fit / 2 / f, (this.fit + (this.count - 1) * this.gap) / 2 / f / this.cam.aspect);
    this.cam.position.set(0, Math.sin(this.tilt) * need, Math.cos(this.tilt) * need); this.cam.lookAt(0, this.aim, 0.5); this.cam.updateProjectionMatrix();
    const y = this.yaw + (this.sway && !calm ? Math.sin(t / 2600) * this.sway : 0); for (const q of this.hands) q.pivot.rotation.y = y;
    this.renderer.render(this.scene, this.cam);
  }
}
// without WebGL: the same cells as a flat map
export class FlatView {
  constructor(canvas, cells, { count = 1 } = {}) { this.c = canvas; this.cells = cells; this.v = Array(count).fill(null); new ResizeObserver(() => this.draw()).observe(canvas); }
  set(i, values, right = false) { this.v[i] = [values, right]; this.draw(); }
  snap(i, values, right) { this.set(i, values, right); }
  draw() {
    const w = this.c.width = this.c.clientWidth * 2, h = this.c.height = this.c.clientHeight * 2, g = this.c.getContext("2d"), n = this.v.length, s = Math.min(w / n, h) / 27; g.clearRect(0, 0, w, h);
    this.v.forEach((q, i) => q && this.cells.forEach(([v, u], k) => { const [x, y] = place(u, v, u <= 3 && v < 12.5); g.fillStyle = "#" + heat(q[0][k]).getHexString(); g.fillRect((i + 0.5) * w / n + ((q[1] ? -x : x) - 0.4) * s, h / 2 + (y - 0.5) * s, s * 0.8, s); }));
  }
}
export function makeView(canvas, cells, opt) {
  try { return new GloveView(canvas, cells, opt); } catch (e) { console.warn("WebGL is not available, using the flat map", e); const c = canvas.cloneNode(); canvas.replaceWith(c); return new FlatView(c, cells, opt); }
}
