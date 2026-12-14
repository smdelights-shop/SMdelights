import { requireAdmin } from "@/lib/admin";
import { todayIST } from "@/lib/format";
import { ordersCsv, type CsvOrder } from "@/lib/orders-csv";

/** "Download orders" on the Orders page: the same filters as the list (status, date, search), as a CSV file. */
export async function GET(request: Request) {
  let supabase;
  try {
    ({ supabase } = await requireAdmin());
  } catch {
    return new Response("Admins only", { status: 403 });
  }

  const sp = new URL(request.url).searchParams;
  const status = sp.get("status") ?? "all";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.get("date") ?? "") ? sp.get("date")! : "";
  const q = (sp.get("q") ?? "").trim();

  let query = supabase.from("orders").select("*, order_items(*)").order("created_at", { ascending: false }).limit(5000);
  if (status === "fast") query = query.eq("fulfilment", "fast_whatsapp");
  else if (["pending", "paid", "preparing", "out_for_delivery", "delivered", "cancelled"].includes(status)) query = query.eq("status", status);
  if (date) query = query.eq("delivery_date", date);
  if (q) {
    const safe = q.replace(/[%,()]/g, "");
    query = query.or(`order_number.ilike.%${safe}%,customer_phone.ilike.%${safe}%,customer_name.ilike.%${safe}%`);
  }
  const { data, error } = await query;
  if (error) return new Response("Couldn't load the orders. Please try again.", { status: 500 });

  return new Response(ordersCsv(data as CsvOrder[]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sm-delights-orders-${todayIST()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
