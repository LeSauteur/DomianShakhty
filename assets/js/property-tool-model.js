export const collectionBuilderPath = "collection-builder.html";
export const collectionPath = "collection.html";
export const comparisonPath = "compare.html";
export const propertyToolPaths = [collectionBuilderPath, collectionPath, comparisonPath];

export const titleLimit = 80;
export const greetingLimit = 240;
export const collectionLimit = 12;
export const comparisonLimit = 4;
export const maximumShareUrlLength = 1900;

const collectionPrefix = "#s=";
const formatVersion = 1;
const idPattern = /^[a-z0-9-]+$/u;
const loneSurrogate = /[\uD800-\uDFFF]/u;

export function validId(id) {
  return typeof id === "string" && idPattern.test(id);
}

export function uniqueIds(ids, limit) {
  return Array.isArray(ids) ? [...new Set(ids.filter(validId))].slice(0, limit) : [];
}

function validCollection({ agentId, ids, title, greeting }) {
  return validId(agentId)
    && Array.isArray(ids) && ids.length > 0 && ids.length <= collectionLimit
    && ids.every(validId) && new Set(ids).size === ids.length
    && typeof title === "string" && title.trim().length > 0 && title.length <= titleLimit && !loneSurrogate.test(title)
    && typeof greeting === "string" && greeting.length <= greetingLimit && !loneSurrogate.test(greeting);
}

export function collectionUrl(pageUrl, collection) {
  if (!validCollection(collection)) throw new TypeError("Invalid collection");
  const { agentId, ids, title, greeting } = collection;
  const bytes = new TextEncoder().encode(JSON.stringify([formatVersion, agentId, ids, title, greeting]));
  const payload = btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
  const url = new URL(pageUrl);
  url.hash = collectionPrefix + payload;
  if (url.href.length > maximumShareUrlLength) throw new RangeError("Collection link is too long");
  return url.href;
}

export function readCollection(hash) {
  if (!hash.startsWith(collectionPrefix) || hash.length > maximumShareUrlLength) return null;
  const payload = hash.slice(collectionPrefix.length);
  if (!/^[A-Za-z0-9_-]+$/u.test(payload) || payload.length % 4 === 1) return null;
  try {
    const binary = atob(payload.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    const data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!Array.isArray(data) || data.length !== 5 || data[0] !== formatVersion) return null;
    const [, agentId, ids, title, greeting] = data;
    const collection = { agentId, ids, title, greeting };
    return validCollection(collection) ? collection : null;
  } catch {
    return null;
  }
}

export function readStorage(storage, key, fallback) {
  try {
    return JSON.parse(storage?.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}

export function browserStorage(name) {
  try {
    return window[name];
  } catch {
    return null;
  }
}

export function writeStorage(storage, key, value) {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
