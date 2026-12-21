(function () {
  "use strict";

  var config = window.DOMIAN_SITE_CONFIG || {};
  var endpoint = config.endpoint || "";
  var timeoutMs = Number(config.requestTimeoutMs) || 12000;

  function text(value) {
    return value == null ? "" : String(value).replace(/\s+/gu, " ").trim();
  }

  function normalizePhone(value) {
    var raw = text(value);
    if (!/^\+?[0-9 ().‐‑-]+$/u.test(raw)) return "";
    var digits = raw.replace(/\D/gu, "");
    if (raw.charAt(0) === "+") {
      if (digits.charAt(0) === "7") return digits.length === 11 ? "+" + digits : "";
      return /^[1-9]\d{9,14}$/u.test(digits) ? "+" + digits : "";
    }
    if (digits.length === 10) return "+7" + digits;
    if (digits.length === 11 && digits.charAt(0) === "8") return "+7" + digits.slice(1);
    if (digits.length === 11 && digits.charAt(0) === "7") return "+" + digits;
    return "";
  }

  function track(name, params) {
    if (typeof window.domianTrack === "function") window.domianTrack(name, params || {});
  }

  function formContext(form, interaction) {
    var type = form.hasAttribute("data-viewing-form") ? "viewing" : form.hasAttribute("data-catalog-alert") ? "catalog_alert" : form.hasAttribute("data-home-request-builder") ? "home_selection" : "lead";
    var values = { page_type: document.body.dataset.pageType || "", form_type: type };
    var source = form.dataset.sourceCta;
    values.lead_goal = form.elements.goal?.value || (type === "viewing" || type === "home_selection" ? "buy" : "");
    values.source_cta = source === "hero_district_map" ? "map" : source === "listing_similar" ? "similar" :
      source === "move" ? "move" : type === "home_selection" ? "selection" : type === "catalog_alert" ? "catalog" :
      type === "viewing" ? "viewing" : values.lead_goal === "sell" ? "seller" : values.lead_goal === "valuation" ? "estimate" : "form";
    if (interaction) values.interaction = interaction;
    if (form.dataset.sourceCta === "hero_district_map") {
      values.placement = "hero_district_map";
      if (form.dataset.mapComplexSlug) values.object_id = form.dataset.mapComplexSlug;
    }
    return values;
  }

  function status(form, message, kind) {
    var node = form.querySelector("[data-form-status]");
    if (!node) return;
    node.textContent = message || "";
    node.className = "form-status" + (kind ? " form-status--" + kind : "");
    node.hidden = !message;
  }

  function clearError(field) {
    var error = field.parentElement ? field.parentElement.querySelector(".form-field-error") : null;
    field.classList.remove("is-invalid");
    field.removeAttribute("aria-invalid");
    if (error) error.remove();
  }

  function error(field, message) {
    var node = document.createElement("span");
    clearError(field);
    field.classList.add("is-invalid");
    field.setAttribute("aria-invalid", "true");
    node.className = "form-field-error";
    node.textContent = message;
    field.parentElement.appendChild(node);
  }

  function validate(form) {
    var compact = form.hasAttribute("data-lead-compact");
    var name = form.elements.name;
    var phone = form.elements.phone;
    var goal = form.elements.goal;
    var propertyType = form.elements.requestType || form.elements.property_type;
    var consent = form.elements.privacy_consent;
    var first = null;
    [name, phone, goal, propertyType, consent].forEach(function (field) { if (field) clearError(field); });
    status(form, "", "");
    if (!compact && (!name || text(name.value).length < 2)) {
      if (name) error(name, "Укажите имя — минимум 2 символа.");
      first = first || name;
    }
    var normalized = phone ? normalizePhone(phone.value) : "";
    if (!normalized) {
      if (phone) error(phone, "Введите российский номер из 10 или 11 цифр либо международный с «+» и кодом страны.");
      first = first || phone;
    }
    if (!compact && (!goal || !goal.value)) {
      if (goal) error(goal, "Выберите цель обращения.");
      first = first || goal;
    }
    if (!compact && (!propertyType || !propertyType.value)) {
      if (propertyType) error(propertyType, "Выберите тип недвижимости.");
      first = first || propertyType;
    }
    var budget = form.elements.notify_budget;
    if (budget && budget.value && !budget.checkValidity()) {
      error(budget, "Укажите бюджет больше нуля."); first = first || budget;
    }
    if (!consent || !consent.checked) {
      if (consent) error(consent, "Нужно подтвердить согласие.");
      first = first || consent;
    }
    if (first) {
      status(form, "Проверьте отмеченные поля.", "error");
      if (first.closest("details")) first.closest("details").open = true;
      first.focus();
      return false;
    }
    if (name) name.value = text(name.value);
    phone.value = normalized;
    return true;
  }

  function referrerOrigin() {
    if (!document.referrer) return "";
    try {
      var source = new URL(document.referrer);
      if ((source.protocol === "https:" || source.protocol === "http:") && !source.username && !source.password) {
        return source.origin;
      }
    } catch (_error) { /* invalid referrer */ }
    return "";
  }

  function hidden(fields, name, value) {
    var node = fields.querySelector('input[type="hidden"][name="' + name + '"]');
    if (!node) {
      node = document.createElement("input");
      node.type = "hidden";
      node.name = name;
      fields.appendChild(node);
    }
    node.value = text(value);
  }

  function buildPayload(form, fields) {
    var comment;
    if (form.hasAttribute("data-viewing-form") && form.elements.message) {
      var date = form.elements.viewing_date.value;
      var time = form.elements.viewing_time.value;
      comment = form.elements.listing_request?.value === "similar" ? "Нужны похожие варианты." : ["Запрос просмотра", date, time].filter(Boolean).join(" · ");
    }
    if (form.hasAttribute("data-catalog-alert") && form.elements.message) {
      var type = form.elements.property_type;
      var district = form.elements.territory;
      var budget = form.elements.notify_budget;
      comment = (form.elements.service.value === "catalog_notify" ? "Сообщите, когда появится. " : "") + "Тип: " + (type.value ? type.options[type.selectedIndex].text : "обсудить") + "; территория: " + (district.value || "обсудить") + "; бюджет до: " + (budget.value ? Number(budget.value).toLocaleString("ru-RU") + " ₽" : "обсудить") + ".";
    }
    hidden(fields, "access_key", config.web3formsAccessKey);
    hidden(fields, "subject", "Новая заявка: Домиан · Шахты на Маяковского");
    hidden(fields, "from_name", "Домиан · Шахты на Маяковского — сайт");
    hidden(fields, "page_title", document.title);
    hidden(fields, "lead_type", form.elements.service ? form.elements.service.value : "service");
    hidden(fields, "lead_goal", form.elements.goal ? form.elements.goal.value : "");
    hidden(fields, "property_type_context", form.elements.property_type ? form.elements.property_type.value : "");
    hidden(fields, "market_context", form.elements.market && !form.elements.market.disabled ? form.elements.market.value : "");
    hidden(fields, "territory_context", form.elements.territory ? form.elements.territory.value : "");
    hidden(fields, "origin_page", form.getAttribute("data-origin-page") || window.location.pathname);
    hidden(fields, "source_cta", form.dataset.sourceCta || "form");
    var payload = new FormData(form);
    if (!payload.has("market")) payload.set("market", "");
    if (!payload.get("viewing_date")) payload.delete("viewing_date");
    if (!payload.get("viewing_time")) payload.delete("viewing_time");
    const situations = Array.from(document.querySelectorAll(".seller-case input:checked"), input => input.value);
    if (situations.length) payload.set("seller_situation", situations.join(", "));
    if (comment) payload.set("message", ((payload.get("message") || "").trim() + "\n" + comment).trim());
    payload.set("page_url", window.location.origin + window.location.pathname);
    var referrer = referrerOrigin();
    if (referrer) payload.set("referrer", referrer);
    if (window.domianAttribution) {
      window.domianAttribution.fromSession().forEach(function (value, key) { payload.set(key, value); });
    }
    return payload;
  }

  function providerError(category) {
    var messages = {
      offline: "Нет подключения к интернету. Данные остались в полях — используйте телефон или email.",
      timeout: "Сервис не ответил вовремя. Статус отправки неизвестен; чтобы избежать повтора, свяжитесь с офисом напрямую. Данные остались в полях.",
      rejected: "Сервис не подтвердил отправку. Данные остались в полях — свяжитесь с офисом напрямую.",
      network: "Не удалось подтвердить отправку. Данные остались в полях; прежде чем повторять, свяжитесь с офисом напрямую."
    };
    return messages[category] || messages.network;
  }

  function submit(form, state) {
    if (state.fields.disabled || state.busy || state.completed) return;
    if (!validate(form)) { track("lead_form_error", formContext(form, "validation")); return; }
    state.label = state.button.textContent;
    if (window.navigator && window.navigator.onLine === false) {
      status(form, providerError("offline"), "error");
      track("lead_form_error", formContext(form, "offline"));
      return;
    }
    track("lead_form_submit_attempt", formContext(form));
    var payload = buildPayload(form, state.fields);
    // Retry the same submission with the same reference. Keep fields in memory only.
    var snapshot = JSON.stringify(Array.from(payload.entries()));
    if (state.snapshot !== snapshot) {
      state.snapshot = snapshot;
      state.code = "SH-" + Array.from(crypto.getRandomValues(new Uint8Array(6)), function (n) {
        return n.toString(16).padStart(2, "0");
      }).join("").toUpperCase();
    }
    var reference = " Код обращения " + state.code;
    payload.set("request_code", state.code);
    var controller = new AbortController();
    var didTimeout = false;
    var timer = window.setTimeout(function () { didTimeout = true; controller.abort(); }, timeoutMs);
    state.busy = true;
    state.button.disabled = true;
    state.button.textContent = "Отправка…";
    form.setAttribute("aria-busy", "true");
    status(form, "Отправляем заявку…", "");
    fetch(endpoint, { method: "POST", body: payload, referrerPolicy: "no-referrer", headers: { Accept: "application/json" }, signal: controller.signal })
      .then(function (response) { return response.text().then(function (body) { return { response: response, body: body }; }); })
      .then(function (result) {
        var data;
        try { data = JSON.parse(result.body); } catch (_error) { data = null; }
        if (!result.response.ok || !data || data.success !== true) throw new Error("rejected");
        state.completed = true;
        track("lead_form_success", formContext(form));
        try {
          window.sessionStorage.removeItem("domian_lead_context");
          window.sessionStorage.setItem("domian_request_code", state.code);
          window.sessionStorage.setItem("domian_form_success", String(Date.now()));
        } catch (_error) {
          status(form, "Сервис принял заявку. Если вопрос срочный, позвоните в офис." + reference, "success");
          form.querySelector("[data-lead-fallback]").hidden = false;
          return;
        }
        window.location.assign(config.redirectUrl || "/thanks.html");
      })
      .catch(function (reason) {
        var category = didTimeout || reason.name === "AbortError" ? "timeout" : (reason.message === "rejected" ? "rejected" : "network");
        status(form, providerError(category) + reference, "error");
        form.querySelector("[data-lead-fallback]").hidden = false;
        track("lead_form_error", formContext(form, category));
      })
      .finally(function () {
        window.clearTimeout(timer);
        state.busy = false;
        state.button.disabled = state.completed;
        state.button.textContent = state.completed ? "Отправлено" : state.label;
        form.removeAttribute("aria-busy");
      });
  }

  function initForm(form) {
    var fields = form.querySelector("fieldset[data-lead-fields]");
    var fallback = form.querySelector("[data-lead-fallback]");
    var button = fields && fields.querySelector('button[type="submit"]');
    if (!fields || !button || !fallback) return;
    var state = { busy: false, fields: fields, button: button, label: button.textContent };
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (form.elements.botcheck && form.elements.botcheck.checked) return;
      submit(form, state);
    });
    if (!text(config.web3formsAccessKey) || endpoint !== "https://api.web3forms.com/submit" ||
        typeof window.fetch !== "function" || typeof window.FormData !== "function" ||
        typeof window.AbortController !== "function") return;
    if (form.hasAttribute("data-home-request-builder") && !form.hasAttribute("data-home-request-ready")) return;
    if (form.hasAttribute("data-viewing-form") && !form.hasAttribute("data-viewing-ready")) return;
    var requiredNote = document.createElement("p");
    requiredNote.className = "form-note";
    requiredNote.textContent = form.hasAttribute("data-lead-compact") ? "Обязательные поля: телефон и согласие." : "Обязательные поля: имя, телефон, цель обращения, тип недвижимости и согласие.";
    button.parentNode.insertBefore(requiredNote, button);
    var opened = false;
    var viewed = false;
    function markOpen() {
      if (opened) return;
      opened = true;
      track("lead_form_start", formContext(form));
    }
    form.addEventListener("focusin", markOpen);
    form.addEventListener("input", function (event) { markOpen(); if (event.target.name) clearError(event.target); });
    form.addEventListener("change", function (event) { if (event.target.name) clearError(event.target); });
    if ("IntersectionObserver" in window) {
      var observer = new IntersectionObserver(function (entries) {
        if (viewed || !entries.some(function (entry) { return entry.isIntersecting; })) return;
        viewed = true;
        track("lead_form_view", { page_type: document.body.dataset.pageType || "" });
        observer.disconnect();
      }, { threshold: 0.2 });
      observer.observe(form);
    } else {
      track("lead_form_view", { page_type: document.body.dataset.pageType || "" });
    }
    fields.disabled = false;
    fallback.hidden = true;
  }

  window.domianLeadForm = Object.freeze({ normalizePhone: normalizePhone });
  Array.prototype.forEach.call(document.querySelectorAll("form[data-lead-form]"), initForm);
}());
