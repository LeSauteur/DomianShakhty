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
    var digits = raw.replace(/\D/gu, "");
    if (digits.length === 10) return "+7" + digits;
    if (digits.length === 11 && digits.charAt(0) === "8") return "+7" + digits.slice(1);
    if (digits.length === 11 && digits.charAt(0) === "7") return "+" + digits;
    if (raw.charAt(0) === "+" && digits.length >= 10 && digits.length <= 15) return "+" + digits;
    return "";
  }

  function track(name, params) {
    if (typeof window.domianTrack === "function") window.domianTrack(name, params || {});
  }

  function formContext(form, interaction) {
    var type = form.hasAttribute("data-viewing-form") ? "viewing" : form.hasAttribute("data-catalog-alert") ? "catalog_alert" : form.hasAttribute("data-home-request-builder") ? "home_selection" : "lead";
    var values = { page_type: document.body.dataset.pageType || "", form_type: type };
    if (interaction) values.interaction = interaction;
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
      if (phone) error(phone, "Укажите номер из 10 или 11 цифр.");
      first = first || phone;
    }
    if (!goal || !goal.value) {
      if (goal) error(goal, "Выберите цель обращения.");
      first = first || goal;
    }
    if ((!compact || form.hasAttribute("data-home-request-builder")) && (!propertyType || !propertyType.value)) {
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

  function leadContext() {
    try {
      var parsed = JSON.parse(window.sessionStorage.getItem("domian_lead_context") || "{}");
      if (!parsed || typeof parsed !== "object") return {};
      if (parsed.captured_at && Date.now() - Number(parsed.captured_at) > 30 * 60 * 1000) return {};
      return parsed;
    } catch (_error) {
      return {};
    }
  }

  function hidden(form, name, value) {
    var node = form.querySelector('input[type="hidden"][name="' + name + '"]');
    if (!node) {
      node = document.createElement("input");
      node.type = "hidden";
      node.name = name;
      form.appendChild(node);
    }
    node.value = text(value);
  }

  function buildPayload(form) {
    if (form.hasAttribute("data-viewing-form") && form.elements.message) {
      var date = form.elements.viewing_date.value;
      var time = form.elements.viewing_time.value;
      var message = form.elements.message;
      var previous = message.dataset.viewingComment || "";
      if (previous) message.value = message.value.replace(previous, "").trim();
      var comment = "Просмотр: " + date + ", время: " + time + ".";
      message.value = (message.value.trim() + "\n" + comment).trim();
      message.dataset.viewingComment = comment;
    }
    if (form.hasAttribute("data-catalog-alert") && form.elements.message) {
      var type = form.elements.property_type;
      var district = form.elements.territory;
      var budget = form.elements.notify_budget;
      var message = form.elements.message;
      var previous = message.dataset.notifyComment || "";
      if (previous) message.value = message.value.replace(previous, "").trim();
      var criteria = "Сообщите, когда появится. Тип: " + type.options[type.selectedIndex].text + "; район: " + (district.value || "любой") + "; бюджет до: " + (budget.value ? Number(budget.value).toLocaleString("ru-RU") + " ₽" : "обсудить") + ".";
      message.value = (message.value.trim() + "\n" + criteria).trim();
      message.dataset.notifyComment = criteria;
    }
    var context = leadContext();
    hidden(form, "access_key", config.web3formsAccessKey || "");
    hidden(form, "subject", "Новая заявка: Домиан · Шахты на Маяковского");
    hidden(form, "from_name", "Домиан · Шахты на Маяковского — сайт");
    hidden(form, "page_title", document.title);
    hidden(form, "lead_type", form.elements.service ? form.elements.service.value : "service");
    hidden(form, "lead_goal", form.elements.goal ? form.elements.goal.value : "");
    hidden(form, "property_type_context", form.elements.property_type ? form.elements.property_type.value : "");
    hidden(form, "market_context", form.elements.market ? form.elements.market.value : "");
    hidden(form, "territory_context", form.elements.territory ? form.elements.territory.value : "");
    hidden(form, "origin_page", form.getAttribute("data-origin-page") || window.location.pathname);
    var ownContext = form.hasAttribute("data-viewing-form") || form.hasAttribute("data-catalog-alert");
    hidden(form, "source_cta", (ownContext ? "" : context.source_cta) || form.getAttribute("data-source-cta") || "form");
    if (context.criteria && !ownContext) hidden(form, "lead_context", context.criteria);
    var payload = new FormData(form);
    payload.set("page_url", window.location.origin + window.location.pathname);
    var referrer = referrerOrigin();
    if (referrer) payload.set("referrer", referrer);
    if (window.domianAttribution) {
      window.domianAttribution.fromSession().forEach(function (value, key) { payload.set(key, value); });
    }
    return payload;
  }

  function providerError(category) {
    if (category === "config" && document.body.dataset.pageType === "listing") return "Форма пока не подключена. Свяжитесь с администратором через кнопку «Показать телефон».";
    var messages = {
      config: "Форма пока не подключена. Позвоните по номеру " + (config.phoneLabel || "офиса") + " или напишите на " + (config.email || "email офиса") + ".",
      offline: "Нет подключения к интернету. Данные остались в полях — используйте телефон или email.",
      timeout: "Сервис не ответил вовремя. Статус отправки неизвестен; чтобы избежать повтора, свяжитесь с офисом напрямую. Данные остались в полях.",
      rejected: "Сервис не подтвердил отправку. Данные остались в полях — свяжитесь с офисом напрямую.",
      network: "Не удалось подтвердить отправку. Данные остались в полях; прежде чем повторять, свяжитесь с офисом напрямую."
    };
    return messages[category] || messages.network;
  }

  function submit(form, state) {
    if (state.busy || state.completed) return;
    if (!validate(form)) { track("lead_form_error", formContext(form, "validation")); return; }
    track("lead_form_submit_attempt", formContext(form));
    if (!text(config.web3formsAccessKey) || !text(endpoint)) {
      status(form, providerError("config"), "error");
      track("lead_form_error", formContext(form, "config"));
      return;
    }
    if (window.navigator && window.navigator.onLine === false) {
      status(form, providerError("offline"), "error");
      track("lead_form_error", formContext(form, "offline"));
      return;
    }
    var payload = buildPayload(form);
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
          window.sessionStorage.setItem("domian_form_success", String(Date.now()));
        } catch (_error) { /* optional */ }
        window.location.assign(config.redirectUrl || "/thanks.html");
      })
      .catch(function (reason) {
        var category = didTimeout || reason.name === "AbortError" ? "timeout" : (reason.message === "rejected" ? "rejected" : "network");
        status(form, providerError(category), "error");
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
    var button = form.querySelector('button[type="submit"]');
    var state = { busy: false, button: button, label: button ? button.textContent : "Отправить" };
    if (!button) return;
    var requiredNote = document.createElement("p");
    requiredNote.className = "form-note";
    requiredNote.textContent = form.hasAttribute("data-home-request-builder") ? "Обязательные поля: тип недвижимости, телефон и согласие." : form.hasAttribute("data-lead-compact") ? "Обязательные поля: телефон и согласие." : "Обязательные поля: имя, телефон, цель обращения, тип недвижимости и согласие.";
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
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (form.elements.botcheck && form.elements.botcheck.checked) return;
      submit(form, state);
    });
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
  }

  window.domianLeadForm = Object.freeze({ normalizePhone: normalizePhone });
  Array.prototype.forEach.call(document.querySelectorAll("form[data-lead-form]"), initForm);
}());
