/**
 * Checkout asks, and the order page then opens the customer's UPI app once, so
 * they need not tap again. The button on that page stays for every other visit.
 */
const KEY = "fc-pay-now";

export function askToPayNow(token: string) {
  try {
    window.sessionStorage.setItem(KEY, token);
  } catch {
    // No storage: they press the button.
  }
}

/** A computer has no UPI app, so it is offered the QR code alone. */
export const onPhone = () => /Android|iPhone|iPad|iPod/i.test(window.navigator.userAgent);

/** True once for the order just placed, and only on a phone. */
export function takePayNow(token: string): boolean {
  try {
    if (window.sessionStorage.getItem(KEY) !== token) return false;
    window.sessionStorage.removeItem(KEY);
  } catch {
    return false;
  }
  return onPhone();
}
