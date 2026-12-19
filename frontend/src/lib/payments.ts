/** A UPI payment request for one exact amount. Any UPI app can read it. */
export function upiLink(payment: { vpa: string; name: string; paise: number; orderNo: number }): string {
  const value = encodeURIComponent;
  return `upi://pay?pa=${value(payment.vpa)}&pn=${value(payment.name)}&am=${value((payment.paise / 100).toFixed(2))}&cu=INR&tn=${value(`Order ${payment.orderNo}`)}`;
}

export type Upi = { vpa: string; name: string };

/** Null until the owner has given both details; online payment stays off. */
export function upiFrom(rows: { key: string; value: unknown }[]): Upi | null {
  const text = (key: string) => {
    const value = rows.find((row) => row.key === key)?.value;
    return typeof value === "string" ? value.trim() : "";
  };
  const [vpa, name] = [text("upi_vpa"), text("upi_payee_name")];
  return vpa && name ? { vpa, name } : null;
}

export type PayMethod = "cash" | "upi";
export const PAY_LABELS: Record<PayMethod, string> = { cash: "Cash", upi: "UPI" };

/** How long a UPI order may wait before staff are reminded to check it. */
export const PAYMENT_REMINDER_MINUTES = 15;
