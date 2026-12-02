import { readFileSync } from "node:fs";

const revisionDate = "2 декабря 2026 г.";

export const legalPages = {
  "privacy.html": {
    h1: "Политика оператора в отношении обработки персональных данных",
    label: "Политика обработки данных",
    description: "Политика обработки персональных данных ИП Ворониной Марии Петровны для сайта офиса Домиан в Шахтах."
  },
  "personal-data-consent.html": {
    h1: "Согласие на обработку персональных данных",
    label: "Согласие на обработку данных",
    description: "Условия согласия на обработку персональных данных при отправке заявки на сайте офиса Домиан в Шахтах."
  },
  "cookies.html": {
    h1: "Политика использования файлов cookie и систем веб-аналитики",
    label: "Политика cookie",
    description: "Файлы cookie, хранилища браузера и выбор веб-аналитики на сайте офиса Домиан в Шахтах."
  },
  "offer.html": {
    h1: "Пользовательское соглашение",
    label: "Пользовательское соглашение",
    description: "Правила использования сайта офиса Домиан в Шахтах и условия предоставления справочной информации."
  },
  "details.html": {
    h1: "Реквизиты",
    label: "Реквизиты",
    description: "Юридические и банковские реквизиты ИП Ворониной Марии Петровны, офис Домиан в Шахтах."
  }
};

const escapeHtml = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export function legalLinks(ctx) {
  return Object.entries(legalPages).map(([path, page]) => `<a href="${ctx.href(path)}">${page.label}</a>`).join("");
}

export function formConsent(ctx) {
  return `<label class="consent"><input name="privacy_consent" type="checkbox" required><span>Я даю <a href="${ctx.href("personal-data-consent.html")}">согласие на обработку персональных данных</a>. <a href="${ctx.href("privacy.html")}">Политика обработки данных</a>.</span></label>`;
}

export function legalDocument(ctx, path) {
  const { site } = ctx;
  const analytics = [
    site.metrikaId && `Яндекс Метрика, счётчик ${site.metrikaId} (ООО «ЯНДЕКС»)`,
    site.ga4Id && `Google Analytics 4, идентификатор ${site.ga4Id}`
  ].filter(Boolean);
  const values = {
    origin: `${site.productionOrigin.replace(/\/$/u, "")}/`,
    fullName: site.legal.name.replace(/^ИП\s+/u, "Индивидуальный предприниматель "),
    shortName: site.legal.name,
    brand: site.displayName,
    inn: site.legal.inn,
    ogrnip: site.legal.ogrnip,
    address: site.address.replace(/\s+(\d+\S*)$/u, ", $1"),
    phone: site.phone.replace("-", " ").replace("-", " "),
    phoneHref: site.phoneHref,
    email: site.email,
    officeHours: site.officeHours?.label,
    account: site.bank.account,
    bankName: site.bank.name,
    correspondentAccount: site.bank.correspondentAccount,
    bic: site.bank.bic,
    revisionDate,
    analyticsSetup: analytics.length
      ? `Подключены следующие сервисы веб-аналитики: ${analytics.join(" и ")}. Они запускаются только после отдельного согласия посетителя.`
      : "Счётчики аналитики сейчас не подключены.",
    analyticsCookies: analytics.length
      ? "Аналитические cookie и идентификаторы могут использоваться для оценки посещаемости и взаимодействия с сайтом после отдельного согласия посетителя."
      : "Аналитические cookie на сайте сейчас не используются."
  };
  const fragment = readFileSync(new URL(`./legal/${path}`, import.meta.url), "utf8")
    .replace(/<!-- web3forms:start -->([\s\S]+?)<!-- web3forms:end -->/gu, (_match, content) => site.web3formsAccessKey ? content.trim() : "")
    .replace(/^ *\{\{web3FormsStatus\}\}$/gmu, site.web3formsAccessKey ? "" : "<p>Сервис отправки заявок сейчас не подключён.</p>")
    .replace(/\{\{(\w+)\}\}/gu, (_match, key) => {
      if (!Object.hasOwn(values, key)) throw new Error(`Unknown legal document placeholder: ${key}`);
      return escapeHtml(values[key]);
    })
    .replace(/href="\/([a-z-]+\.html)"/gu, (match, page) => Object.hasOwn(legalPages, page) ? `href="${ctx.href(page)}"` : match);
  const revision = path === "details.html" ? `Актуально на ${revisionDate}` : `Дата редакции: ${revisionDate} · Версия 1.0`;
  return { fragment, revision };
}
