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
