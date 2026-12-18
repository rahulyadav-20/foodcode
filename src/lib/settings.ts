/**
 * The starting settings. A null value is a detail the owner has not given yet.
 * Never fill one with a made-up UPI ID, GSTIN, FSSAI number or phone number.
 */
export const DEFAULT_SETTINGS = [
  { key: "restaurant_name", value: "FOODCODE Kitchen & Bar", is_public: true },
  { key: "address", value: null, is_public: true },
  { key: "phone", value: null, is_public: true },
  { key: "email", value: null, is_public: true },
  { key: "whatsapp_number", value: null, is_public: true },
  // From the original page. The owner still has to confirm these hours.
  { key: "opening_hours", value: { open: "12:00", close: "23:30" }, is_public: true },
  // 5% shown as CGST and SGST. To be confirmed by the owner's accountant.
  { key: "gst", value: { rate_percent: 5, prices_include_gst: false }, is_public: true },
  { key: "gstin", value: null, is_public: true },
  { key: "fssai_number", value: null, is_public: true },
  { key: "upi_vpa", value: null, is_public: true },
  { key: "upi_payee_name", value: null, is_public: true },
  { key: "delivery", value: null, is_public: true },
  { key: "printer_width_mm", value: null, is_public: false },
  { key: "ordering_paused", value: false, is_public: true },
  { key: "alert_numbers", value: null, is_public: false },
  { key: "alerts_enabled", value: false, is_public: false },
] as const;

/** Details from Part C that must come from the owner. */
export const BUSINESS_DETAILS = [
  { key: "whatsapp_number", label: "WhatsApp order number" },
  { key: "alert_numbers", label: "SMS alert numbers" },
  { key: "upi_vpa", label: "Business UPI ID" },
  { key: "upi_payee_name", label: "UPI account name" },
  { key: "address", label: "Address" },
  { key: "phone", label: "Phone number" },
  { key: "email", label: "Email address" },
  { key: "delivery", label: "Delivery area and charge" },
  { key: "gstin", label: "GSTIN" },
  { key: "fssai_number", label: "FSSAI number" },
  { key: "printer_width_mm", label: "Bill printer size (58 or 80 mm)" },
] as const;
