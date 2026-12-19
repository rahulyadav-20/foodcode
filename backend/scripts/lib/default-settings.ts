/**
 * The starting settings. A null value is a detail the owner has not given yet.
 * Never fill one with a made-up UPI ID, GSTIN, FSSAI number or phone number.
 */
export const DEFAULT_SETTINGS = [
  { key: "restaurant_name", value: "FOOD CODE", is_public: true },
  // Shown on the website. The owner can change it under Admin, Website.
  { key: "seating_note", value: "We have one table, for 4 people.", is_public: true },
  // Given by the owner on 19 December 2026.
  {
    key: "address",
    value:
      "Shop No. 15, Siddhivinayak Park, Plot No.21, nr. Vegetable Market, Sector 8A, Airoli, Navi Mumbai, Maharashtra 400701",
    is_public: true,
  },
  { key: "phone", value: null, is_public: true },
  { key: "email", value: null, is_public: true },
  // Given by the owner on 19 December 2026, for WhatsApp orders and SMS alerts.
  { key: "whatsapp_number", value: "+918850819170", is_public: true },
  // From the old sample page. The owner still has to confirm these hours.
  { key: "opening_hours", value: { open: "12:00", close: "23:30" }, is_public: true },
  // The menu card says prices include taxes. The 5% rate (CGST and SGST) is
  // to be confirmed by the owner's accountant.
  { key: "gst", value: { rate_percent: 5, prices_include_gst: true }, is_public: true },
  { key: "gstin", value: null, is_public: true },
  { key: "fssai_number", value: null, is_public: true },
  { key: "upi_vpa", value: null, is_public: true },
  { key: "upi_payee_name", value: null, is_public: true },
  { key: "delivery", value: null, is_public: true },
  // The Stop delivery button.
  { key: "delivery_paused", value: false, is_public: true },
  { key: "printer_width_mm", value: null, is_public: false },
  { key: "ordering_paused", value: false, is_public: true },
  { key: "booking_minutes", value: 120, is_public: true },
  { key: "alert_numbers", value: ["+918850819170"] as string[], is_public: false },
  { key: "alerts_enabled", value: false, is_public: false },
] as const;
