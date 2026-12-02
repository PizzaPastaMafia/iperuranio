// Experiment: panel titles as rotating 3D text models (three.js r128 TextGeometry, Archivo ExtraBold).
// One WebGL renderer draws every title in turn and copies it into that title's own 2D canvas, so the page
// holds a single GL context however many panels there are. The <h2> text stays in the page for screen
// readers. If three.js, WebGL or the font is missing, the titles stay flat.
(function () {
  'use strict';
  const THREE = window.THREE;
  if (!THREE || !THREE.TextGeometry) return;
  const H = 40, PAD = 8, TURN = 9;                 // canvas height (CSS px), side margin, seconds per turn
  // vertex colour gradient, corner to opposite corner: bottom-left (left channel red) to top-right (grid blue)
  const FROM = new THREE.Color(0xff5252), TO = new THREE.Color(0x5b84ff);
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  let gl;
  try { gl = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (_) { return; }
  gl.setClearColor(0x000000, 0);

  // colour every vertex by how far along the bottom-left → top-right diagonal of the title's box it lies
  function gradient(geo) {
    const p = geo.attributes.position, b = geo.boundingBox, dx = b.max.x - b.min.x, dy = b.max.y - b.min.y, dd = dx * dx + dy * dy;
    const col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const t = Math.min(1, Math.max(0, ((p.getX(i) - b.min.x) * dx + (p.getY(i) - b.min.y) * dy) / dd));
      c.copy(FROM).lerp(TO, t); col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }

  fetch('archivo-800.typeface.json').then(r => r.json()).then(json => {
    const font = new THREE.FontLoader().parse(json);
    // roughness 0: a fully smooth, glossy surface; the colour comes from the vertices
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0, metalness: 0 });
    const titles = [...document.querySelectorAll('.panel h2')].map((h2, i) => {
      const text = h2.textContent.trim().toUpperCase();
      const geo = new THREE.TextGeometry(text, { font, size: 1, height: .38, curveSegments: 5,
        bevelEnabled: true, bevelThickness: .04, bevelSize: .03, bevelSegments: 2 });
      geo.computeBoundingBox(); geo.center();
      const b = geo.boundingBox, w = b.max.x - b.min.x;
      gradient(geo);
      const mesh = new THREE.Mesh(geo, mat);
      const scene = new THREE.Scene();
      scene.add(mesh, new THREE.AmbientLight(0xffffff, .5));
      const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(-2, 3, 4); scene.add(key);
      const rim = new THREE.DirectionalLight(0x9fd0ff, .5); rim.position.set(3, -1, -3); scene.add(rim);
      const cam = new THREE.PerspectiveCamera(20, 1, .1, 200);
      const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span'); label.className = 'vh'; label.textContent = h2.textContent;
      h2.textContent = ''; h2.append(label, cv); h2.classList.add('t3d');
      return { cv, ctx: cv.getContext('2d'), mesh, scene, cam, w, phase: i * .9, cssW: 0 };
    });

    let dpr = 1;
    function layout() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      let maxW = 1;
      for (const t of titles) {
        const cssW = Math.max(1, t.cv.clientWidth); t.cssW = cssW;
        t.cv.width = Math.round(cssW * dpr); t.cv.height = Math.round(H * dpr); maxW = Math.max(maxW, t.cv.width);
        // scale: about 22 px per font unit, smaller when the title would not fit the panel
        const ppu = Math.min(22, (cssW - 2 * PAD) / (t.w * 1.04));
        const visH = H / ppu, visW = cssW / ppu;
        // keep the camera far from long titles so the near end does not balloon while it turns
        const dist = Math.max(6, t.w * 2.2);
        t.cam.fov = 2 * Math.atan(visH / 2 / dist) * 180 / Math.PI;
        t.cam.aspect = cssW / H; t.cam.position.set(0, 0, dist); t.cam.updateProjectionMatrix();
        // the title's centre sits where a left-aligned heading would put it
        t.mesh.position.x = -visW / 2 + PAD / ppu + t.w * 1.02 / 2;
      }
      gl.setPixelRatio(1); gl.setSize(maxW, Math.round(H * dpr), false);
    }
    layout();
    new ResizeObserver(layout).observe(document.querySelector('.panels'));

    function frame(ms) {
      const s = ms / 1000, W0 = gl.domElement.width, H0 = gl.domElement.height;
      for (const t of titles) {
        if (!t.cssW) continue;
        t.mesh.rotation.y = still.matches ? -.35 : (s / TURN + t.phase / (2 * Math.PI)) * 2 * Math.PI;
        t.mesh.rotation.x = still.matches ? .12 : .12 * Math.sin(s * .8 + t.phase);
        gl.setViewport(0, 0, t.cv.width, t.cv.height); gl.setScissor(0, 0, t.cv.width, t.cv.height); gl.setScissorTest(true);
        gl.clear(); gl.render(t.scene, t.cam);
        t.ctx.clearRect(0, 0, t.cv.width, t.cv.height);
        t.ctx.drawImage(gl.domElement, 0, H0 - t.cv.height, t.cv.width, t.cv.height, 0, 0, t.cv.width, t.cv.height);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }).catch(() => {});
})();
