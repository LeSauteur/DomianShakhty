// Cache soft particles at three depths. Keep the animation loop free of layout reads.
function sprite(size, crystal) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 64;
  const c = tile.getContext("2d");
  c.translate(32, 32);
  const halo = c.createRadialGradient(0, 0, 0, 0, 0, 32);
  halo.addColorStop(0, "#fff");
  halo.addColorStop(size === 2 ? .18 : .35, "#f9ffffee");
  halo.addColorStop(.52, "#90bad15e");
  halo.addColorStop(1, "#86aac500");
  c.fillStyle = halo;
  c.fillRect(-32, -32, 64, 64);
  if (crystal) {
    c.lineWidth = 3;
    c.strokeStyle = "#f3fcff";
    for (let i = 0; i < 6; i++) {
      c.stroke(new Path2D("M0 0V-26M-7 -20L0 -14L7 -20"));
      c.rotate(Math.PI / 3);
    }
  }
  return tile;
}

export function snowfall(motion) {
  const canvas = document.createElement("canvas");
  canvas.className = "winter-snow";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const tiles = [0,1,2,3].map(i => sprite(i, i === 3));
  const random = Math.random;
  let width, height, flakes, frame, last, slow, offset, boxes = [];
  const home = document.body.dataset.pageType === "home";
  const detail = document.body.hasAttribute("data-listing-object-id");
  const protectedAreas = document.querySelectorAll(".district-map, form, main img, .catalog-gallery, .listing-card, .hero-actions, .footer-grid a, .mobile-contacts");
  const visible = new Set();
  function measure() {
    offset = window.scrollY;
    boxes = [...visible].map(el => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y + offset, right: r.right, bottom: r.bottom + offset };
    });
  }
  const intersection = new IntersectionObserver(entries => {
    for (const e of entries) e.isIntersecting ? visible.add(e.target) : visible.delete(e.target);
    measure();
  }, { rootMargin: "150px" });
  function scroll() { offset = window.scrollY; }
  function resize() {
    width = innerWidth;
    height = innerHeight;
    const ratio = Math.min(1.5, devicePixelRatio);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.min(140, width / 12 + 10) * (home ? 1 : detail ? .42 : .72);
    flakes = Array.from({length: count}, (_, i) => {
      const depth = i % 11 === 0 ? 2 : i % 3 ? 1 : 0;
      return {
        x: random() * width, y: (i + random()) / count * height,
        phase: random() * 6.28, speed: 14 + depth * 14 + 14 * random(),
        opacity: .44 + depth * .14 + random() * .22,
        size: [5, 9, 19][depth] * (.7 + random() * .6),
        tile: i % 17 === 0 ? 3 : depth
      };
    });
    measure();
    slow = 0;
  }
  function draw(now) {
    const elapsed = now - last;
    if (elapsed < 1000 / 42) {
      frame = requestAnimationFrame(draw);
      return;
    }
    last = now;
    if (elapsed > 55 && ++slow > 15 && flakes.length > 24) {
      flakes = flakes.filter((_, i) => i % 4);
      slow = 0;
    } else if (elapsed <= 55) slow = Math.max(0, slow - 1);
    const dt = Math.min(elapsed / 1000, .08);
    const time = now / 1000;
    ctx.clearRect(0, 0, width, height);
    for (const f of flakes) {
      f.y += dt * f.speed;
      f.x += dt * (10 * Math.sin(time * .41) + 10 * Math.sin(time * f.speed / 43 + f.phase));
      if (f.y > height + 12) { f.y = -12; f.x = random() * width; }
      if (f.x < -12) f.x += width + 24;
      if (f.x > width + 12) f.x -= width + 24;
      const y = f.y + offset;
      if (boxes.some(b => f.x > b.x - 4 && f.x < b.right + 4 && y > b.y - 4 && y < b.bottom + 4)) continue;
      ctx.globalAlpha = f.opacity;
      if (f.tile === 3) {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.phase + time * .4);
        ctx.drawImage(tiles[3], -8, -8, 16, 16);
        ctx.restore();
      } else ctx.drawImage(tiles[f.tile], f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
    }
    frame = requestAnimationFrame(draw);
  }
  function pause() {
    cancelAnimationFrame(frame);
    intersection.disconnect();
    visible.clear();
    window.removeEventListener("resize", resize);
    window.removeEventListener("scroll", scroll);
    canvas.remove();
    canvas.width = canvas.height = 0;
  }
  function refresh() {
    pause();
    if (motion.matches || document.hidden) return;
    document.body.append(canvas);
    protectedAreas.forEach(el => intersection.observe(el));
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", scroll, {passive:true});
    resize();
    last = performance.now() - 30;
    draw(performance.now());
  }
  motion.addEventListener("change", refresh);
  document.addEventListener("visibilitychange", refresh);
  refresh();
  return () => {
    motion.removeEventListener("change", refresh);
    document.removeEventListener("visibilitychange", refresh);
    pause();
  };
}
