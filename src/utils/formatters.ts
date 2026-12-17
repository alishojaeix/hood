const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function formatToman(amount: number, short = false): string {
  const formatted = amount.toLocaleString('en-US');
  const fa = toPersianDigits(formatted);
  return short ? `${fa} ت` : `${fa} تومان`;
}

export function formatMillions(amount: number): string {
  const m = (amount / 1_000_000).toFixed(1).replace(/\.0$/, '');
  return `${toPersianDigits(m)}M`;
}
