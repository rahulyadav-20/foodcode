/*
 * The admin panel's pictures: Microsoft Fluent Emoji, 3D style, MIT licence
 * (src/assets/icons/LICENSE). Kept here, so nothing is loaded from outside.
 */
import abacus from "@/assets/icons/abacus.png";
import bags from "@/assets/icons/bags.png";
import barChart from "@/assets/icons/bar-chart.png";
import bell from "@/assets/icons/bell.png";
import calendar from "@/assets/icons/calendar.png";
import card from "@/assets/icons/card.png";
import chair from "@/assets/icons/chair.png";
import chartUp from "@/assets/icons/chart-up.png";
import check from "@/assets/icons/check.png";
import clock from "@/assets/icons/clock.png";
import coin from "@/assets/icons/coin.png";
import cooking from "@/assets/icons/cooking.png";
import cross from "@/assets/icons/cross.png";
import dividers from "@/assets/icons/dividers.png";
import gear from "@/assets/icons/gear.png";
import globe from "@/assets/icons/globe.png";
import hourglass from "@/assets/icons/hourglass.png";
import house from "@/assets/icons/house.png";
import megaphone from "@/assets/icons/megaphone.png";
import mobile from "@/assets/icons/mobile.png";
import moneyBag from "@/assets/icons/money-bag.png";
import moneyWings from "@/assets/icons/money-wings.png";
import packageBox from "@/assets/icons/package.png";
import party from "@/assets/icons/party.png";
import people from "@/assets/icons/people.png";
import plate from "@/assets/icons/plate.png";
import pot from "@/assets/icons/pot.png";
import receipt from "@/assets/icons/receipt.png";
import scooter from "@/assets/icons/scooter.png";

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
  megaphone,
  mobile,
  moneyBag,
  moneyWings,
  packageBox,
  party,
  people,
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
  "/admin/menu": "plate",
  "/admin/categories": "dividers",
  "/admin/feasts": "party",
  "/admin/inventory": "packageBox",
  "/admin/reports": "barChart",
  "/admin/expenses": "moneyWings",
  "/admin/growth": "megaphone",
  "/admin/website": "globe",
  "/admin/tables": "chair",
  "/admin/settings": "gear",
  "/admin/attendance": "clock",
  "/admin/staff": "people",
};
