/** Display NPR-style prices (UI helper; server remains source of truth for money). */
export function formatPrice(price: number): string {
  return `Rs ${price.toLocaleString("en-IN")}`;
}

export function numPrice(v: number | string): number {
  if (typeof v === "number") return v;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

export function getFinalPrice(product: {
  price: number | string;
  discount: number | string;
  discountType: "percentage" | "flat";
}): number {
  const price = numPrice(product.price);
  const discount = numPrice(product.discount);
  if (product.discountType === "percentage") {
    return Math.round(price * (1 - discount / 100));
  }
  return Math.max(0, price - discount);
}
