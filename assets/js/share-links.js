export function messengerShareLinks(url, text, separator = " ") {
  return {
    max: `https://max.ru/:share?text=${encodeURIComponent(`${text}${separator}${url}`)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
  };
}
