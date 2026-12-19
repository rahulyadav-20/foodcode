import { authorize } from "@/lib/auth/session";
import { businessDate } from "@/lib/orders/time";
import { channelsFrom } from "@/lib/reports/channels";
import { toCsv, toXlsx } from "@/lib/reports/files";
import { loadReport } from "@/lib/reports/load";
import { periodFor } from "@/lib/reports/periods";
import { buildSheets } from "@/lib/reports/report";

/** The report as a file. The same numbers as the screen, made the same way. */
export async function GET(request: Request) {
  const ctx = await authorize("viewReports");
  if (!ctx) return new Response("You do not have permission to do this.", { status: 403 });

  const params = new URL(request.url).searchParams;
  const period = periodFor(params.get("period"));
  const excel = params.get("format") !== "csv";
  const channels = channelsFrom(params.get("channels"));
  const { current, range } = await loadReport(ctx.supabase, period.days, channels);
  const sheets = buildSheets(current);
  const name = `foodcode-${[period.key, ...channels, businessDate(range.to)].join("-")}.${excel ? "xlsx" : "csv"}`;

  return new Response(excel ? toXlsx(sheets) : toCsv(sheets), {
    headers: {
      "Content-Type": excel
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
