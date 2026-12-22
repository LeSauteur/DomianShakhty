import { snowfall } from "./snow.js";

function lights() {
  const lamps = [];
  for (let i = 0; i < 32; i++) {
    const t = (i + .5) / 32;
    const u = (t * 3) % 1;
    const x = t * 960;
    const y = 4 + 108 * u * (1 - u);
    lamps.push(`<g transform="translate(${x} ${y}) rotate(${12 * Math.sin(i * 5)})">
      <path d="M0 0v5" stroke="#95805a" stroke-width="2.5"/>
      <g class="winter-light" style="animation-duration:${3 + (i % 5) * .8}s;animation-delay:-${i * 1.7}s">
        <circle cy="8" r="22" fill="url(#winter-glow)"/>
        <ellipse cy="8" rx="2.6" ry="4" fill="#fffada" stroke="#ffc34c"/>
      </g></g>`);
  }
  return `<svg class="winter-wire" viewBox="0 0 960 60" preserveAspectRatio="none">
    <defs><radialGradient id="winter-glow"><stop stop-color="#fff5a8"/>
    <stop offset=".26" stop-color="#ffb02c" stop-opacity=".65"/>
    <stop offset="1" stop-color="#ff8e14" stop-opacity="0"/></radialGradient></defs>
    <path d="M0 4q160 54 320 0q160 54 320 0q160 54 320 0" fill="none" stroke="#96804e" stroke-width="1.6"/>
    ${lamps.join("")}</svg>`;
}

export function decorate(motion) {
  const layers = [];
  const hero = document.querySelector(".page-hero--home");
  const add = host => {
    const layer = document.createElement("div");
    layer.className = "winter-trim";
    layer.setAttribute("aria-hidden", "true");
    layer.innerHTML = lights();
    host.append(layer);
    layers.push(layer);
  };
  if (hero) add(hero);
  const lazy = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      lazy.unobserve(entry.target);
      add(entry.target);
    }
  }, { rootMargin: "400px" });
  document.querySelectorAll(".home-office,.home-locations,.site-footer").forEach(el => lazy.observe(el));
  const stop = snowfall(motion);
  return () => {
    stop();
    lazy.disconnect();
    layers.forEach(el => el.remove());
  };
}
