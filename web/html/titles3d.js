// Experiment: panel titles as rotating 3D text models (three.js r128 TextGeometry, Archivo ExtraBold).
// One WebGL renderer draws every title in turn and copies it into that title's own 2D canvas, so the page
// holds a single GL context however many panels there are. The <h2> text stays in the page for screen
// readers. If three.js, WebGL or the font is missing, the titles stay flat.
(function () {
  'use strict';
  const THREE = window.THREE;
  if (!THREE || !THREE.TextGeometry) return;
  const H = 40, PAD = 8, TURN = 9;                 // canvas height (CSS px), side margin, seconds per turn
  // per-face gradient colours: the left channel red to the grid blue
  const FROM = new THREE.Color(0xff5252), TO = new THREE.Color(0x5b84ff);
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  let gl;
  try { gl = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (_) { return; }
  gl.setClearColor(0x000000, 0);

  // every face gets its own gradient, from one of its corners (FROM) to the opposite one (TO).
  // Side walls are quads split into two triangles (a,b,d)(b,c,d): a is FROM, c is TO, b and d sit halfway.
  // Cap triangles run FROM at their first corner, halfway at the second and TO at the third.
  function gradient(geo) {
    const n = geo.attributes.position.count, col = new Float32Array(n * 3), mid = FROM.clone().lerp(TO, .5);
    const put = (i, c) => { col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; };
    for (const g of geo.groups) {
      const end = g.start + g.count;
      if (g.materialIndex === 1) for (let i = g.start; i + 5 < end; i += 6) {
        put(i, FROM); put(i + 1, mid); put(i + 2, mid); put(i + 3, mid); put(i + 4, TO); put(i + 5, mid);
      } else for (let i = g.start; i + 2 < end; i += 3) { put(i, FROM); put(i + 1, mid); put(i + 2, TO); }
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
