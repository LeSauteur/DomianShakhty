(function () {
  "use strict";

  var config = window.DOMIAN_SITE_CONFIG || {};
  var allowedAnalyticsKeys = ["page_type", "object_type", "object_id", "location", "source_section", "interaction", "filter_name", "office_id", "placement", "event_type", "format", "contact_role", "form_type", "contact_method", "lead_goal", "source_cta"];
  var attribution = window.domianAttribution;
  // Only known public values are safe to expose to third-party scripts.
  var safeUrlValues = {
    owner: ["apartment", "house"],
    rooms: ["0", "1", "2", "3plus"],
    quick: ["budget", "renovated", "gas", "individual", "developer", "brick", "izhs", "center"],
    scenario: ["first", "ready", "family", "own-land"],
    type: ["all", "apartments", "houses", "lands", "commercial", "parking"],
    district: ["center", "sotsgorod", "hbk", "olymp", "mash", "artem", "frunze", "gb", "yuzh", "danil", "kireev", "kamen", "ayuta", "mayskiy", "krasina", "sport", "bus", "atyukhta", "dolina", "mashzavod", "other-shakhty", "other-territories", "unknown-geography"],
    city: ["shakhty","ayutinskiy","kamenolomni","razdorskaya","internatsionalny","novoshakhtinsk","melikhovskaya","unspecified","atyukhta"]
  };
  var safeHashes = ["", "#move", "#request", "#lead-form-section", "#hot-offers", "#offers", "#catalog-results", "#contacts", "#team", "#local-newbuilds", "#catalog-alert", "#built-examples", "#center-apartments", "#mortgage-calculator", "#service-prices", "#construction-projects", "#guide-list", "#location-search", "#locations", "#main-content", "#newbuild-catalog", "#offer", "#team-life", "#team-members"];
  var allowedEvents = [
    "move_open", "move_result", "move_request",
    "catalog_filter_use", "property_card_open", "construction_interest", "project_open",
    "guide_to_catalog", "guide_to_lead", "location_to_construction", "map_click",
    "phone_click", "phone_reveal", "promo_open", "promo_download", "promo_copy_text", "promo_copy_link", "promo_qr_download", "email_click", "telegram_click", "max_click",
    "lead_form_view", "lead_form_open", "lead_form_start", "messenger_click",
    "lead_form_submit_attempt", "lead_form_success", "lead_form_error", "mortgage_interaction"
  ];

  function queryAll(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function analyticsEnvironmentBlocked() {
    var host = (window.location.hostname || "").toLowerCase();
    var qa = new URLSearchParams(window.location.search || "").get("qa") === "1";
    return !!document.querySelector("[data-thanks-title]") || !attribution || (!config.ga4Id && !config.metrikaId) || (!config.analyticsTestMode && (host === "localhost" || host === "::1" || /^127(?:\.\d+){3}$/u.test(host))) || qa;
  }

  function analyticsDisabled() {
    var consent = "";
    try { consent = window.localStorage.getItem("domian_analytics_consent") || ""; } catch (_error) { /* optional */ }
    return analyticsEnvironmentBlocked() || consent !== "accepted" || !analyticsUrlSafe();
  }

  // The Metrika library can read raw URL and referrer independently of hit options.
  function safeAnalyticsUrl(url) {
    if (url.username || url.password) return false;
    var safe = true;
    url.searchParams.forEach(function (value, key) {
      if (!safeUrlValue(key, value)) safe = false;
    });
    return safe && (safeHashes.indexOf(url.hash) !== -1 || (url.hash.startsWith("#district=") && safeUrlValues.district.includes(url.hash.slice(10))));
  }

  function safeUrlValue(key, value) {
    if (key === "priceMax" || key === "priceMin") return /^[1-9]\d{0,7}$/.test(value);
    return attribution.allows(key, value) ||
      (Object.prototype.hasOwnProperty.call(safeUrlValues, key) && safeUrlValues[key].indexOf(value) !== -1);
  }

  function analyticsUrlSafe() {
    if (!safeAnalyticsUrl(new URL(window.location.href))) return false;
    var canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) return false;
    try {
      var path = new URL(canonical.href).pathname.replace(/\/index\.html$/u, "/");
      if (path !== window.location.pathname.replace(/\/index\.html$/u, "/")) return false;
    } catch (_error) { return false; }
    if (!document.referrer) return true;
    try {
      var referrer = new URL(document.referrer);
      if (!safeAnalyticsUrl(referrer)) return false;
      if (referrer.origin === window.location.origin) return (config.analyticsPaths || []).indexOf(referrer.pathname) !== -1;
      if (referrer.protocol !== "https:" || referrer.port) return false;
      var host = referrer.hostname;
      // Only public organisation pages. Never allow arbitrary chat or search paths.
      if (!referrer.search && !referrer.hash) {
        if (["yandex.ru", "www.yandex.ru", "yandex.com"].includes(host) &&
            /^\/maps\/org\/(?:[a-z][a-z0-9_-]{0,99}\/)?[0-9]{1,20}\/?$/.test(referrer.pathname)) return true;
        if (["2gis.ru", "www.2gis.ru"].includes(host) &&
            /^\/shakhty\/firm\/[0-9]{1,20}\/?$/.test(referrer.pathname)) return true;
      }
      if (["ya.ru", "www.ya.ru"].includes(host)) return ["/", "/search", "/yandsearch"].includes(referrer.pathname);
      if (["yandex.ru", "www.yandex.ru", "yandex.com"].includes(host) && ["/maps", "/maps/"].includes(referrer.pathname)) return true;
      if (["2gis.ru", "www.2gis.ru", "chatgpt.com", "chat.openai.com", "perplexity.ai", "www.perplexity.ai"].includes(host)) return referrer.pathname === "/";
      var hosts = ["google.com", "www.google.com", "google.ru", "www.google.ru", "yandex.ru", "www.yandex.ru", "yandex.com", "www.yandex.com", "t.me", "max.ru"];
      return hosts.indexOf(referrer.hostname) !== -1 && ["/", "/search", "/yandsearch", "/url", "/results"].indexOf(referrer.pathname) !== -1;
    }
    catch (_error) { return false; }
  }

  window.DOMIAN_ANALYTICS_DISABLED = analyticsDisabled();

  function analyticsPageUrl() {
    var query = attribution.fromQuery(new URLSearchParams(window.location.search)).toString();
    return window.location.origin + window.location.pathname + (query ? "?" + query : "");
  }

  function cleanParams(params) {
    var safe = {};
    allowedAnalyticsKeys.forEach(function (key) {
      if (!params || params[key] == null || params[key] === "") return;
      var value = String(params[key]).trim();
      if (key === "lead_goal" && !["buy", "sell", "valuation", "consultation"].includes(value)) return;
      if (key === "source_cta" && !["map", "viewing", "similar", "selection", "catalog", "seller", "estimate", "move", "form"].includes(value)) return;
      if (/@|\+?\d[\d\s().-]{8,}/u.test(value)) return;
      safe[key] = value.replace(/[^a-zа-яё0-9_-]+/giu, "_").slice(0, 64);
    });
    return safe;
  }

  function analyticsReferrerUrl() {
    if (!document.referrer) return "";
    try {
      var referrer = new URL(document.referrer);
      if (referrer.pathname.startsWith("/maps/org/") || referrer.pathname.startsWith("/shakhty/firm/")) return referrer.origin + "/";
      return referrer.origin + referrer.pathname;
    } catch (_error) { return ""; }
  }

  function track(name, params) {
    if (allowedEvents.indexOf(name) === -1) return;
    if (window.DOMIAN_ANALYTICS_DISABLED || !analyticsUrlSafe()) return;
    var safe = cleanParams(params || {});
    try {
      if (typeof window.DOMIAN_ANALYTICS_TEST_HOOK === "function") {
        window.DOMIAN_ANALYTICS_TEST_HOOK(name, safe);
      }
      if (config.ga4Id && typeof window.gtag === "function") { try { window.gtag("event", name, safe); } catch (_error) { /* independent transports */ } }
      if (config.metrikaId && initMetrika.started && typeof window.ym === "function") {
        var goal = name;
        if (name === "messenger_click") goal = safe.contact_method === "max" ? "max_click" : safe.contact_method === "telegram" ? "telegram_click" : "";
        if (goal) { try { window.ym(config.metrikaId, "reachGoal", goal, safe); } catch (_error) { /* independent transports */ } }
      }
    } catch (_error) {
      // Analytics never interrupts the site.
    }
  }

  window.domianTrack = track;

  function initMetrika() {
    if (window.DOMIAN_ANALYTICS_DISABLED || !config.metrikaId || initMetrika.started || !analyticsUrlSafe()) return;
    initMetrika.started = true;
    if (typeof window.ym !== "function") {
      window.ym = function () { (window.ym.a = window.ym.a || []).push(arguments); };
      window.ym.l = Date.now();
      var script = document.createElement("script");
      script.async = true;
      script.src = "https://mc.yandex.ru/metrika/tag.js";
      document.head.appendChild(script);
    }
    window.ym(config.metrikaId, "init", { defer: true, clickmap: false, trackLinks: false, webvisor: false, trackHash: false });
    window.ym(config.metrikaId, "hit", analyticsPageUrl(), { referer: analyticsReferrerUrl(), title: document.title });
  }

  function initGa4() {
    if (window.DOMIAN_ANALYTICS_DISABLED || !config.ga4Id || typeof window.gtag === "function") return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", config.ga4Id, { send_page_view: false, page_location: analyticsPageUrl(), page_referrer: analyticsReferrerUrl() });
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(config.ga4Id);
    document.head.appendChild(script);
    window.gtag("event", "page_view", { page_location: analyticsPageUrl(), page_title: document.title });
  }

  function initAnalyticsConsent() {
    var choice = "";
    if (analyticsEnvironmentBlocked()) return;
    try { choice = window.localStorage.getItem("domian_analytics_consent") || ""; } catch (_error) { /* optional */ }
    if (choice) return;
    var notice = document.createElement("aside");
    notice.className = "analytics-consent";
    notice.setAttribute("aria-label", "Аналитика сайта");
    notice.innerHTML = '<p>Разрешить аналитические cookies для улучшения сайта? Подробности — в <a href="' + config.basePath + '/cookies.html">политике cookie</a> и <a href="' + config.basePath + '/privacy.html">политике обработки данных</a>.</p><div><button type="button" data-analytics-accept>Разрешить</button><button type="button" data-analytics-decline>Отказаться</button></div>';
    document.querySelector("body > .breadcrumbs, main")?.before(notice);
    notice.addEventListener("click", function (event) {
      var accepted = event.target.hasAttribute("data-analytics-accept");
      if (!accepted && !event.target.hasAttribute("data-analytics-decline")) return;
      try { window.localStorage.setItem("domian_analytics_consent", accepted ? "accepted" : "declined"); } catch (_error) { /* optional */ }
      notice.remove();
      if (accepted) {
        window.DOMIAN_ANALYTICS_DISABLED = analyticsDisabled();
        initGa4();
        initMetrika();
        window.dispatchEvent(new Event("domian:analytics-ready"));
      }
    });
  }

  function initThanks() {
    var title = document.querySelector("[data-thanks-title]");
    var message = document.querySelector("[data-thanks-message]");
    if (!title || !message) return;
    var sentAt = 0;
    var code = "";
    // The confirmation page must not load third-party tags with the reference visible.
    try {
      sentAt = Number(window.sessionStorage.getItem("domian_form_success") || 0);
      window.sessionStorage.removeItem("domian_form_success");
      code = window.sessionStorage.getItem("domian_request_code") || "";
      window.sessionStorage.removeItem("domian_request_code");
    } catch (_error) { /* optional */ }
    if (!sentAt || Date.now() - sentAt > 5 * 60 * 1000) return;
    if (/^SH-[A-F0-9]{12}$/.test(code)) {
      var receipt = document.createElement("p");
      receipt.textContent = "Код обращения " + code;
      message.after(receipt);
    }
    title.textContent = "Спасибо за обращение";
    message.textContent = "Сервис принял заявку. Если вопрос срочный, позвоните в офис";
    document.title = "Спасибо за обращение — Домиан Шахты";
  }

  function initHeader() {
    var header = document.querySelector("[data-site-header]");
    if (!header) return;
    var frame = false;
    function update() {
      header.classList.toggle("is-scrolled", window.scrollY > 24);
      frame = false;
    }
    function requestUpdate() {
      if (frame) return;
      frame = true;
      window.requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", requestUpdate, { passive: true });
  }

  function initDrawer() {
    var toggle = document.querySelector("[data-menu-toggle]");
    var drawer = document.getElementById("mobile-drawer");
    var panel = drawer ? drawer.querySelector(".mobile-drawer__panel") : null;
    var previouslyFocused = null;
    if (!toggle || !drawer || !panel) return;

    function focusable() {
      return queryAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', panel)
        .filter(function (element) { return !element.hidden && element.offsetParent !== null; });
    }

    function setOpen(open, returnFocus) {
      drawer.classList.toggle("is-open", open);
      drawer.setAttribute("aria-hidden", String(!open));
      drawer.inert = !open;
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
      document.body.classList.toggle("drawer-open", open);
      if (open) {
        previouslyFocused = document.activeElement;
        window.requestAnimationFrame(function () {
          var items = focusable();
          if (items.length) items[0].focus();
        });
      } else if (returnFocus && previouslyFocused) {
        previouslyFocused.focus();
      }
    }

    toggle.addEventListener("click", function () { setOpen(!drawer.classList.contains("is-open"), false); });
    queryAll("[data-drawer-close]", drawer).forEach(function (button) {
      button.addEventListener("click", function () { setOpen(false, true); });
    });
    queryAll("a", panel).forEach(function (link) {
      link.addEventListener("click", function () { setOpen(false, false); });
    });
    document.addEventListener("keydown", function (event) {
      if (!drawer.classList.contains("is-open")) return;
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false, true);
      } else if (event.key === "Tab") {
        var items = focusable();
        if (!items.length) return;
        var first = items[0];
        var last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
    var desktopQuery = window.matchMedia("(min-width: 1121px)");
    var closeAtDesktop = function (event) {
      if (event.matches) setOpen(false, false);
    };
    if (typeof desktopQuery.addEventListener === "function") desktopQuery.addEventListener("change", closeAtDesktop);
    else if (typeof desktopQuery.addListener === "function") desktopQuery.addListener(closeAtDesktop);
  }

  function initNavigationMenus() {
    var menus = queryAll("[data-nav-menu]");
    menus.forEach(function (details) {
      var summary = details.querySelector("summary");
      var profileTool = details.querySelector("[data-profile-tool-link]");
      if (profileTool) {
        profileTool.addEventListener("click", function () { details.open = false; });
        summary.addEventListener("keydown", function (event) {
          var activate = event.key === "Enter" || event.key === " ";
          if (event.key !== "ArrowDown" && (!activate || details.open)) return;
          event.preventDefault();
          details.open = true;
          profileTool.focus({ preventScroll: true });
        });
      }
      details.addEventListener("toggle", function () {
        if (summary) summary.setAttribute("aria-expanded", String(details.open));
        if (profileTool && details.open) {
          var panelHeight = profileTool.closest(".nav-menu__panel").offsetHeight + 4;
          var trigger = summary.getBoundingClientRect();
          details.classList.toggle("profile-tools--up", window.innerHeight - trigger.bottom < panelHeight && trigger.top >= panelHeight);
        }
        if (!details.open || details.classList.contains("nav-menu--mobile")) return;
        menus.forEach(function (other) {
          if (other !== details && !other.classList.contains("nav-menu--mobile")) other.open = false;
        });
      });
    });
    document.addEventListener("click", function (event) {
      menus.forEach(function (details) {
        if (details.open && !details.contains(event.target) && !details.classList.contains("nav-menu--mobile")) details.open = false;
      });
    });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      var openMenu = menus.find(function (details) { return details.open && details.hasAttribute("data-profile-tools"); })
        || menus.find(function (details) { return details.open; });
      if (!openMenu) return;
      event.preventDefault();
      openMenu.open = false;
      var summary = openMenu.querySelector("summary");
      if (summary) summary.focus();
    });
  }

  function initReveal() {
    var targets = queryAll("[data-reveal]");
    if (!targets.length) return;
    queryAll("[data-reveal-group]").forEach(function (group) {
      queryAll("[data-reveal]", group).forEach(function (item, index) {
        item.style.setProperty("--reveal-delay", Math.min(index * 65, 260) + "ms");
      });
    });
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      targets.forEach(function (target) { target.classList.add("is-visible"); });
      return;
    }
    document.body.classList.add("is-reveal-ready");
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -6%" });
    targets.forEach(function (target) { observer.observe(target); });

    var revealFrame = false;
    function revealPassedTargets() {
      if (revealFrame) return;
      revealFrame = true;
      window.requestAnimationFrame(function () {
        targets.forEach(function (target) {
          if (target.classList.contains("is-visible")) return;
          if (target.getBoundingClientRect().top > window.innerHeight * 0.96) return;
          target.classList.add("is-visible");
          observer.unobserve(target);
        });
        revealFrame = false;
      });
    }
    window.addEventListener("scroll", revealPassedTargets, { passive: true });
    revealPassedTargets();
  }

  // Only the regional catalog owns a live territory; other pages keep context restoration.
  var regionalLeadTerritory = null;

  // Context belongs to the current document. Never persist free text.
  var pageContext = {};
  try { window.sessionStorage.removeItem("domian_lead_context"); } catch (_error) { /* optional */ }
  function readLeadContext() { return pageContext; }
  function writeLeadContext(context) {
    if (regionalLeadTerritory) context.territory = regionalLeadTerritory.value;
    pageContext = context;
    var snapshot = { territory: context.territory, captured_at: context.captured_at };
    if (context.page_type === "location") snapshot.criteria = context.criteria;
    try { window.sessionStorage.setItem("domian_lead_context", JSON.stringify(snapshot)); } catch (_error) { /* optional */ }
  }

  function initLeadCommentOwnership() {
    queryAll("form[data-lead-form]").forEach(function (form) {
      form.addEventListener("input", function ({ target }) {
        target.dataset.manual = "true";
        if (target.name === "territory" && form.elements.catalog_filters) {
          const district = document.querySelector("[data-product-filters] [name=district]");
          if (district?.value) form.elements.catalog_filters.value = form.elements.catalog_filters.value.split(", ").filter(value => value !== district.selectedOptions[0].text).join(", ");
        }
        if (target.name === "message") target.dataset.criteriaPrefilled = "false";
        if (["territory", "property_type", "market"].includes(target.name) && form.elements.message?.dataset.criteriaPrefilled === "true") {
          form.elements.message.value = "";
        }
      });
      if (!document.querySelector(".seller-case")) return;
      function sellerAction(sell, label) {
        const goal = form.elements.goal;
        if (!goal.dataset.manual) goal.value = sell ? "sell" : "valuation";
        form.elements.service.value = goal.value;
        form.dataset.sourceCta = label;
        if (label !== "move") form.dispatchEvent(new Event("leave-move"));
        form.querySelector("[type=submit]").textContent = goal.value === "sell" ? "Обсудить продажу" : goal.value === "valuation" ? "Запросить оценку" : "Заказать звонок";
        document.querySelector(".lead-section h2").textContent = goal.value === "sell" ? "Обсудить продажу" : goal.value === "valuation" ? "Оценить мою недвижимость" : "Обсудить задачу";
      }
      queryAll('a[href="#lead-form-section"]').forEach(link => link.addEventListener("click", () =>
        sellerAction(link.hasAttribute("data-seller-action"), link.dataset.leadLabel || link.textContent.trim())));
      var owner = new URLSearchParams(location.search).get("owner");
      if (["apartment", "house"].includes(owner)) {
        const property = form.elements.property_type;
        property.value = owner;
        property.dispatchEvent(new Event("lead-type"));
        sellerAction(true, owner === "house" ? "Продать дом" : "Продать квартиру");
        const summary = form.querySelector(".wishes summary");
        function describeProperty() {
          summary.textContent = property.value ? property.selectedOptions[0].text + " · изменить данные" : "Уточнить пожелания";
        }
        describeProperty();
        property.addEventListener("change", describeProperty);
      }
      form.addEventListener("move-request", () => sellerAction(true, "move"));
      form.elements.goal.addEventListener("change", () => sellerAction(false, form.elements.goal.selectedOptions[0].text));
    });
  }

  function serviceForCategory(category) {
    var map = {
      "apartment-secondary": "apartment-secondary",
      "apartment-newbuild": "apartment-newbuild",
      "new-house": "house-new",
      "builder-house": "house-builder",
      "secondary-house": "house-secondary",
      apartment: "apartment",
      house: "house",
      land: "land",
      commercial: "commercial",
      "garage-parking": "garage-parking"
    };
    return map[category] || category || "";
  }

  function propertyTypeForCategory(category) {
    if (String(category).indexOf("apartment") === 0) return "apartment";
    if (["new-house", "builder-house", "secondary-house", "house"].indexOf(category) !== -1) return "house";
    return category || "";
  }

  function marketForCategory(category) {
    if (["apartment-secondary", "secondary-house"].indexOf(category) !== -1) return "secondary";
    if (["apartment-newbuild", "new-house", "builder-house"].indexOf(category) !== -1) return "primary";
    return "";
  }

  function applyLeadContext(context) {
    if (!context || typeof context !== "object") return;
    queryAll("form[data-lead-form]").forEach(function (form) {
      if (form.hasAttribute("data-guide-topic") || form.hasAttribute("data-viewing-form") || form.hasAttribute("data-home-request-builder")) return;
      if (context.source_cta && !form.dataset.comparing) form.dataset.sourceCta = context.source_cta;
      var service = form.elements.service;
      var goal = form.elements.goal;
      var propertyType = form.elements.property_type;
      var market = form.elements.market;
      var territory = form.elements.territory;
      var message = form.elements.message;
      if (service && context.service) service.value = context.service;
      if (goal && !goal.dataset.manual && context.goal) goal.value = context.goal;
      if (propertyType && !propertyType.dataset.manual && context.property_type) propertyType.value = context.property_type;
      if (market && !market.dataset.manual && context.market) market.value = context.market;
      if (propertyType && context.property_type) propertyType.dispatchEvent(new Event("lead-type"));
      if (territory?.dataset.manual) { /* keep manual choice */ }
      else if (territory && regionalLeadTerritory && regionalLeadTerritory.form === form) territory.value = regionalLeadTerritory.value;
      else if (territory && form.dataset.defaultTerritory) territory.value = form.dataset.defaultTerritory;
      else if (territory && context.territory) territory.value = context.territory;
      var contextMatchesTerritory = !form.dataset.defaultTerritory || !context.territory || context.territory === form.dataset.defaultTerritory;
      if (message && !message.dataset.manual && context.message && contextMatchesTerritory && (!message.value.trim() || message.dataset.criteriaPrefilled === "true")) {
        message.value = context.message;
        message.dataset.criteriaPrefilled = context.comment_is_manual === true ? "false" : "true";
      }
    });
  }

  function initRequestBuilders() {
    queryAll("[data-request-builder]").forEach(function (form) {
      var status = form.querySelector("[data-request-builder-status]");
      var typeField = form.elements.requestType;

      function updateFields() {
        var type = String(typeField ? typeField.value : "");
        queryAll("[data-request-field]", form).forEach(function (field) {
          var applies = String(field.getAttribute("data-request-field") || "").split(/\s+/u);
          var show = applies.indexOf(type) !== -1 || (field.getAttribute("data-request-field") === "market" && ["apartment", "house"].indexOf(type) !== -1);
          field.hidden = !show;
          queryAll("select, input", field).forEach(function (control) { control.disabled = !show; });
        });
      }
      if (typeField) typeField.addEventListener("change", updateFields);
      updateFields();

      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var values = new FormData(form);
        var type = String(values.get("requestType") || "");
        if (!type) {
          if (status) { status.hidden = false; status.textContent = "Сначала выберите тип недвижимости."; }
          if (typeField) typeField.focus();
          return;
        }
        var labels = [
          ["Цель", form.elements.requestGoal.options[form.elements.requestGoal.selectedIndex].text],
          ["Тип", typeField.options[typeField.selectedIndex].text],
          ["Рынок", form.elements.requestMarket && form.elements.requestMarket.options[form.elements.requestMarket.selectedIndex].text],
          ["Территория", values.get("requestLocation")],
          ["Бюджет", values.get("requestBudget")],
          ["Комнаты", values.get("requestRooms")],
          ["Площадь дома", values.get("requestArea")],
          ["Участок", values.get("requestLand")],
          ["Коммерческий тип", values.get("requestCommercial")],
          ["Гараж / место", values.get("requestParking")]
        ].filter(function (item) { return item[1] && item[1] !== "Не определено" && item[1] !== "Уточнить"; });
        var summary = labels.map(function (item) { return item[0] + ": " + item[1]; }).join("; ");
        var context = {
          page_type: document.body.dataset.pageType || "",
          source_cta: "Конструктор критериев",
          service: serviceForCategory(type),
          goal: String(values.get("requestGoal") || "buy"),
          property_type: type,
          market: String(values.get("requestMarket") || ""),
          territory: String(values.get("requestLocation") || ""),
          criteria: summary,
          message: "Критерии подбора: " + summary + ".",
          captured_at: Date.now()
        };
        writeLeadContext(context);
        applyLeadContext(context);
        if (status) { status.hidden = false; status.textContent = document.querySelector("form[data-lead-form]") ? "Критерии перенесены в форму. Добавьте телефон." : "Критерии собраны. Свяжитесь с офисом напрямую, чтобы обсудить варианты."; }
        track("catalog_filter_use", { filter_name: "request_builder", filter_value: type, page_type: document.body.dataset.pageType || "" });
        var lead = document.getElementById("lead-form-section");
        if (lead) lead.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      });
    });
  }

  function initHomeRequestBuilder() {
    queryAll("[data-home-request-builder]").forEach(function (form) {
      var typeField = form.elements.requestType;
      function updateContext() {
        var values = new FormData(form);
        var type = String(values.get("requestType") || "");
        var location = String(values.get("requestLocation") || "");
        var budget = String(values.get("requestBudget") || "");
        var typeLabel = typeField.options[typeField.selectedIndex].text;
        var complex = form.dataset.mapComplex && type === "apartment" && location === "Шахты" ? form.dataset.mapComplex : "";
        var summary = [type && "Тип: " + typeLabel, location && "Территория: " + location, budget && "Бюджет: " + budget, complex && "ЖК: " + complex].filter(Boolean).join("; ");
        var context = {
          page_type: "home", source_cta: form.dataset.sourceCta === "hero_district_map" ? "hero_district_map" : "Подбор под запрос",
          service: complex ? "apartment-newbuild" : serviceForCategory(type) || "selection", goal: "buy",
          property_type: propertyTypeForCategory(type), territory: location,
          criteria: summary, message: summary ? "Критерии подбора: " + summary + "." : "", captured_at: Date.now()
        };
        writeLeadContext(context);
        var requirement = form.querySelector("[data-requirement]")?.value.trim();
        if (requirement) context.message += " Обязательно: " + requirement;
        ["service", "goal", "property_type", "territory", "message"].forEach(function (name) {
          form.elements[name].value = context[name] || "";
        });
      }
      form.addEventListener("change", function (event) {
        if ((event.target.name === "requestLocation" && event.target.value !== "Шахты") || (event.target.name === "requestType" && event.target.value !== "apartment")) { delete form.dataset.mapComplex; delete form.dataset.mapComplexSlug; }
        updateContext();
      });
      // Prepare criteria before the shared form handler validates and sends this form.
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        updateContext();
        if (typeField.value) track("catalog_filter_use", { filter_name: "home_request", filter_value: typeField.value, page_type: "home" });
        if (!form.hasAttribute("data-lead-form")) {
          var status = form.querySelector("[data-home-request-status]");
          if (status) { status.hidden = false; status.textContent = "Критерии собраны. Свяжитесь с офисом напрямую, чтобы обсудить актуальные варианты."; }
        }
      }, true);
      form.setAttribute("data-home-request-ready", "");
    });
  }

  function initShowcaseFilters() {
    queryAll("[data-showcase-filters]").forEach(function (filters) {
      var section = filters.closest("section") || document;
      var cards = queryAll("[data-showcase-card]", section);
      queryAll("[data-showcase-filter]", filters).forEach(function (button) {
        button.addEventListener("click", function () {
          var value = button.getAttribute("data-showcase-filter") || "all";
          queryAll("[data-showcase-filter]", filters).forEach(function (item) {
            var active = item === button;
            item.classList.toggle("is-active", active);
            item.setAttribute("aria-pressed", String(active));
          });
          cards.forEach(function (card) { card.hidden = value !== "all" && card.getAttribute("data-category") !== value; });
          track("catalog_filter_use", { filter_name: "showcase", filter_value: value, page_type: document.body.dataset.pageType || "" });
        });
      });
    });
  }

  function updateRequest(link, count, type, place) {
    if (!link) return;
    link.hidden = !count;
    var action = { houses: "Подобрать дом", apartments: "Получить подборку квартир", lands: "Подобрать участок", commercial: "Подобрать коммерческую недвижимость", parking: "Подобрать парковочное место", house: "Подобрать дом", apartment: "Получить подборку квартир" };
    link.textContent = link.hasAttribute("data-places") && (!place || !action[type]) ? "Подобрать по моим условиям" : (action[type] || "Подобрать жильё") + (place ? " в " + place : "");
    var grid = link.closest(".listing-grid") || link.parentElement.querySelector(".listing-grid");
    if (grid && count > 6) grid.querySelectorAll(":scope > article:not([hidden])")[5]?.after(link);
    else if (grid) grid.after(link);
  }

  function initInteractionTracking() {
    document.addEventListener("click", function (event) {
      var link = event.target.closest("a[href]");
      var explicit = event.target.closest("[data-analytics]");
      if (explicit) {
        var scope = explicit.closest('[data-object-id]');
        var eventName = explicit.getAttribute('data-analytics');
        var details = { page_type: document.body.dataset.pageType || "" };
        if (eventName === 'telegram_click' || eventName === 'max_click') { details.contact_method = eventName === 'telegram_click' ? 'telegram' : 'max'; eventName = 'messenger_click'; }
        if (scope) Object.assign(details, { object_id: scope.dataset.objectId, agent_id: scope.dataset.agentId, office_id: scope.dataset.officeId, placement: scope.dataset.placement, event_type: eventName, contact_id: scope.dataset.contactId, contact_role: scope.dataset.contactRole });
        if (!scope && eventName === 'phone_click' && document.body.dataset.listingObjectId) Object.assign(details, { object_id: document.body.dataset.listingObjectId, placement: explicit.closest('header') ? 'header' : explicit.closest('footer') ? 'footer' : 'page', event_type: eventName });
        track(eventName, details);
      }
      if (!link) return;
      var href = link.getAttribute("href") || "";
      if (!explicit) {
        if (/^tel:/i.test(href)) track("phone_click", { page_type: document.body.dataset.pageType || "" });
        else if (/^mailto:/i.test(href)) track("email_click", { page_type: document.body.dataset.pageType || "" });
        else if (!link.closest('.listing-share, [data-guide-sources]')) {
          var host = "";
          try { host = new URL(href, window.location.href).hostname.toLowerCase(); } catch (_error) { /* invalid link */ }
          var method = host === 't.me' ? 'telegram' : host === 'max.ru' ? 'max' : '';
          if (method) track("messenger_click", { page_type: document.body.dataset.pageType || "", contact_method: method });
        }
      }
      var category = link.getAttribute("data-lead-category") || "";
      if (href.indexOf("#lead-form-section") !== -1 || category) {
        if (document.querySelector(".seller-case") || link.closest("[data-complex-comparison]")) return;
        if (link.closest(".mobile-contacts") && document.body.dataset.pageType !== "guide") return;
        if (link.hasAttribute("data-similar-request") || link.hasAttribute("data-place") || link.hasAttribute("data-map-complex-request")) return;
        if (document.body.dataset.pageType === "guide" && href === "#lead-form-section") {
          track("guide_to_lead", { page_type: "guide" });
          return;
        }
        var label = link.getAttribute("data-lead-label") || link.textContent.trim().slice(0, 64);
        var context = Object.assign({}, readLeadContext(), {
          page_type: document.body.dataset.pageType || "",
          source_cta: label,
          service: category ? serviceForCategory(category) : (readLeadContext().service || ""),
          property_type: category ? propertyTypeForCategory(category) : (readLeadContext().property_type || ""),
          market: category ? marketForCategory(category) : (readLeadContext().market || ""),
          message: category ? "Интересует направление: " + label + ". Подготовьте актуальную подборку по выбранным критериям." : (readLeadContext().message || ""),
          captured_at: Date.now()
        });
        writeLeadContext(context);
        applyLeadContext(context);

        if (document.body.dataset.pageType === "location") track("location_to_construction", context);
      }
      if (link.matches(".location-card") && href.indexOf("construction") !== -1) {
        track("location_to_construction", { location: link.getAttribute("data-location") || "" });
      }
    });
  }

  function initMortgage() {
    var form = document.querySelector("[data-mortgage-calculator]");
    var result = form ? form.querySelector("[data-mortgage-result]") : null;
    if (!form || !result) return;
    var interacted = false;
    function calculate(event) {
      var values = new FormData(form);
      var price = Number(values.get("price"));
      var down = Number(values.get("downPayment"));
      var rate = Number(values.get("rate"));
      var term = Number(values.get("term"));
      var principal = price - down;
      if (!Number.isFinite(rate) || rate <= 0) {
        result.dataset.state = "empty";
        result.textContent = "Укажите ставку — посчитаем платёж";
        return;
      }
      delete result.dataset.state;
      if (![price, down, term, principal].every(Number.isFinite) || price <= 0 || down < 0 || principal <= 0 || term <= 0) {
        result.textContent = "Проверьте параметры";
        return;
      }
      var months = Math.round(term * 12);
      var monthlyRate = rate / 1200;
      var payment = principal * monthlyRate * Math.pow(1 + monthlyRate, months) / (Math.pow(1 + monthlyRate, months) - 1);
      result.textContent = Math.round(payment).toLocaleString("ru-RU") + " ₽ / мес.";
      if (event && !interacted) {
        interacted = true;
        track("mortgage_interaction", { interaction: "calculation", page_type: form.dataset.pageType || "mortgage" });
      }
    }
    form.addEventListener("input", calculate);
    calculate();
  }

  function initLeadDisclosure() {
    queryAll("form[data-lead-form]").forEach(function (form) {
      var type = form.elements.property_type;
      var market = form.querySelector("[data-lead-market]");
      if (!type || !market) return;
      function update() {
        var show = ["apartment", "house"].indexOf(type.value) !== -1;
        market.hidden = !show;
        if (form.elements.market) form.elements.market.disabled = !show;
      }
      type.addEventListener("lead-type", update);
      type.addEventListener("change", update);
      update();
    });
  }

  function projectCard(item) {
    var article = document.createElement("article");
    article.className = "info-card project-card";
    article.dataset.catalogCard = "";
    article.dataset.location = item.location || "";
    article.dataset.format = item.format || "";
    article.innerHTML = '<span class="card-index">' + String(item.id || "").replace(/[<>]/gu, "") + '</span><h3></h3><p></p><a class="text-link" href="#lead-form-section">Уточнить вариант ↗</a>';
    article.querySelector("h3").textContent = item.title || "Подтверждённый проект";
    article.querySelector("p").textContent = item.description || "Характеристики — уточните у агента.";
    article.querySelector("a").addEventListener("click", function () {
      track("project_open", { object_id: item.id || "", location: item.location || "" });
    });
    return article;
  }

  function initCatalogs() {
    queryAll("[data-catalog-root]").forEach(function (root) {
      var form = root.querySelector("[data-catalog-filters]");
      var grid = root.querySelector("[data-catalog-grid]");
      var count = root.querySelector("[data-catalog-count]");
      var empty = root.querySelector("[data-catalog-empty]");
      if (!form || !grid || !count || !empty) return;
      var dataUrl = (config.basePath || "") + "/assets/data/projects.json";
      fetch(dataUrl).then(function (response) {
        if (!response.ok) throw new Error("catalog");
        return response.json();
      }).then(function (items) {
        var verified = Array.isArray(items) ? items.filter(function (item) { return item.verified === true; }) : [];
        verified.forEach(function (item) { grid.appendChild(projectCard(item)); });
        function filter(event) {
          var values = new FormData(form);
          var location = String(values.get("location") || "");
          var format = String(values.get("format") || "");
          var visible = 0;
          queryAll("[data-catalog-card]", grid).forEach(function (card) {
            var show = (!location || card.dataset.location === location) && (!format || card.dataset.format === format);
            card.hidden = !show;
            if (show) visible += 1;
          });
          count.textContent = String(visible);
          empty.hidden = visible > 0;
          if (event && event.type === "change") {
            track("catalog_filter_use", { filter_name: event.target.name || "", filter_value: event.target.value || "" });
          }
        }
        form.addEventListener("change", filter);
        form.addEventListener("reset", function () { window.setTimeout(filter, 0); });
        filter();
      }).catch(function () {
        count.textContent = "0";
        empty.hidden = false;
      });
    });
  }

  function initLocationSearch() {
    queryAll("[data-location-search]").forEach(function (root) {
      var form = root.querySelector("[data-location-search-form]");
      var localCards = queryAll('[data-location-listing][data-search-scope="local"]', root);
      var nearbyCards = queryAll('[data-location-listing][data-search-scope="nearby"]', root);
      var localCount = root.querySelector("[data-local-count]");
      var localEmpty = root.querySelector("[data-local-empty]");
      var allEmpty = root.querySelector("[data-all-empty]");
      var nearbySection = root.querySelector("[data-nearby-section]");
      var nearbyToggle = root.querySelector("[data-nearby-toggle]");
      var status = root.querySelector("[data-location-search-status]");
      var threshold = Number(root.dataset.nearbyThreshold) || 6;
      var currentLocation = root.dataset.location || "";
      var currentLocationName = root.dataset.locationName || "";
      document.querySelectorAll("form[data-lead-form] select").forEach(function (select) {
        select.addEventListener("change", function () { select.dataset.manual = "true"; });
      });
      var nearbyExpanded = false;
      var validTypes = ["all", "apartments", "houses", "lands", "commercial", "parking"];
      if (!form) return;

      function numericValue(value) {
        var digits = String(value || "").replace(/[^0-9]/gu, "");
        if (!digits) return null;
        var parsed = Number(digits);
        return Number.isSafeInteger(parsed) ? parsed : null;
      }

      function stateFromForm() {
        var values = new FormData(form);
        var type = String(values.get("type") || "all");
        var min = numericValue(values.get("priceMin"));
        var max = numericValue(values.get("priceMax"));
        return {
          location: String(values.get("location") || currentLocation),
          type: validTypes.indexOf(type) === -1 ? "all" : type,
          priceMin: min,
          priceMax: max,
          invalidRange: min != null && max != null && min > max
        };
      }

      function stateFromUrl() {
        var params = new URLSearchParams(window.location.search || "");
        var type = params.get("type") || "all";
        return {
          location: currentLocation,
          type: validTypes.indexOf(type) === -1 ? "all" : type,
          priceMin: numericValue(params.get("priceMin")),
          priceMax: numericValue(params.get("priceMax"))
        };
      }

      function setFormState(state) {
        form.elements.location.value = currentLocation;
        form.elements.type.value = state.type;
        form.elements.priceMin.value = state.priceMin == null ? "" : String(state.priceMin);
        form.elements.priceMax.value = state.priceMax == null ? "" : String(state.priceMax);
      }

      function matches(card, state) {
        if (state.invalidRange) return false;
        if (state.type !== "all" && card.dataset.listingCategory !== state.type) return false;
        var hasLimit = state.priceMin != null || state.priceMax != null;
        var price = card.dataset.listingPrice ? Number(card.dataset.listingPrice) : null;
        if (hasLimit && !Number.isFinite(price)) return false;
        if (state.priceMin != null && price < state.priceMin) return false;
        if (state.priceMax != null && price > state.priceMax) return false;
        return true;
      }

      function updateLeadContext(state) {
        var labels = { all: "любая недвижимость", apartments: "квартиры", houses: "дома", lands: "участки", commercial: "коммерческая недвижимость", parking: "гаражи и парковка" };
        var propertyTypes = { apartments: "apartment", houses: "house", lands: "land", commercial: "commercial", parking: "garage-parking" };
        var parts = ["Территория: " + currentLocationName, "Тип: " + labels[state.type]];
        if (state.priceMin != null) parts.push("Цена от: " + state.priceMin.toLocaleString("ru-RU") + " ₽");
        if (state.priceMax != null) parts.push("Цена до: " + state.priceMax.toLocaleString("ru-RU") + " ₽");
        var message = "Критерии подбора: " + parts.join("; ") + ".";
        var context = {
          page_type: "location",
          source_cta: "Поиск по территории",
          service: propertyTypes[state.type] || "service",
          goal: "buy",
          property_type: propertyTypes[state.type] || "",
          territory: currentLocationName,
          criteria: parts.join("; "),
          message: message,
          captured_at: Date.now()
        };
        queryAll("form[data-lead-form]").forEach(function (leadForm) {
          if (leadForm.elements.territory && !leadForm.elements.territory.dataset.manual) leadForm.elements.territory.value = currentLocationName;
          if (leadForm.elements.property_type && !leadForm.elements.property_type.dataset.manual) leadForm.elements.property_type.value = context.property_type;
          if (!leadForm.elements.property_type.dataset.manual) leadForm.elements.service.value = context.service;
          leadForm.elements.property_type.dispatchEvent(new Event("lead-type"));
          if (leadForm.elements.message && !leadForm.elements.message.dataset.manual && !leadForm.elements.territory.dataset.manual && !leadForm.elements.property_type.dataset.manual && (!leadForm.elements.message.value.trim() || leadForm.elements.message.dataset.criteriaPrefilled === "true")) {
            leadForm.elements.message.value = message;
            leadForm.elements.message.dataset.criteriaPrefilled = "true";
          } else if (leadForm.elements.message) {
            context.message = leadForm.elements.message.value;
            context.comment_is_manual = true;
          }
        });
        writeLeadContext(context);
      }

      function applyState(state, announce) {
        var visibleLocal = localCards.filter(function (card) {
          var show = matches(card, state);
          card.hidden = !show;
          return show;
        });
        var matchingNearby = nearbyCards.filter(function (card) { return matches(card, state); });
        matchingNearby.forEach(function (card, index) { card.hidden = index >= 6; });
        nearbyCards.filter(function (card) { return matchingNearby.indexOf(card) === -1; }).forEach(function (card) { card.hidden = true; });
        var showNearby = matchingNearby.length > 0 && (nearbyExpanded || visibleLocal.length < threshold);
        var request = root.querySelector(".inventory-request");
        updateRequest(request, visibleLocal.length, state.type, request?.dataset.place);
        if (localCount) localCount.textContent = String(visibleLocal.length);
        if (localEmpty) localEmpty.hidden = visibleLocal.length > 0;
        if (nearbySection) nearbySection.hidden = !showNearby;
        if (nearbyToggle) nearbyToggle.hidden = matchingNearby.length === 0 || visibleLocal.length < threshold || nearbyExpanded;
        if (allEmpty) allEmpty.hidden = state.invalidRange || visibleLocal.length > 0 || matchingNearby.length > 0;
        queryAll("[data-location-type]", root).forEach(function (button) {
          var selected = button.dataset.locationType === state.type;
          button.classList.toggle("is-active", selected);
          button.setAttribute("aria-pressed", String(selected));
        });
        if (status) {
          status.hidden = !announce && !state.invalidRange;
          status.textContent = state.invalidRange ? "Цена от не может быть больше цены до. Исправьте диапазон." : "Фильтры применены: местных объектов — " + visibleLocal.length + ", рядом — " + matchingNearby.length + ".";
        }
        if (!state.invalidRange) updateLeadContext(state);
      }

      function searchParams(state) {
        var params = new URLSearchParams();
        if (state.type !== "all") params.set("type", state.type);
        if (state.priceMin != null) params.set("priceMin", String(state.priceMin));
        if (state.priceMax != null) params.set("priceMax", String(state.priceMax));
        return params;
      }

      function commitState(state, replace) {
        if (state.location !== currentLocation) {
          var option = form.elements.location.options[form.elements.location.selectedIndex];
          var target = option && option.dataset.url;
          if (target) {
            var nextParams = searchParams(state).toString();
            window.location.assign(target + (nextParams ? "?" + nextParams : ""));
          }
          return;
        }
        var query = searchParams(state).toString();
        var url = window.location.pathname + (query ? "?" + query : "") + window.location.hash;
        window.history[replace ? "replaceState" : "pushState"]({}, "", url);
        applyState(state, true);
        track("catalog_filter_use", { filter_name: "location_search", filter_value: state.type, location: currentLocation, page_type: "location" });
      }

      form.addEventListener("submit", function (event) {
        event.preventDefault();
        nearbyExpanded = false;
        commitState(stateFromForm(), false);
      });
      form.elements.location.addEventListener("change", function () { commitState(stateFromForm(), false); });
      form.addEventListener("reset", function () {
        window.setTimeout(function () {
          setFormState({ type: "all", priceMin: null, priceMax: null });
          nearbyExpanded = false;
          commitState(stateFromForm(), false);
        }, 0);
      });
      queryAll("[data-location-type]", root).forEach(function (button) {
        button.addEventListener("click", function () {
          form.elements.type.value = button.dataset.locationType || "all";
          nearbyExpanded = false;
          commitState(stateFromForm(), false);
        });
      });
      if (nearbyToggle) nearbyToggle.addEventListener("click", function () {
        nearbyExpanded = true;
        applyState(stateFromForm(), true);
        if (nearbySection) nearbySection.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      });
      window.addEventListener("popstate", function () {
        var state = stateFromUrl();
        state.invalidRange = state.priceMin != null && state.priceMax != null && state.priceMin > state.priceMax;
        setFormState(state);
        nearbyExpanded = false;
        applyState(state, false);
      });
      var initial = stateFromUrl();
      initial.invalidRange = initial.priceMin != null && initial.priceMax != null && initial.priceMin > initial.priceMax;
      setFormState(initial);
      applyState(initial, false);
    });
  }

  function initProductCatalogs() {
    queryAll("[data-product-catalog]").forEach(function (root) {
      var form = root.querySelector("[data-product-filters]");
      var cards = queryAll("[data-product-card]", root);
      var count = root.querySelector("[data-product-count]");
      var empty = root.querySelector("[data-product-empty]");
      if (!form || !cards.length) return;

      function field(name) {
        return form.elements[name] ? String(form.elements[name].value || "").trim() : "";
      }

      if (root.dataset.productCatalog === "newbuilds") {
        const requested = new URLSearchParams(location.search).get("city");
        if (requested && Array.from(form.elements.city.options).some(option => option.value === requested)) form.elements.city.value = requested;
        var territory = document.querySelector("#lead-form-section [data-lead-form] select[name=territory]");
        if (territory) {
          var defaultOption = Array.from(territory.options).find(function (option) { return option.defaultSelected; }) || territory.options[0];
          var defaultTerritory = territory.form.dataset.defaultTerritory || defaultOption.value;
          regionalLeadTerritory = { form: territory.form, value: territory.value, manual: false };

          function saveTerritory() {
            territory.value = regionalLeadTerritory.value;
            var context = readLeadContext();
            context.captured_at = Date.now();
            writeLeadContext(context);
          }
          territory.addEventListener("change", function () {
            regionalLeadTerritory.manual = true;
            regionalLeadTerritory.value = territory.value;
            saveTerritory();
          });

          function syncCity(city) {
            if (!regionalLeadTerritory.manual) {
              var matched = Array.from(territory.options).some(function (option) { return option.value === city; });
              regionalLeadTerritory.value = city && matched ? city : defaultTerritory;
            }
            saveTerritory();
          }
          syncCity(field("city"));
          form.elements.city.addEventListener("change", function () { syncCity(field("city")); });
          // reset fires before native controls reset: use their declared default directly.
          form.addEventListener("reset", function () {
            var defaultCity = Array.from(form.elements.city.options).find(function (option) { return option.defaultSelected; });
            syncCity(defaultCity ? defaultCity.value : form.elements.city.options[0].value);
          });
        }
      }

      function matches(card) {
        var query = field("query").toLocaleLowerCase("ru-RU");
        var city = field("city");
        var status = field("status");
        var completeness = field("completeness");
        var builder = field("builder");
        var floors = field("floors");
        var rooms = field("rooms");
        var areaRange = field("area");
        var searchable = (card.dataset.search || "").toLocaleLowerCase("ru-RU");
        var area = Number(card.dataset.area);
        var inArea = true;
        if (areaRange) {
          var bounds = areaRange.split("-").map(Number);
          inArea = Number.isFinite(area) && area >= bounds[0] && area <= bounds[1];
        }
        return (!query || searchable.indexOf(query) !== -1)
          && (!city || card.dataset.city === city)
          && (!status || card.dataset.status === status)
          && (!completeness || card.dataset.completeness === completeness)
          && (!builder || card.dataset.builder === builder)
          && (!field("class") || card.dataset.class === field("class"))
          && (!field("sales") || card.dataset.sales === field("sales"))
          && (!floors || card.dataset.floors === floors)
          && (!rooms || (rooms === "3plus" ? Number(card.dataset.rooms) >= 3 : card.dataset.rooms === rooms))
          && inArea
          && (!field("type") || card.dataset.type === field("type"))
          && (!field("quick") || (card.dataset.quick || "").split(" ").includes(field("quick")))
          && (!field("district") || card.dataset.districtKey === field("district"))
          && (!field("scenario") || (card.dataset.scenarios || "").split(" ").includes(field("scenario")))
          && (!field("priceMax") || (card.dataset.price && Number(card.dataset.price) <= Number(field("priceMax"))));
      }

      function apply(announce) {
        var visible = cards.filter(function (card) {
          var show = matches(card);
          card.hidden = !show;
          return show;
        });
        queryAll(".inventory-divider", root).forEach(function (divider) {
          var next = divider.nextElementSibling;
          while (next && next.hidden && next.matches("[data-product-card]")) next = next.nextElementSibling;
          divider.hidden = !next || !next.matches("[data-product-card]");
        });
        if (count) count.textContent = String(visible.length);
        if (empty) empty.hidden = visible.length > 0;
        var request = root.querySelector("[data-places]");
        var city = root.querySelector("select[name=city]")?.selectedOptions[0];
        updateRequest(request, visible.length, field("type") || request?.dataset.type, request && JSON.parse(request.dataset.places)[city?.value]);
        var alertForm = root.dataset.productCatalog === "inventory" && document.querySelector("[data-catalog-alert]");
        if (alertForm) {
          var types = { apartments: "apartment", houses: "house", lands: "land", commercial: "commercial", parking: "garage-parking" };
          var criteria = alertForm.querySelector("[name=catalog_filters]");
          if (!criteria) {
            criteria = document.createElement("input");
            criteria.type = "hidden"; criteria.name = "catalog_filters"; alertForm.querySelector("[data-lead-fields]").append(criteria);
          }
          criteria.value = Array.from(root.querySelectorAll("select")).filter(function (el) {
            return el.value && !["type","city"].includes(el.name) && !(el.name === "district" && alertForm.elements.territory.dataset.manual);
          })
            .map(function (el) { return el.selectedOptions[0].text; }).join(", ");
          if (root.dataset.productCatalog === "inventory" && document.body.dataset.pageType !== "location") {
            if (!alertForm.dataset.initialService) alertForm.dataset.initialService = alertForm.elements.service.value;
            alertForm.elements.service.value = !visible.length ? "catalog_notify" : alertForm.dataset.initialService;
          }
          var districtOption = Array.from(alertForm.elements.territory.options).find(function (o) { return o.dataset.key === field("district"); });
          [["property_type", types[field("type")] || alertForm.elements.property_type.dataset.initialType], ["territory", city?.value && city.value !== "unspecified" ? city.text : districtOption ? districtOption.value : ""], ["notify_budget", field("priceMax")]].forEach(function (pair) {
            var control = alertForm.elements[pair[0]];
            if (control && control.dataset.manual !== "true" && pair[1] != null) control.value = pair[1];
            if (control?.name === "property_type") control.dispatchEvent(new Event("lead-type"));
          });
        }
        if (announce) {
          track("catalog_filter_use", {
            filter_name: root.dataset.productCatalog || "product_catalog",
            filter_value: Array.from(form.elements).filter(function (control) { return control.name && control.value; }).map(function (control) { return control.name + ":" + control.value; }).join("|") || "reset",
            page_type: document.body.dataset.pageType || "catalog"
          });
        }
      }

      var alertForm = root.dataset.productCatalog === "inventory" && document.querySelector("[data-catalog-alert]");
      if (alertForm) {
        alertForm.elements.property_type.dataset.initialType = alertForm.elements.property_type.value;
        ["property_type", "territory", "notify_budget"].forEach(function (key) {
          alertForm.elements[key].addEventListener("input", function () { this.dataset.manual = "true"; });
        });
      }
      if (root.dataset.productCatalog === "inventory") {
        function restore() {
          var params = new URLSearchParams(window.location.search);
          ["type", "quick", "district", "scenario", "priceMax", "query", "city", "rooms"].forEach(function (key) {
            var control = form.elements[key];
            if (!control) return;
            control.value = params.get(key) || "";
          });
          apply(false);
        }
        function save() {
          var url = new URL(window.location.href);
          ["type", "quick", "district", "scenario", "priceMax", "query", "city", "rooms"].forEach(function (key) {
            // Never put free search text in browser history or expose it to loaded tags.
            var value = field(key);
            if (value && safeUrlValue(key, value)) url.searchParams.set(key, value);
            else url.searchParams.delete(key);
          });
          window.history.replaceState(null, "", url.pathname + url.search + url.hash);
        }
        restore();
        window.addEventListener("popstate", restore);
        form.addEventListener("input", save);
        form.addEventListener("change", save);
        form.addEventListener("reset", function () { window.setTimeout(save, 0); });
      }
      form.addEventListener("input", function () { apply(false); });
      form.addEventListener("change", function () { apply(true); });
      form.addEventListener("reset", function () { window.setTimeout(function () { apply(true); }, 0); });
      apply(false);
    });
  }

  function initReviewWidgets() {
    queryAll('[data-load-reviews]').forEach(function (button) {
      button.addEventListener('click', function () {
        var widget = button.closest('.office-discovery').querySelector('[data-reviews-widget]');
        var frame = widget.querySelector('iframe');
        frame.src = frame.dataset.src;
        widget.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        button.hidden = true;
      }, { once: true });
    });
  }

  function initDistrictMap() {
    queryAll("[data-district-map]").forEach(function (root) {
      var data = JSON.parse(root.querySelector("[data-district-data]").textContent);
      var meta = JSON.parse(root.querySelector("[data-map-meta]").textContent);
      var activeKey = "", activeType = "all", activeComplex = "";
      var labels = Object.fromEntries(meta.types.map(function (t) { return [t.key,t.label]; }));
      var kindTypes = { apartments:"apartment", houses:"house", lands:"land", commercial:"commercial", parking:"garage-parking", newbuilds:"apartment" };
      var number = new Intl.NumberFormat("ru-RU");
      var find = function (selector) { return root.querySelector(selector); };
      var trackMap = function (interaction, extra) {
        track("map_click", Object.assign({ page_type:"home", placement:"hero_district_map", interaction:interaction, location:activeKey, object_type:activeType }, extra || {}));
      };
      var typePicker=find("[data-map-type]"), place=find("[data-map-place]");
      var detail=find(".district-map__detail");
      typePicker.addEventListener("change",function(){
        selectFilter(typePicker.value);
        trackMap("type_select");
      });
      place.addEventListener("change",function(){
        if(activeType==="newbuilds") {
          showComplex(place.value);
          trackMap("complex_select",{object_id:activeComplex});
        } else {
          showDistrict(place.value);
          trackMap("district_select");
        }
      });
      root.dataset.enhanced = "true";
      find(".district-map__pickers").hidden=false;
      function countLabel(n) {
        var word = n%10===1 && n%100!==11 ? "объект" : n%10>=2 && n%10<=4 && (n%100<12 || n%100>14) ? "объекта" : "объектов";
        return n+" "+word+" в каталоге";
      }
      function range(stat) {
        if (!stat.count) return "Сейчас здесь нет предложений. Оставьте запрос на подбор.";
        if (stat.min == null) return "Стоимость уточняйте в карточках.";
        return stat.min===stat.max ? "Цена: "+number.format(stat.min)+" ₽" : "Цены: "+number.format(stat.min)+" – "+number.format(stat.max)+" ₽";
      }
      function filteredHref(href) {
        var u = new URL(href, window.location.href);
        if (activeType !== "all" && activeType !== "newbuilds") u.searchParams.set("type", activeType);
        return u.pathname+u.search+u.hash;
      }
      function link(label, href, attr) {
        var a = document.createElement("a");
        a.href=href; a.textContent=label+" →"; a.setAttribute(attr,"");
        return a;
      }
      function updateControls() {
        var isNew = activeType === "newbuilds";
        typePicker.value=activeType;
        place.replaceChildren();
        place.setAttribute("aria-label",isNew?"Жилой комплекс":"Район или населённый пункт");
        if(isNew) {
          meta.complexes.forEach(function(c){place.add(new Option(c.name,c.slug));});
          place.value=activeComplex;
        } else {
          place.add(new Option("Все районы",""));
          Object.entries(data).forEach(function([key,d]){
            place.add(new Option(d.name+" · "+d.byType[activeType].count,key));
          });
          place.value=activeKey;
        }
        place.hidden=isNew && !meta.complexes.length;
        find("[data-map-region]").hidden=!isNew;
        detail.hidden=!isNew && !activeKey;
        find("[data-map-total]").textContent=isNew ? "Все новостройки · "+meta.regional+" ЖК" : countLabel(meta.totalByType[activeType]);
        queryAll("[data-district]",root).forEach(function (button) {
          var row = data[button.dataset.district], n = isNew ? 0 : row.byType[activeType].count;
          button.setAttribute("aria-pressed",String(!activeComplex && button.dataset.district===activeKey));
          var badge = button.querySelector("[data-chip-count], [data-pin-count]");
          if (badge) badge.textContent=String(n);
          if (button.matches(".district-map__pin")) {
            button.hidden=isNew; button.setAttribute("aria-label",row.name+", "+countLabel(n));
          }
        });
        queryAll("[data-map-complex]",root).forEach(function(button) {
          button.setAttribute("aria-pressed", String(activeComplex === button.dataset.mapComplex));
          if (button.matches(".district-map__complex-pin")) button.hidden = !isNew;
        });
        find(".district-map__all").href=isNew ? find("[data-map-regional]").href : filteredHref(meta.catalog);
      }
      function showDistrict(key) {
        if (!key) {activeKey="";activeComplex="";updateControls();return;}
        if (!data[key]) return;
        activeKey=key; activeComplex="";
        if (activeType==="newbuilds") activeType="all";
        updateControls();
        var d=data[key], stat=d.byType[activeType];
        find("[data-district-kicker]").textContent=d.kicker;
        find("[data-district-name]").textContent=d.name;
        find("[data-district-count]").textContent=countLabel(stat.count);
        find("[data-district-text]").textContent=range(stat);
        find("[data-district-types]").textContent=activeType==="all" ? meta.types.filter(function(t){return t.key!=="all" && d.byType[t.key].count;}).map(function(t){return t.label+" "+d.byType[t.key].count;}).join(" · ") : labels[activeType]||"";
        var links=find("[data-district-links]");
        links.replaceChildren();
        d.links.forEach(function (l) { links.append(link(l.label,filteredHref(l.href),"data-map-catalog")); });
        d.territories.forEach(function(t) {
          var n=t.stats[activeType]||0;
          if(n) links.append(link(t.label+" · "+n,filteredHref(t.href),"data-map-catalog"));
        });
        var preview=find("[data-map-preview]");preview.hidden=true;preview.replaceChildren();
        var cta=find("[data-district-cta]");cta.textContent=stat.count ? d.cta : "Оставить запрос";cta.href="#request";cta.removeAttribute("data-map-complex-request");
      }
      function showComplex(slug) {
        var c=meta.complexes.find(function(item){return item.slug===slug;}); if (!c) return;
        activeType="newbuilds"; activeComplex=slug; updateControls();
        find("[data-district-kicker]").textContent="Жилой комплекс · "+(c.area ? "ориентир на карте" : "Шахты");
        find("[data-district-name]").textContent=c.name;
        find("[data-district-count]").textContent="ЖК";
        find("[data-district-text]").textContent=c.address+" · "+c.description;
        find("[data-district-types]").textContent=c.price;
        var preview=find("[data-map-preview]");preview.replaceChildren();preview.hidden=!c.image;
        if(c.image) {
          var img=document.createElement("img");img.src=c.image.src;img.alt=c.image.alt||c.name;img.width=160;img.height=100;img.loading="lazy";preview.append(img);
        }
        var links=find("[data-district-links]"); links.replaceChildren(link("Смотреть ЖК",c.href,"data-map-project"));
        var cta=find("[data-district-cta]");cta.textContent="Узнать цены и планировки";cta.href="#request";cta.setAttribute("data-map-complex-request","");
      }
      function selectFilter(type) {
        activeType=type;
        if (type==="newbuilds") {
          if(meta.complexes.length) showComplex(meta.complexes[0].slug);
          else {
            activeComplex="";updateControls();
            find("[data-district-kicker]").textContent="Новостройки";
            find("[data-district-name]").textContent="Новостройки Шахт";
            find("[data-district-count]").textContent="0 ЖК";
            find("[data-district-text]").textContent="Оставьте запрос на подбор новостройки.";
            find("[data-district-types]").textContent="";
            find("[data-map-preview]").hidden=true;
            find("[data-district-links]").replaceChildren(link("Смотреть региональный каталог",find("[data-map-regional]").href,"data-map-project"));
            find("[data-district-cta]").textContent="Подобрать новостройку";
            find("[data-district-cta]").href="#request";
            find("[data-district-cta]").removeAttribute("data-map-complex-request");
          }
        } else showDistrict(activeKey);
      }
      function leadFromMap() {
        var c=meta.complexes.find(function(x){return x.slug===activeComplex;});
        var districtName=c?"Шахты":!activeKey?"":data[activeKey].kind==="point"?data[activeKey].name:data[activeKey].kind==="city"?"Шахты":"";
        var type=c?"apartment":kindTypes[activeType]||"";
        var context={ page_type:"home", source_cta:"hero_district_map", goal:"buy", service:c?"apartment-newbuild":type||"selection",
          property_type:type, market:c?"primary":"", territory:districtName, 
          message:c?"Интересует ЖК «"+c.name+"».":districtName?"Подберите недвижимость: "+districtName+".":"Подберите недвижимость по моим условиям.",
          captured_at:Date.now() };
        writeLeadContext(context); applyLeadContext(context);
        var form=document.querySelector("[data-home-request-builder]");
        if(form) {
          form.dataset.sourceCta="hero_district_map";
          form.dataset.mapComplex=c?c.name:"";
          form.dataset.mapComplexSlug=c?c.slug:"";
          var select=form.elements.requestLocation, typeField=form.elements.requestType;
          if(select && districtName && !select.dataset.manual) {
            if(!Array.from(select.options).some(function(o){return o.value===districtName;}))select.add(new Option(districtName,districtName));
            select.value=districtName;
          }
          if(typeField && type && !typeField.dataset.manual) typeField.value=type;
          if(c && (typeField?.value !== "apartment" || select?.value !== "Шахты")) {delete form.dataset.mapComplex;delete form.dataset.mapComplexSlug;}
          var wishes=form.querySelector("details");if(wishes) wishes.open=true;
        }
        trackMap("lead_open",{object_id:c?.slug||""});
        track("lead_form_open",{page_type:"home",placement:"hero_district_map",location:activeKey,object_type:activeType,object_id:c?.slug||""});
      }
      root.addEventListener("click",function(event){
        var btn=event.target.closest("[data-district]");
        var complex=event.target.closest("[data-map-complex]");
        if(btn){
          if(event.detail>0 && btn.matches(".district-map__pin")){
            var nearest=Infinity;
            queryAll(".district-map__pin:not([hidden])",root).forEach(function(pin){
              var box=pin.getBoundingClientRect(), dist=Math.hypot(event.clientX-box.x-box.width/2,event.clientY-box.y-box.height/2);
              if(dist<nearest){nearest=dist;btn=pin;}
            });
          }
          showDistrict(btn.dataset.district);trackMap("district_select");return;
        }
        if(complex){showComplex(complex.dataset.mapComplex);trackMap("complex_select",{object_id:activeComplex});return;}
        if(event.target.closest("[data-district-cta]")) {leadFromMap();return;}
        if(event.target.closest("[data-map-catalog]"))trackMap("catalog_open");
        if(event.target.closest("[data-map-project]"))trackMap("complex_open",{object_id:activeComplex});
        if(event.target.closest("[data-map-regional]"))trackMap("regional_open");
      });
      var form=document.querySelector("[data-home-request-builder]");
      if(form) ["requestLocation","requestType"].forEach(function(name){form.elements[name]?.addEventListener("change",function(){this.dataset.manual="true";});});
      function restoreDistrict() {
        var params=new URLSearchParams(location.hash.slice(1)), key=params.get("district");
        if(params.has("district") || !location.hash) showDistrict(Object.hasOwn(data,key)?key:"");
      }
      window.addEventListener("hashchange",restoreDistrict);
      updateControls();restoreDistrict();
    });
  }

  function initPumpTabs() {
    queryAll("[data-pump-tabs]").forEach(function (root) {
      var tabs = queryAll('[role="tab"]', root);
      function select(index, focus) {
        tabs.forEach(function (tab, i) {
          tab.setAttribute("aria-selected", String(i === index));
          tab.tabIndex = i === index ? 0 : -1;
          document.getElementById(tab.getAttribute("aria-controls")).hidden = i !== index;
        });
        if (focus) tabs[index].focus();
      }
      tabs.forEach(function (tab, index) {
        tab.addEventListener("click", function () { select(index, false); });
        tab.addEventListener("keydown", function (event) {
          var next = event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
          if (next >= 0) { event.preventDefault(); select(next, true); }
        });
      });
      select(0, false);
    });
  }

  function initMobileContacts() {
    const bar = document.querySelector(".mobile-contacts");
    if (!bar) return;
    const target = document.querySelector("#request.home-request, .lead-section#lead-form-section");
    const hero = document.querySelector("main > :first-child .hero-actions");
    const popup = bar.querySelector("details");
    const mobile = matchMedia("(max-width: 820px)");
    const viewport = window.visualViewport;
    function close() { if (popup) popup.open = false; }
    function update() {
      const rect = target?.getBoundingClientRect();
      const covered = document.querySelector(".analytics-consent, .drawer-open, dialog[open], [aria-modal=true]:not([hidden]):not(.mobile-drawer__panel):not([aria-hidden=true]), [data-comparison-tray]:not([hidden]), .gallery-open");
      const hide = !mobile.matches || !!covered || (hero ? hero.getBoundingClientRect().bottom > 0 : scrollY < 96)
        || (rect && rect.top < innerHeight && rect.bottom > 0) || target?.contains(document.activeElement)
        || document.activeElement.matches("input,textarea,select,[contenteditable=true]")
        || (viewport && viewport.height < innerHeight * .78);
      if (hide) close();
      if (bar.hidden !== Boolean(hide)) bar.hidden = Boolean(hide);
    }
    bar.addEventListener("keydown", event => {
      if (event.key === "Escape" && popup?.open) { close(); popup.querySelector("summary").focus(); }
    });
    document.addEventListener("click", event => {
      if (!popup?.contains(event.target) || event.target.closest("a")) close();
    });
    document.addEventListener("focusin", event => { if (!bar.contains(event.target)) close(); update(); });
    document.addEventListener("focusout", () => requestAnimationFrame(update));
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    viewport?.addEventListener("resize", update);
    new MutationObserver(records => {
      if (records.some(record => !bar.contains(record.target))) update();
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden","open","class","aria-modal"] });
    update();
  }

  function initComplexComparison() {
    const panel = document.querySelector("[data-complex-comparison]");
    if (!panel) return;
    const items = JSON.parse(panel.dataset.complexComparison);
    const filters = document.querySelector("[data-product-filters]");
    const buttons = queryAll("[data-complex]");
    const selected = new Set();
    const form = document.querySelector("[data-lead-form]");
    const action = panel.querySelector("a");
    const clear = panel.querySelector("[data-clear]");
    const summary = document.createElement("p");
    summary.className = "comparison-summary";
    form?.querySelector("fieldset").prepend(summary);
    const original = form?.dataset.sourceCta;
    function refresh() {
      const rows = items.filter(item => selected.has(item.id));
      const ready = rows.length >= 2;
      buttons.forEach(button => {
        button.hidden = false;
        const chosen = selected.has(button.dataset.complex);
        button.disabled = !chosen && rows.length === 3;
        button.setAttribute("aria-pressed", String(chosen));
        button.textContent = chosen ? "Убрать из сравнения" : "Сравнить";
        let jump = button.nextElementSibling;
        if (!jump?.matches(".compare-jump")) {
          jump = document.createElement("a");
          jump.className = "compare-jump text-link";
          jump.href = "#complex-compare";
          button.after(jump);
        }
        jump.hidden = !rows.length;
        jump.textContent = "К сравнению (" + rows.length + ")";
      });
      panel.hidden = !rows.length;
      action.hidden = !ready;
      panel.querySelector("p").textContent = ready ? "Выбрано " + rows.length + " из 3" : "Выберите ещё один или два комплекса";
      const list = panel.querySelector(".complex-list");
      list.replaceChildren();
      rows.forEach(item => {
        const card = document.createElement("article");
        const title = document.createElement("strong");
        title.textContent = item.title;
        card.append(title);
        Object.entries(item.facts).forEach(([key,value]) => {
          const line = document.createElement("div");
          const name = document.createElement("span");
          name.textContent = key;
          line.append(name, value && value !== "Уточняется" ? value : "Нет данных");
          card.append(line);
        });
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Убрать";
        remove.setAttribute("aria-label", "Убрать " + item.title);
        remove.onclick = () => { selected.delete(item.id); refresh(); focusPanel(); };
        card.append(remove);
        list.append(card);
      });
      if (!form) return;
      summary.hidden = !ready;
      summary.textContent = ready ? "Сравнить комплексы — " + rows.map(i => i.title).join(", ") : "";
      form.dataset.comparing = ready ? "yes" : "";
      form.dataset.sourceCta = ready ? action.textContent : original;
      form.querySelector("[type=submit]").textContent = ready ? "Запросить сравнение" : "Запросить подборку";
      form.querySelectorAll("[name=complexes]").forEach(node => node.remove());
      if (ready) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = "complexes";
        input.value = rows.map(i => i.title + " (" + i.id + ")").join(", ");
        form.querySelector("fieldset").append(input);
      }
      if (regionalLeadTerritory && !regionalLeadTerritory.manual) {
        const city = ready ? (new Set(rows.map(i => i.city)).size === 1 ? rows[0].city : "") : filters.elements.city.value;
        regionalLeadTerritory.value = form.elements.territory.value = city;
        writeLeadContext(readLeadContext());
      }
    }
    function focusPanel() { (panel.hidden ? buttons[0] : panel.querySelector("h3")).focus(); }
    clear.onclick = () => { selected.clear(); refresh(); focusPanel(); };
    buttons.forEach(button => button.addEventListener("click", () => {
      const id = button.dataset.complex;
      if (selected.has(id)) selected.delete(id);
      else if (selected.size < 3) selected.add(id);
      refresh();
    }));
    filters.addEventListener("change", refresh);
    filters.addEventListener("reset", () => setTimeout(refresh, 0));
    refresh();
  }

  initPumpTabs();
  initDistrictMap();
  initReviewWidgets();
  initGa4();
  initMetrika();
  initAnalyticsConsent();
  initThanks();
  initHeader();
  initDrawer();
  initNavigationMenus();
  initReveal();
  initLeadCommentOwnership();
  // Initial values come from this page and its active filters.
  initRequestBuilders();
  initHomeRequestBuilder();
  initLeadDisclosure();
  initShowcaseFilters();
  initInteractionTracking();
  initMortgage();
  initCatalogs();
  initLocationSearch();
  initProductCatalogs();
  initComplexComparison();
  initMobileContacts();
}());
