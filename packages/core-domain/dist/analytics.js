const L=["PAID","IN_PREPARATION","READY_FOR_PICKUP","SHIPPED","DELIVERED"],c=L.map(e=>`'${e}'`).join(", "),A="America/Argentina/Buenos_Aires";async function N(e){const t=(await e.query("SELECT business_timezone FROM app_settings ORDER BY id ASC LIMIT 1")).rows[0]?.business_timezone;if(typeof t!="string"||!t)return A;try{return new Intl.DateTimeFormat("es-AR",{timeZone:t}),t}catch{return A}}async function M(e){const t=(await e.query(`
    SELECT 
      COALESCE(SUM(CASE WHEN status IN (${c}) THEN total_amount ELSE 0 END), 0) as sales_today,
      COUNT(id) as orders_today,
      COUNT(CASE WHEN status IN (${c}) THEN 1 END) as paid_orders_today,
      COUNT(CASE WHEN status = 'PAID' THEN 1 END) as to_prepare_count
    FROM orders
    WHERE created_at >= (date_trunc('day', NOW() AT TIME ZONE $1) AT TIME ZONE $1);
  `,[await N(e)])).rows[0],s=await e.query(`
    SELECT 
      COALESCE(SUM(physical_stock), 0) as total_physical,
      COALESCE(SUM(physical_stock - reserved_stock), 0) as total_available
    FROM product_variants
    WHERE is_active = true;
  `),n=await e.query(`
    SELECT 
      p.id as product_id, p.name as product_name,
      v.sku,
      v.color_name,
      v.size,
      (v.physical_stock - v.reserved_stock) as available_stock
    FROM product_variants v
    JOIN products p ON v.product_id = p.id
    WHERE v.is_active = true 
      AND p.is_active = true
      AND (v.physical_stock - v.reserved_stock) <= 3
    ORDER BY available_stock, p.name, v.sku;
  `),E=await e.query(`
    SELECT 
      o.id,
      o.order_code,
      c.full_name as customer_name,
      o.total_amount,
      o.status,
      o.payment_status,
      o.created_at,
      COALESCE(SUM(oi.quantity), 0) as items_count
    FROM orders o
    JOIN customers c ON o.customer_id = c.id
    LEFT JOIN order_items oi ON o.id = oi.order_id
    GROUP BY o.id, c.full_name
    ORDER BY o.created_at DESC
    LIMIT 5;
  `);return{salesToday:parseFloat(t.sales_today||"0"),ordersTodayCount:parseInt(t.orders_today||"0",10),paidOrdersTodayCount:parseInt(t.paid_orders_today||"0",10),totalPhysicalStock:parseInt(s.rows[0].total_physical||"0",10),totalAvailableStock:parseInt(s.rows[0].total_available||"0",10),toPrepareCount:parseInt(t.to_prepare_count||"0",10),lowStockAlerts:n.rows.map(o=>({productId:o.product_id,productName:o.product_name,sku:o.sku,colorName:o.color_name,size:o.size,availableStock:parseInt(o.available_stock,10)})),recentOrders:E.rows.map(o=>({id:o.id,orderCode:o.order_code,customerName:o.customer_name||"Cliente",totalAmount:parseFloat(o.total_amount),status:o.status,paymentStatus:o.payment_status,createdAt:o.created_at.toISOString(),itemsCount:parseInt(o.items_count,10)}))}}async function w(e){const t=(await e.query(`
    SELECT
      COALESCE(SUM(v.physical_stock), 0) AS physical_units,
      COALESCE(SUM(v.reserved_stock), 0) AS reserved_units,
      COALESCE(SUM(v.physical_stock - v.reserved_stock), 0) AS available_units,
      COUNT(DISTINCT p.id) FILTER (WHERE p.cost_price IS NULL AND v.physical_stock > 0) AS products_without_cost,
      COALESCE(SUM(v.physical_stock) FILTER (WHERE p.cost_price IS NULL), 0) AS units_without_cost,
      COUNT(DISTINCT p.id) FILTER (WHERE p.cost_price = 0 AND v.physical_stock > 0) AS products_at_zero_cost,
      COALESCE(SUM(v.physical_stock) FILTER (WHERE p.cost_price = 0), 0) AS units_at_zero_cost,
      COALESCE(SUM(v.physical_stock) FILTER (WHERE p.cost_price > 0), 0) AS units_with_cost,
      COALESCE(SUM(v.physical_stock * p.cost_price) FILTER (WHERE p.cost_price IS NOT NULL), 0) AS investment_at_cost_known,
      COALESCE(SUM(v.physical_stock * p.wholesale_price), 0) AS potential_wholesale_value
    FROM product_variants v
    JOIN products p ON p.id = v.product_id
  `)).rows[0];return{physicalUnits:Number(t.physical_units),reservedUnits:Number(t.reserved_units),availableUnits:Number(t.available_units),productsWithoutCost:Number(t.products_without_cost),unitsWithoutCost:Number(t.units_without_cost),productsAtZeroCost:Number(t.products_at_zero_cost),unitsAtZeroCost:Number(t.units_at_zero_cost),unitsWithCost:Number(t.units_with_cost),investmentAtCostKnown:Number(t.investment_at_cost_known),potentialWholesaleValue:Number(t.potential_wholesale_value)}}const v=["today","week","month","all","custom"];class l extends Error{constructor(a){super(a),this.name="BalanceQueryError"}}const D=/^\d{4}-\d{2}-\d{2}$/;function R(e){if(!D.test(e))return!1;const a=new Date(`${e}T00:00:00Z`);return!Number.isNaN(a.getTime())&&a.toISOString().slice(0,10)===e}async function y(e,a={}){const t=a.period??"all";if(!v.includes(t))throw new l("Per\xEDodo de balance desconocido");const s=await N(e);if(t==="all")return{period:t,timezone:s,start:null,end:null};if(t==="custom"){if(!a.from||!a.to||!R(a.from)||!R(a.to))throw new l("Indic\xE1 las dos fechas del per\xEDodo con formato AAAA-MM-DD");if(a.from>a.to)throw new l("La fecha inicial no puede ser posterior a la final");const o=await e.query(`SELECT ($1::date)::timestamp AT TIME ZONE $3 AS start_at,
              (($2::date + 1))::timestamp AT TIME ZONE $3 AS end_at`,[a.from,a.to,s]);return{period:t,timezone:s,start:o.rows[0].start_at,end:o.rows[0].end_at}}const n=t==="today"?"day":t,E=await e.query("SELECT date_trunc($1, $2::timestamptz AT TIME ZONE $3) AT TIME ZONE $3 AS start_at",[n,a.now??new Date,s]);return{period:t,timezone:s,start:E.rows[0].start_at,end:null}}async function h(e,a={}){await e.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");try{const{period:t,timezone:s,start:n,end:E}=await y(e,a),o=[],u=[];n&&(o.push(n),u.push(`o.created_at >= $${o.length}`)),E&&(o.push(E),u.push(`o.created_at < $${o.length}`));const d=u.length?u.join(" AND "):"TRUE",m=await e.query(`
      SELECT
        COALESCE(SUM(o.total_amount) FILTER (WHERE o.status IN (${c})), 0) AS total_revenue,
        COUNT(*) FILTER (WHERE o.status IN (${c})) AS total_orders,
        COUNT(*) FILTER (WHERE o.status = 'PENDING_PAYMENT') AS pending_orders,
        COALESCE(SUM(o.total_amount) FILTER (WHERE o.status = 'PENDING_PAYMENT'), 0) AS pending_total,
        COALESCE(SUM(o.amount_paid) FILTER (WHERE o.status = 'PENDING_PAYMENT'), 0) AS pending_paid,
        COUNT(*) FILTER (WHERE o.status = 'PAYMENT_REVIEW') AS review_orders,
        COALESCE(SUM(o.total_amount) FILTER (WHERE o.status = 'PAYMENT_REVIEW'), 0) AS review_total,
        COUNT(*) FILTER (WHERE o.status IN ('CANCELLED', 'EXPIRED')) AS cancelled_orders,
        COALESCE(SUM(o.total_amount) FILTER (WHERE o.status IN ('CANCELLED', 'EXPIRED')), 0) AS cancelled_total
      FROM orders o
      WHERE ${d}
    `,o),C=await e.query(`
      SELECT COALESCE(SUM(oi.quantity), 0) AS total_units_sold
      FROM orders o
      JOIN order_items oi ON o.id = oi.order_id
      WHERE ${d} AND o.status IN (${c})
    `,o),T=await e.query(`
      SELECT
        COALESCE(SUM(l.net), 0) AS net_collected,
        COALESCE(SUM(l.refunded), 0) AS refunded_total,
        COALESCE(SUM(l.chargebacks), 0) AS chargeback_count,
        COALESCE(SUM(l.net) FILTER (WHERE o.status = 'PAYMENT_REVIEW'), 0) AS review_net,
        COALESCE(SUM(l.net) FILTER (WHERE o.status IN ('CANCELLED', 'EXPIRED')), 0) AS cancelled_net
      FROM orders o
      JOIN (
        SELECT p.order_id,
          SUM(CASE WHEN p.status = 'APPROVED' THEN p.transaction_amount
                   WHEN p.status = 'PARTIALLY_REFUNDED' THEN GREATEST(p.transaction_amount - p.refunded_amount, 0)
                   ELSE 0 END) AS net,
          SUM(CASE WHEN p.status IN ('REFUNDED', 'CHARGED_BACK') THEN p.transaction_amount
                   WHEN p.status = 'PARTIALLY_REFUNDED' THEN LEAST(p.refunded_amount, p.transaction_amount)
                   ELSE 0 END) AS refunded,
          COUNT(*) FILTER (WHERE p.status = 'CHARGED_BACK') AS chargebacks
        FROM payments p
        GROUP BY p.order_id
      ) l ON l.order_id = o.id
      WHERE ${d}
    `,o),I=await e.query(`
      SELECT p.provider AS method, COUNT(*) AS payments,
        COALESCE(SUM(CASE WHEN p.status = 'APPROVED' THEN p.transaction_amount
                          WHEN p.status = 'PARTIALLY_REFUNDED' THEN GREATEST(p.transaction_amount - p.refunded_amount, 0)
                          ELSE 0 END), 0) AS net_amount
      FROM orders o
      JOIN payments p ON p.order_id = o.id
      WHERE ${d} AND p.status IN ('APPROVED', 'PARTIALLY_REFUNDED')
      GROUP BY p.provider
      ORDER BY net_amount DESC, p.provider
    `,o),O=await e.query(`
      SELECT
        oi.product_name_snapshot AS product_name,
        SUM(oi.quantity) AS units_sold,
        SUM(oi.subtotal) AS revenue
      FROM orders o
      JOIN order_items oi ON o.id = oi.order_id
      WHERE ${d} AND o.status IN (${c})
      GROUP BY oi.product_name_snapshot
      ORDER BY units_sold DESC, revenue DESC, product_name
      LIMIT 10
    `,o),r=m.rows[0],_=T.rows[0],S=parseFloat(r.total_revenue),p=parseInt(r.total_orders,10);return{period:t,timezone:s,periodStart:n?n.toISOString():null,periodEnd:E?E.toISOString():null,totalRevenue:S,totalOrders:p,totalUnitsSold:parseInt(C.rows[0].total_units_sold,10),averageTicket:p>0?Number((S/p).toFixed(2)):0,netCollected:parseFloat(_.net_collected),refundedTotal:parseFloat(_.refunded_total),chargebackCount:parseInt(_.chargeback_count,10),pending:{orders:parseInt(r.pending_orders,10),total:parseFloat(r.pending_total),partiallyPaid:parseFloat(r.pending_paid)},inReview:{orders:parseInt(r.review_orders,10),total:parseFloat(r.review_total),netPaid:parseFloat(_.review_net)},cancelled:{orders:parseInt(r.cancelled_orders,10),total:parseFloat(r.cancelled_total),netPaidToReturn:parseFloat(_.cancelled_net)},byPaymentMethod:I.rows.map(i=>({method:i.method,payments:parseInt(i.payments,10),netAmount:parseFloat(i.net_amount)})),topProducts:O.rows.map(i=>({productName:i.product_name,unitsSold:parseInt(i.units_sold,10),totalRevenue:parseFloat(i.revenue)}))}}finally{await e.query("COMMIT")}}export{v as BALANCE_PERIODS,l as BalanceQueryError,L as CONFIRMED_SALE_STATUSES,h as getBalanceReport,N as getBusinessTimezone,M as getDashboardMetrics,w as getInventoryValuation,y as resolveBalancePeriod};
