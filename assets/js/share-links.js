export function messengerShareLinks(url, title) {
  return {
    max: `https://max.ru/:share?text=${encodeURIComponent(`${title} ${url}`)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`
  };
}
