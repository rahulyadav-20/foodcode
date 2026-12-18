/**
 * An Indian mobile number however it was typed, as +91XXXXXXXXXX, so the same
 * person is always written the same way. Null when it is not one.
 */
export function normalisePhone(input: string): string | null {
  const digits = input.replace(/[\s().-]/g, "");
  const match = /^(?:\+91|91(?=\d{10}$)|0)?([6-9]\d{9})$/.exec(digits);
  return match ? `+91${match[1]}` : null;
}
