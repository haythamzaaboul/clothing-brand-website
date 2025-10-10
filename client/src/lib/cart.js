const CANDIDATE_KEYS = ["cart", "cartItems", "shop_cart"];

function readRaw() {
  for (const k of CANDIDATE_KEYS) {
    try {
      const v = localStorage.getItem(k);
      if (v) return { key: k, value: JSON.parse(v) };
    } catch {return "erreur"}
  }
  return { key: "cart", value: [] };
}

export function getCart() {
  const { value } = readRaw();
  const arr = Array.isArray(value) ? value : value?.items || [];
  return Array.isArray(arr) ? arr : [];
}

export function clearCart() {
  const { key } = readRaw();
  localStorage.setItem(key, JSON.stringify([]));
}