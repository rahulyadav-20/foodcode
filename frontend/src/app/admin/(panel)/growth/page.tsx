import type { Metadata } from "next";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { CheckboxField, SelectField, TextField } from "@/components/admin/fields";
import { GROWTH_LINKS, SubNav } from "@/components/admin/sub-nav";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { discountFrom } from "@/lib/discount";
import { formatPaise, paiseToInput } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { addCoupon, saveDiscount, saveLoyalty, setCouponActive } from "./actions";

export const metadata: Metadata = { title: "Discounts" };

export default async function GrowthPage() {
  await requirePermission("manageGrowth");
  const supabase = await createClient();
  const [coupons, loyalty, saved] = await Promise.all([
    supabase.from("coupons").select("*").order("is_active", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("settings").select("value").eq("key", "loyalty").maybeSingle(),
    supabase.from("settings").select("value").eq("key", "discount").maybeSingle(),
  ]);
  if (coupons.error || saved.error) throw new Error("Coupons could not be read.");
  const discount = discountFrom(saved.data?.value);
  const amount = (paise: number) => (paise ? paiseToInput(paise) : "");
  const points = (loyalty.data?.value ?? {}) as { enabled?: boolean; points_per_100?: number; paise_per_point?: number; min_points?: number };

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Discount, coupons and points</h1>
      <SubNav label="Growth" links={GROWTH_LINKS} current="/admin/growth" />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Discount {discount.enabled ? <Badge>On</Badge> : <Badge variant="outline">Off</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={saveDiscount} aria-label="Discount" className="grid gap-3 sm:grid-cols-3">
            {/* Keyed here, not on the form, so the "saved" message stays. */}
            <div key={JSON.stringify(discount)} className="contents">
              <div className="sm:col-span-3">
                <CheckboxField label="Discount is on" name="enabled" defaultChecked={discount.enabled} />
              </div>
              <TextField label="Percent off food" name="percent" type="number" min={0} max={90} defaultValue={discount.percent} />
              <TextField
                label="Most taken off in ₹"
                name="maxOff"
                inputMode="decimal"
                maxLength={9}
                defaultValue={amount(discount.maxPaise)}
                hint="The discount cap. Empty means no limit."
              />
              <TextField
                label="Only on bills of at least ₹"
                name="minOrder"
                inputMode="decimal"
                maxLength={9}
                defaultValue={amount(discount.minPaise)}
                hint="Empty means every bill."
              />
            </div>
            <p className="text-sm text-muted-foreground sm:col-span-3">
              While it is on, the home page and the menu show it, and it comes off website, WhatsApp and counter bills by itself. It is not taken off
              Swiggy or Zomato orders, or off the delivery charge.
            </p>
            <FormMessage className="sm:col-span-3" />
            <SubmitButton className="justify-self-start">Save discount</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <h2 className="font-heading text-xl font-extrabold">Coupon codes</h2>
      <p className="text-sm text-muted-foreground">
        Customers type the code at checkout, and staff can type it at the counter. A bill gets one discount: the code or the discount above,
        whichever saves more. The code box is shown only while a code can be used.
      </p>

      <section aria-label="Coupons" className="flex flex-col gap-2">
        {coupons.data.length === 0 ? <p className="text-muted-foreground">No coupons yet.</p> : null}
        <ul className="divide-y rounded-xl border empty:hidden">
          {coupons.data.map((coupon) => (
            <li key={coupon.id} data-coupon={coupon.code} className="flex flex-wrap items-center gap-3 p-3">
              <span className="min-w-0 flex-1">
                <span className="font-mono text-lg font-bold">{coupon.code}</span>{" "}
                <span className="font-semibold">
                  {coupon.kind === "percent" ? `${coupon.value}% off` : `${formatPaise(coupon.value)} off`}
                </span>
                <span className="block text-sm text-muted-foreground">
                  {[
                    coupon.min_order_paise ? `bill of ${formatPaise(coupon.min_order_paise)} or more` : null,
                    coupon.max_off_paise ? `at most ${formatPaise(coupon.max_off_paise)}` : null,
                    coupon.starts_on ? `from ${coupon.starts_on}` : null,
                    coupon.ends_on ? `until ${coupon.ends_on}` : null,
                    coupon.max_uses ? `${coupon.max_uses} uses in all` : null,
                    coupon.once_per_phone ? "once per mobile number" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {coupon.is_active ? <Badge>On</Badge> : <Badge variant="outline">Off</Badge>}
              <ActionForm action={setCouponActive} className="flex items-center gap-2">
                <input type="hidden" name="id" value={coupon.id} />
                <input type="hidden" name="active" value={String(!coupon.is_active)} />
                <FormMessage />
                <SubmitButton size="sm" variant="outline">
                  {coupon.is_active ? "Turn off" : "Turn on"}
                </SubmitButton>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>New coupon</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={addCoupon} resetOnSuccess aria-label="New coupon" className="grid gap-3 sm:grid-cols-3">
            <TextField label="Code" name="code" maxLength={20} hint="Letters and numbers, such as WELCOME10." required />
            <SelectField label="Kind" name="kind">
              <option value="percent">Percent off</option>
              <option value="amount">Rupees off</option>
            </SelectField>
            <TextField label="Percent or rupees" name="value" inputMode="decimal" required />
            <TextField label="Smallest bill in ₹" name="minOrder" inputMode="decimal" />
            <TextField label="Most taken off in ₹" name="maxOff" inputMode="decimal" hint="For percent coupons." />
            <TextField label="Total uses" name="maxUses" inputMode="numeric" />
            <TextField label="First day" name="startsOn" type="date" />
            <TextField label="Last day" name="endsOn" type="date" />
            <CheckboxField label="Once per mobile number" name="oncePerPhone" defaultChecked />
            <FormMessage className="sm:col-span-3" />
            <SubmitButton className="justify-self-start">Add coupon</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Loyalty points</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={saveLoyalty} aria-label="Loyalty points" className="grid gap-3 sm:grid-cols-3">
            <p className="text-sm text-muted-foreground sm:col-span-3">
              Customers earn points when a paid order is completed, and use them at the counter. A code sent to their phone
              is needed each time.
            </p>
            {/* Keyed here, not on the form, so the "saved" message stays. */}
            <div key={JSON.stringify(points)} className="contents">
              <CheckboxField label="Loyalty points are on" name="enabled" defaultChecked={points.enabled === true} />
              <TextField label="Points for each ₹100 spent" name="pointsPer100" inputMode="numeric" defaultValue={points.points_per_100 ?? 5} />
              <TextField label="Value of one point in ₹" name="pointValue" inputMode="decimal" defaultValue={paiseToInput(points.paise_per_point ?? 100)} />
              <TextField label="Fewest points to use" name="minPoints" inputMode="numeric" defaultValue={points.min_points ?? 50} />
            </div>
            <FormMessage className="sm:col-span-3" />
            <SubmitButton className="justify-self-start">Save points</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>
    </>
  );
}
