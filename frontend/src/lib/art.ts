/*
 * The website's icons: our own 3D pictures, drawn by the code in frontend/art
 * (run "node art/render.mjs icons" to make them again).
 */
import abacus from "@/assets/icons/abacus.webp";
import bags from "@/assets/icons/bags.webp";
import barChart from "@/assets/icons/barChart.webp";
import bell from "@/assets/icons/bell.webp";
import calendar from "@/assets/icons/calendar.webp";
import card from "@/assets/icons/card.webp";
import chair from "@/assets/icons/chair.webp";
import chartUp from "@/assets/icons/chartUp.webp";
import check from "@/assets/icons/check.webp";
import clock from "@/assets/icons/clock.webp";
import coin from "@/assets/icons/coin.webp";
import cooking from "@/assets/icons/cooking.webp";
import cross from "@/assets/icons/cross.webp";
import dividers from "@/assets/icons/dividers.webp";
import gear from "@/assets/icons/gear.webp";
import globe from "@/assets/icons/globe.webp";
import hourglass from "@/assets/icons/hourglass.webp";
import house from "@/assets/icons/house.webp";
import mail from "@/assets/icons/mail.webp";
import megaphone from "@/assets/icons/megaphone.webp";
import mobile from "@/assets/icons/mobile.webp";
import moneyBag from "@/assets/icons/moneyBag.webp";
import moneyWings from "@/assets/icons/moneyWings.webp";
import packageBox from "@/assets/icons/packageBox.webp";
import party from "@/assets/icons/party.webp";
import people from "@/assets/icons/people.webp";
import pin from "@/assets/icons/pin.webp";
import plate from "@/assets/icons/plate.webp";
import pot from "@/assets/icons/pot.webp";
import receipt from "@/assets/icons/receipt.webp";
import scooter from "@/assets/icons/scooter.webp";

export const ART = {
  abacus,
  bags,
  barChart,
  bell,
  calendar,
  card,
  chair,
  chartUp,
  check,
  clock,
  coin,
  cooking,
  cross,
  dividers,
  gear,
  globe,
  hourglass,
  house,
  mail,
  megaphone,
  mobile,
  moneyBag,
  moneyWings,
  packageBox,
  party,
  people,
  pin,
  plate,
  pot,
  receipt,
  scooter,
};

export type Art = keyof typeof ART;

/** The picture of each screen in the menu. */
export const SCREEN_ART: Record<string, Art> = {
  "/admin": "house",
  "/admin/orders": "receipt",
  "/admin/pos": "card",
  "/admin/kitchen": "cooking",
  "/admin/deliveries": "scooter",
  "/admin/bookings": "calendar",
  "/admin/customers": "mobile",
  "/admin/data": "abacus",
  "/admin/closing": "moneyBag",
  "/admin/printer": "receipt",
  "/admin/menu": "plate",
  "/admin/categories": "dividers",
  "/admin/feasts": "party",
  "/admin/inventory": "packageBox",
  "/admin/reports": "barChart",
  "/admin/expenses": "moneyWings",
  "/admin/growth": "megaphone",
  "/admin/google": "pin",
  "/admin/website": "globe",
  "/admin/tables": "chair",
  "/admin/settings": "gear",
  "/admin/attendance": "clock",
  "/admin/staff": "people",
};
