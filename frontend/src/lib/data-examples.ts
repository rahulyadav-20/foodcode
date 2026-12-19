/** Ready questions for the owner's query box. Money is stored in paise. */
export const QUERY_EXAMPLES = [
  {
    label: "Money each day",
    sql: `select public.business_date(received_at) as day, count(*) as payments, sum(amount_paise) / 100.0 as rupees
from payments
group by 1
order by 1 desc`,
  },
  {
    label: "Best selling dishes",
    sql: `select i.name, sum(i.quantity) as plates, sum(i.line_paise) / 100.0 as rupees
from order_items i
join orders o on o.id = i.order_id
where o.payment_status = 'paid' and o.status not in ('rejected', 'cancelled')
group by i.name
order by plates desc
limit 20`,
  },
  {
    label: "Best customers",
    sql: `select customer_name, customer_phone, count(*) as orders, sum(total_paise) / 100.0 as rupees
from orders
where payment_status = 'paid' and status not in ('rejected', 'cancelled') and customer_phone is not null
group by customer_name, customer_phone
order by rupees desc
limit 20`,
  },
  {
    label: "Today's orders",
    sql: `select order_no, type, status, payment_status, total_paise / 100.0 as rupees, customer_name, created_at
from orders
where created_at >= public.business_day_start(public.business_date(now()))
order by created_at desc`,
  },
  {
    label: "Expenses this month",
    sql: `select category, sum(amount_paise) / 100.0 as rupees
from expenses
where spent_on >= date_trunc('month', current_date)
group by category
order by rupees desc`,
  },
];
