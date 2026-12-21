(function () {
  "use strict";

  var config = window.DOMIAN_SITE_CONFIG || {};
  var allowedValues = {
    utm_source: ["yandex", "google", "telegram", "max", "agent", "office", "2gis", "yandex_maps", "chatgpt", "perplexity"],
    utm_medium: ["cpc", "organic", "social", "referral", "email", "share", "qr", "status"],
    utm_campaign: ["listing_promo", "office_profile"],
    utm_content: config.analyticsListingIds || []
  };
  var keys = Object.keys(allowedValues);

  function allows(key, value) {
    return Object.prototype.hasOwnProperty.call(allowedValues, key) && allowedValues[key].indexOf(value) !== -1;
  }

  function fromQuery(query) {
    var values = new URLSearchParams();
    keys.forEach(function (key) {
      var value = query.get(key);
      if (allows(key, value)) values.set(key, value);
    });
    return values;
  }

  var query = new URLSearchParams(window.location.search);
  var current = fromQuery(query);
  keys.forEach(function (key) {
    if (!query.has(key)) return;
    try {
      if (current.has(key)) window.sessionStorage.setItem("domian_" + key, current.get(key));
      else window.sessionStorage.removeItem("domian_" + key);
    } catch (_error) { /* optional */ }
  });

  function fromSession() {
    var values = new URLSearchParams();
    keys.forEach(function (key) {
      try {
        var value = window.sessionStorage.getItem("domian_" + key);
        if (allows(key, value)) values.set(key, value);
      } catch (_error) { /* optional */ }
    });
    return values;
  }

  window.domianAttribution = Object.freeze({ allows: allows, fromQuery: fromQuery, fromSession: fromSession });
}());
