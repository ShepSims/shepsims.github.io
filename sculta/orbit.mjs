export function viewport(canvas) {
  const ctx = canvas.getContext("2d");
  let faces = [],
    yaw = -0.68,
    pitch = 0.66;
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      d = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    if (!faces.length || !w || !h) return;
    const width = canvas.width,
      height = canvas.height;
    const pixels = ctx.createImageData(width, height),
      depth = new Float32Array(width * height).fill(Infinity);
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const scale = Math.min(width * 0.79, height * 0.72);
    const project = ([x, y, z]) => [
      width / 2 + (cy * x - sy * y) * scale,
      height * 0.46 - (sp * (sy * x + cy * y) + cp * z) * scale,
      cp * (sy * x + cy * y) - sp * z,
    ];
    for (const face of faces) {
      const [a, b, c] = face.map(project);
      const bx = b[0] - a[0],
        by = b[1] - a[1],
        cx = c[0] - a[0],
        cy2 = c[1] - a[1];
      const area = bx * cy2 - cx * by;
      if (Math.abs(area) < 0.0001) continue;
      const dz1 = (b[2] - a[2]) * scale,
        dz2 = (c[2] - a[2]) * scale;
      const nx = by * dz2 - dz1 * cy2,
        ny = dz1 * cx - bx * dz2;
      const light =
        0.73 +
        0.25 *
          Math.abs(
            (-0.32 * nx - 0.52 * ny - 0.79 * area) / Math.hypot(nx, ny, area),
          );
      const rgb = [198, 222, 174].map((n) => Math.round(n * light));
      const left = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))),
        right = Math.min(width - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const top = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))),
        bottom = Math.min(height - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = top; y <= bottom; y++)
        for (let x = left; x <= right; x++) {
          const dx = x + 0.5 - a[0],
            dy = y + 0.5 - a[1];
          const u = (dx * cy2 - dy * cx) / area,
            v = (bx * dy - by * dx) / area;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]),
            i = y * width + x;
          if (z >= depth[i]) continue;
          depth[i] = z;
          const j = 4 * i;
          pixels.data[j] = rgb[0];
          pixels.data[j + 1] = rgb[1];
          pixels.data[j + 2] = rgb[2];
          pixels.data[j + 3] = 255;
        }
    }
    ctx.putImageData(pixels, 0, 0);
  }
  new ResizeObserver(draw).observe(canvas);
  let pointer;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointer = [e.clientX, e.clientY];
  };
  canvas.onpointermove = (e) => {
    if (!pointer) return;
    yaw += (e.clientX - pointer[0]) * 0.012;
    pitch = Math.max(
      -Math.PI / 2,
      Math.min(Math.PI / 2, pitch + (e.clientY - pointer[1]) * 0.012),
    );
    pointer = [e.clientX, e.clientY];
    document
      .querySelectorAll("[data-view]")
      .forEach((b) => b.setAttribute("aria-pressed", "false"));
    draw();
  };
  canvas.onpointerup = canvas.onpointercancel = () => (pointer = null);
  document.querySelectorAll("[data-view]").forEach(
    (btn) =>
      (btn.onclick = () => {
        [yaw, pitch] = {
          iso: [-0.68, 0.66],
          top: [0, Math.PI / 2],
          front: [0, 0],
        }[btn.dataset.view];
        document
          .querySelectorAll("[data-view]")
          .forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        draw();
      }),
  );
  return (bytes) => {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      n = dv.getUint32(80, true);
    if (!n || n > 50000 || bytes.length !== 84 + 50 * n)
      throw Error("Preview supports up to 50,000 binary STL triangles.");
    const lo = [Infinity, Infinity, Infinity],
      hi = lo.map((v) => -v),
      next = [];
    for (let t = 0; t < n; t++) {
      const tri = [];
      for (let p = 0; p < 3; p++) {
        const pt = lo.map((_, k) =>
          dv.getFloat32(96 + t * 50 + p * 12 + k * 4, true),
        );
        pt.forEach((v, i) => {
          lo[i] = Math.min(lo[i], v);
          hi[i] = Math.max(hi[i], v);
        });
        tri.push(pt);
      }
      next.push(tri);
    }
    const size = hi.map((v, i) => v - lo[i]),
      span = Math.max(...size) || 1;
    faces = next.map((f) =>
      f.map((p) => p.map((v, i) => (v - lo[i] - size[i] / 2) / span)),
    );
    draw();
    return size;
  };
}
