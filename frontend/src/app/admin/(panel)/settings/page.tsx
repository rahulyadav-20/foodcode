import type { Metadata } from "next";
import { Fragment } from "react";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { CheckboxField, SelectField, TextField } from "@/components/admin/fields";
import { JumpBar } from "@/components/admin/jump-bar";
import { SettingsTabs } from "@/components/admin/settings-tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ratesFrom } from "@/lib/app-payout";
import { requirePermission } from "@/lib/auth/session";
import { areaText, deliveryFrom, hasArea } from "@/lib/delivery";
import { paiseToInput } from "@/lib/money";
import { APP_LABELS, type DeliveryApp } from "@/lib/orders/status";
import { formatClock } from "@/lib/orders/time";
import { upiFrom } from "@/lib/payments";
import { createClient } from "@/lib/supabase/server";
import { saveAlerts, saveAppRates, saveBills, saveDelivery, saveUpi } from "./actions";

export const metadata: Metadata = { title: "Settings" };

const STATUS = { queued: "Waiting", sent: "Sent", delivered: "Delivered", failed: "Failed" };

export default async function SettingsPage() {
  const staff = await requirePermission("manageWebsite");
  const supabase = await createClient();
  const [settings, messages] = await Promise.all([
    supabase.from("settings").select("key, value, updated_at"),
    supabase.from("notifications").select("*").order("id", { ascending: false }).limit(20),
  ]);
  if (settings.error || messages.error) throw new Error("The settings could not be read.");

  const value = (key: string) => settings.data.find((row) => row.key === key)?.value;
  const text = (key: string) => (typeof value(key) === "string" ? (value(key) as string) : "");
  // Forms start afresh from what was saved.
  const version = (...keys: string[]) =>
    settings.data.filter((row) => keys.includes(row.key)).map((row) => row.updated_at).join();
  const upi = upiFrom(settings.data);
  const gst = (value("gst") ?? {}) as { rate_percent?: number; prices_include_gst?: boolean };
  const delivery = deliveryFrom(value("delivery"));
  const rates = ratesFrom(value("app_rates"));
  /** 2600 hundredths of a percent is shown as 26. */
  const percent = (hundredths: number) => hundredths / 100;
  const numbers = Array.isArray(value("alert_numbers")) ? (value("alert_numbers") as string[]) : [];
  const owner = staff.role === "owner";
  const hasWhatsapp = Boolean(text("whatsapp_number"));

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Settings</h1>
      <SettingsTabs role={staff.role} current="/admin/settings" />
      <JumpBar
        label="Parts of Settings"
        parts={[
          ["set-upi", "UPI"],
          ["set-bills", "Bills"],
          ["set-delivery", "Delivery"],
          ["set-apps", "Apps"],
          ["set-alerts", "Alerts"],
        ]}
      />

      <Card id="set-upi" className="scroll-mt-32">
        <CardHeader>
          <CardTitle>Online payment (UPI)</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="font-semibold">{upi ? "Customers can pay by UPI." : "UPI payment is off: no UPI ID has been given."}</p>
          {owner ? (
            <ActionForm action={saveUpi} aria-label="UPI" className="grid gap-3 sm:grid-cols-2">
              <Fragment key={version("upi_vpa", "upi_payee_name")}>
                <TextField label="Business UPI ID" name="vpa" autoComplete="off" maxLength={80} defaultValue={text("upi_vpa")} hint="Check every letter: money goes here." />
                <TextField label="UPI account name" name="payee" maxLength={60} defaultValue={text("upi_payee_name")} />
              </Fragment>
              <SubmitButton className="justify-self-start">Save UPI</SubmitButton>
              <FormMessage className="sm:col-span-2" />
            </ActionForm>
          ) : (
            <p className="text-sm text-muted-foreground">Only the owner can change the UPI ID.</p>
          )}
        </CardContent>
      </Card>

      <Card id="set-bills" className="scroll-mt-32">
        <CardHeader>
          <CardTitle>Bills and GST</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={saveBills} aria-label="Bills" className="grid gap-3 sm:grid-cols-2">
            <Fragment key={version("gstin", "fssai_number", "gst", "printer_width_mm")}>
              <TextField label="GSTIN" name="gstin" maxLength={15} defaultValue={text("gstin")} hint="Leave empty if you do not have one." />
              <TextField label="FSSAI number" name="fssai" inputMode="numeric" maxLength={14} defaultValue={text("fssai_number")} />
              <TextField label="GST rate %" name="gstRate" inputMode="decimal" defaultValue={gst.rate_percent ?? 5} hint="Confirm with your accountant." />
              <SelectField label="Bill printer paper" name="printerWidth" defaultValue={String(value("printer_width_mm") ?? 80)}>
                <option value="80">80 mm</option>
                <option value="58">58 mm</option>
              </SelectField>
              <CheckboxField label="Menu prices include GST" name="gstIncluded" defaultChecked={gst.prices_include_gst !== false} />
            </Fragment>
            <SubmitButton className="justify-self-start sm:col-start-1">Save bill details</SubmitButton>
            <FormMessage className="sm:col-span-2" />
          </ActionForm>
          <p className="mt-2 text-sm text-muted-foreground">The address and phone on a bill come from Website.</p>
        </CardContent>
      </Card>

      <Card id="set-delivery" className="scroll-mt-32">
        <CardHeader>
          <CardTitle>Delivery</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="font-semibold">
            {hasArea(delivery)
              ? `We deliver ${areaText(delivery)}. Stop or start it from Overview or Orders.`
              : "Delivery is off. Enter where your restaurant is, or PIN codes, to turn it on."}
          </p>
          <ActionForm action={saveDelivery} aria-label="Delivery" className="grid gap-3 sm:grid-cols-3">
            <Fragment key={version("delivery")}>
              <TextField
                label="Restaurant location"
                name="location"
                className="sm:col-span-2"
                maxLength={60}
                defaultValue={delivery.shop ? `${delivery.shop.lat}, ${delivery.shop.lng}` : ""}
                hint="In Google Maps, press and hold your shop, then copy the two numbers."
              />
              <TextField label="Deliver within (km)" name="radius" inputMode="decimal" maxLength={4} defaultValue={delivery.radiusKm} />
              <TextField
                label="Also deliver to these PIN codes"
                name="pincodes"
                className="sm:col-span-3"
                maxLength={400}
                defaultValue={delivery.pincodes.join(", ")}
                hint="Separate with commas. An address is accepted if it is near enough or its PIN code is here."
              />
              <TextField label="Delivery charge in ₹" name="charge" inputMode="decimal" maxLength={9} defaultValue={paiseToInput(delivery.chargePaise)} />
              <TextField label="Smallest food total in ₹" name="minOrder" inputMode="decimal" maxLength={9} defaultValue={paiseToInput(delivery.minPaise)} />
              <fieldset className="flex flex-col sm:col-span-3">
                <legend className="text-sm font-semibold">How customers order delivery</legend>
                <CheckboxField label="“Place order” on the website (paid by UPI, or cash if allowed)" name="website" defaultChecked={delivery.website} />
                <CheckboxField label="“Order on WhatsApp” (the list opens in your WhatsApp chat)" name="whatsapp" defaultChecked={delivery.whatsapp} />
                <CheckboxField label="Also allow cash on delivery" name="cash" defaultChecked={delivery.cash} />
              </fieldset>
            </Fragment>
            <SubmitButton className="justify-self-start">Save delivery</SubmitButton>
            <FormMessage className="sm:col-span-3" />
          </ActionForm>
          {delivery.website && !upi && !delivery.cash ? (
            <p className="text-sm text-muted-foreground">
              The website button stays hidden until there is a UPI ID or cash on delivery.
            </p>
          ) : null}
          {delivery.whatsapp && !hasWhatsapp ? (
            <p className="text-sm font-semibold text-destructive">Add your WhatsApp number under Website first.</p>
          ) : null}
        </CardContent>
      </Card>

      <Card id="set-apps" className="scroll-mt-32">
        <CardHeader>
          <CardTitle>Delivery apps: what each one keeps</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Used to work out what you get from a Swiggy, Zomato or Toing order. Check them against your payout screens: an app
            can change its share. Leave the commission empty if you do not know an app’s rates.
          </p>
          <ActionForm action={saveAppRates} aria-label="Delivery app rates" className="flex flex-col gap-3">
            <Fragment key={version("app_rates")}>
              {(Object.keys(APP_LABELS) as DeliveryApp[]).map((app) => {
                const rate = rates.apps[app];
                return (
                  <fieldset key={app} className="grid gap-3 rounded-xl border p-3 sm:grid-cols-3">
                    <legend className="px-1 font-bold">{APP_LABELS[app]}</legend>
                    <TextField label={`${APP_LABELS[app]} commission %`} name={`${app}Commission`} inputMode="decimal" maxLength={6} defaultValue={rate ? percent(rate.commission) : ""} />
                    <SelectField label={`${APP_LABELS[app]} counts it on`} name={`${app}On`} defaultValue={rate?.on ?? "item"}>
                      <option value="item">Item total, without GST</option>
                      <option value="order">Order value, with GST</option>
                    </SelectField>
                    <TextField label={`${APP_LABELS[app]} payment fee %`} name={`${app}Fee`} inputMode="decimal" maxLength={6} defaultValue={rate ? percent(rate.paymentFee) : ""} />
                  </fieldset>
                );
              })}
              <div className="grid gap-3 sm:grid-cols-3">
                <TextField label="GST on food %" name="gst" inputMode="decimal" maxLength={6} defaultValue={percent(rates.gst)} hint="The app keeps this and pays it itself." />
                <TextField label="GST on their fees %" name="feeTax" inputMode="decimal" maxLength={6} defaultValue={percent(rates.feeTax)} />
                <TextField label="TDS %" name="tds" inputMode="decimal" maxLength={6} defaultValue={percent(rates.tds)} />
              </div>
            </Fragment>
            <SubmitButton className="self-start">Save app rates</SubmitButton>
            <FormMessage />
          </ActionForm>
        </CardContent>
      </Card>

      <Card id="set-alerts" className="scroll-mt-32">
        <CardHeader>
          <CardTitle>SMS and email alerts</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="rounded-lg bg-accent/30 p-2 text-sm font-semibold">
            Test mode: messages are only written down here. Nothing is sent until an SMS or email service is connected.
          </p>
          <ActionForm action={saveAlerts} aria-label="Alerts" className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
            <Fragment key={version("alerts_enabled", "alert_numbers")}>
              <TextField label="Alert numbers" name="numbers" maxLength={100} defaultValue={numbers.join(", ")} />
              <CheckboxField label="Write alerts" name="enabled" defaultChecked={value("alerts_enabled") === true} />
            </Fragment>
            <SubmitButton>Save alerts</SubmitButton>
            <FormMessage className="sm:col-span-3" />
          </ActionForm>
          {messages.data.length === 0 ? (
            <p className="text-muted-foreground">No messages yet.</p>
          ) : (
            <ul aria-label="Recent messages" className="divide-y rounded-xl border text-sm">
              {messages.data.map((message) => (
                <li key={message.id} className="p-2">
                  <p className="font-semibold">
                    {message.channel === "sms" ? "SMS" : "Email"} to {message.recipient} ·{" "}
                    {message.status === "sent" && message.test_mode ? "Test only, not sent" : STATUS[message.status]} ·{" "}
                    {formatClock(message.created_at)}
                  </p>
                  <p className="break-words">{message.body}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
