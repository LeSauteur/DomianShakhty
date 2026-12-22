const season = {
  enabled: true,
  id: "winter-2026"
};

const root = document.documentElement;
const header = document.querySelector(".site-header__top");
const print = matchMedia("print");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let preference, observer, dispose, style;
const buttons = [];
try { preference = localStorage.getItem(season.id); } catch { /* Session only */ }

function place() {
  const logo = header.querySelector(".brand").getBoundingClientRect();
  const nav = header.querySelector(".utility-nav").getBoundingClientRect();
  const right = nav.width ? nav.left : header.querySelector(".header-actions").getBoundingClientRect().left;
  const gap = right - logo.right;
  const button = buttons[0];
  if (!button) return;
  button.hidden = gap < 34;
  button.classList.toggle("winter-small", gap < 178 || innerWidth <= 600);
  button.style.left = (right + logo.right) / 2 - header.getBoundingClientRect().left + "px";
}

function setup() {
  style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = new URL("winter.css", import.meta.url);

  style.onload = event => {
    if (event.target !== style || buttons.length) return;
    mount();
    sync();
  };
  document.head.append(style);
}

function mount() {
  for (const host of [header, document.querySelector(".mobile-drawer__nav")]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "winter-switch";
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path id="winter-axis-' + buttons.length + '" d="M12 1v22M9 4l3 3 3-3M9 20l3-3 3 3"/>' +
      [60,120].map(a => '<use href="#winter-axis-' + buttons.length + '" transform="rotate(' + a + ' 12 12)"/>').join("") + '</svg><span></span>';
    button.onclick = () => {
      preference = root.hasAttribute("data-winter") ? "off" : "on";
      try { localStorage.setItem(season.id, preference); } catch { /* Keep in memory */ }
      sync();
    };
    buttons.push(button);
    host.append(button);
  }
  observer = new ResizeObserver(place);
  for (const el of [header, ...header.children]) if (!buttons.includes(el)) observer.observe(el);
  place();
}

function sync() {
  const on = preference !== "off" && !print.matches;
  root.toggleAttribute("data-winter", on);
  for (const button of buttons) {
    const label = on ? "Обычный режим" : "Новогодний режим";
    button.lastElementChild.textContent = button.title = label;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(on));
  }
  if (!on) {
    dispose?.();
    dispose = null;
  } else if (buttons.length && !dispose) {
    import("./decor.js").then(({ decorate }) => {
      if (root.hasAttribute("data-winter") && !dispose) dispose = decorate(motion);
    });
  }
}

if (header && season.enabled) {
  setup();
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pageshow", sync);
  print.addEventListener("change", sync);
  sync();
}
