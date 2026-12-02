const H=["PAID","IN_PREPARATION","READY_FOR_PICKUP","SHIPPED","DELIVERED"],p=H.map(t=>`'${t}'`).join(", "),O="America/Argentina/Buenos_Aires";async function I(t){const e=(await t.query("SELECT business_timezone FROM app_settings ORDER BY id ASC LIMIT 1")).rows[0]?.business_timezone;if(typeof e!="string"||!e)return O;try{return new Intl.DateTimeFormat("es-AR",{timeZone:e}),e}catch{return O}}const N="(p.sale_unit_name IS NOT NULL AND COALESCE(p.sale_unit_size, 1) >= 2 AND COALESCE(p.sale_unit_mixable, false) = false AND COALESCE(p.sale_unit_loose, false) = false)",f=3,D=1e5;async function k(t){const o=await t.query("SELECT low_stock_threshold FROM app_settings ORDER BY id ASC LIMIT 1"),e=Number(o.rows[0]?.low_stock_threshold);return Number.isInteger(e)&&e>=0&&e<=D?e:f}function Y(t){const o=typeof t=="string"&&t.trim()!==""?Number(t):t;if(typeof o!="number"||!Number.isInteger(o)||o<0||o>D)throw new Error("El aviso de stock bajo tiene que ser un n\xFAmero entero de 0 o m\xE1s (0 = avisar solo cuando se agota).");return o}function B(t){if(typeof t!="string"||!t.trim()||t.length>64)return!1;try{return new Intl.DateTimeFormat("es-AR",{timeZone:t.trim()}),!0}catch{return!1}}async function z(t){const e=(await t.query(`
    SELECT 
      COALESCE(SUM(CASE WHEN status IN (${p}) THEN total_amount ELSE 0 END), 0) as sales_today,
      COUNT(id) as orders_today,
      COUNT(CASE WHEN status IN (${p}) THEN 1 END) as paid_orders_today,
      COUNT(CASE WHEN status = 'PAID' THEN 1 END) as to_prepare_count
    FROM orders
    WHERE created_at >= (date_trunc('day', NOW() AT TIME ZONE $1) AT TIME ZONE $1);
  `,[await I(t)])).rows[0],n=await t.query(`
    SELECT 
      COALESCE(SUM(physical_stock), 0) as total_physical,
      COALESCE(SUM(physical_stock - reserved_stock), 0) as total_available
    FROM product_variants
    WHERE is_active = true;
  `),E=await k(t),i=await t.query(`
    SELECT
      p.id as product_id, p.name as product_name,
      v.sku,
      v.color_name,
      v.size,
      (v.physical_stock - v.reserved_stock) as available_stock,
      CASE WHEN ${N} THEN p.sale_unit_name END AS pack_name,
      CASE WHEN ${N} THEN p.sale_unit_size END AS pack_size,
      CASE WHEN ${N}
           THEN FLOOR(GREATEST(v.physical_stock - v.reserved_stock, 0)::numeric / p.sale_unit_size)::int
           ELSE (v.physical_stock - v.reserved_stock) END AS available_in_sale_units
    FROM product_variants v
    JOIN products p ON v.product_id = p.id
    WHERE v.is_active = true
      AND p.is_active = true
      AND (CASE WHEN ${N}
                THEN FLOOR(GREATEST(v.physical_stock - v.reserved_stock, 0)::numeric / p.sale_unit_size)::int
                ELSE (v.physical_stock - v.reserved_stock) END) <= $1
    ORDER BY available_stock, p.name, v.sku;
  `,[E]),r=await t.query(`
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
  `);return{salesToday:parseFloat(e.sales_today||"0"),ordersTodayCount:parseInt(e.orders_today||"0",10),paidOrdersTodayCount:parseInt(e.paid_orders_today||"0",10),totalPhysicalStock:parseInt(n.rows[0].total_physical||"0",10),totalAvailableStock:parseInt(n.rows[0].total_available||"0",10),toPrepareCount:parseInt(e.to_prepare_count||"0",10),lowStockAlerts:i.rows.map(s=>({productId:s.product_id,productName:s.product_name,sku:s.sku,colorName:s.color_name,size:s.size,availableStock:parseInt(s.available_stock,10),packName:s.pack_name||null,packSize:s.pack_size?Number(s.pack_size):null,availableInSaleUnits:parseInt(s.available_in_sale_units,10)})),lowStockThreshold:E,recentOrders:r.rows.map(s=>({id:s.id,orderCode:s.order_code,customerName:s.customer_name||"Cliente",totalAmount:parseFloat(s.total_amount),status:s.status,paymentStatus:s.payment_status,createdAt:s.created_at.toISOString(),itemsCount:parseInt(s.items_count,10)}))}}async function G(t){const e=(await t.query(`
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
  `)).rows[0];return{physicalUnits:Number(e.physical_units),reservedUnits:Number(e.reserved_units),availableUnits:Number(e.available_units),productsWithoutCost:Number(e.products_without_cost),unitsWithoutCost:Number(e.units_without_cost),productsAtZeroCost:Number(e.products_at_zero_cost),unitsAtZeroCost:Number(e.units_at_zero_cost),unitsWithCost:Number(e.units_with_cost),investmentAtCostKnown:Number(e.investment_at_cost_known),potentialWholesaleValue:Number(e.potential_wholesale_value)}}const P=["today","week","month","all","custom"];class R extends Error{constructor(o){super(o),this.name="BalanceQueryError"}}const W=/^\d{4}-\d{2}-\d{2}$/;function h(t){if(!W.test(t))return!1;const o=new Date(`${t}T00:00:00Z`);return!Number.isNaN(o.getTime())&&o.toISOString().slice(0,10)===t}async function b(t,o={}){const e=o.period??"all";if(!P.includes(e))throw new R("Per\xEDodo de balance desconocido");const n=await I(t);if(e==="all")return{period:e,timezone:n,start:null,end:null};if(e==="custom"){if(!o.from||!o.to||!h(o.from)||!h(o.to))throw new R("Indic\xE1 las dos fechas del per\xEDodo con formato AAAA-MM-DD");if(o.from>o.to)throw new R("La fecha inicial no puede ser posterior a la final");const r=await t.query(`SELECT ($1::date)::timestamp AT TIME ZONE $3 AS start_at,
              (($2::date + 1))::timestamp AT TIME ZONE $3 AS end_at`,[o.from,o.to,n]);return{period:e,timezone:n,start:r.rows[0].start_at,end:r.rows[0].end_at}}const E=e==="today"?"day":e,i=await t.query("SELECT date_trunc($1, $2::timestamptz AT TIME ZONE $3) AT TIME ZONE $3 AS start_at",[E,o.now??new Date,n]);return{period:e,timezone:n,start:i.rows[0].start_at,end:null}}async function x(t,o={}){await t.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");try{const{period:e,timezone:n,start:E,end:i}=await b(t,o),r=[],s=[];E&&(r.push(E),s.push(`o.created_at >= $${r.length}`)),i&&(r.push(i),s.push(`o.created_at < $${r.length}`));const u=s.length?s.join(" AND "):"TRUE",y=await t.query(`
      SELECT
        COALESCE(SUM(o.total_amount) FILTER (WHERE o.status IN (${p})), 0) AS total_revenue,
        COUNT(*) FILTER (WHERE o.status IN (${p})) AS total_orders,
        COUNT(*) FILTER (WHERE o.status = 'PENDING_PAYMENT') AS pending_orders,
        COALESCE(SUM(o.total_amount) FILTER (WHERE o.status = 'PENDING_PAYMENT'), 0) AS pending_total,
        COALESCE(SUM(o.amount_paid) FILTER (WHERE o.status = 'PENDING_PAYMENT'), 0) AS pending_paid,
        COUNT(*) FILTER (WHERE o.status = 'PAYMENT_REVIEW') AS review_orders,
        COALESCE(SUM(o.total_amount) FILTER (WHERE o.status = 'PAYMENT_REVIEW'), 0) AS review_total,
        COUNT(*) FILTER (WHERE o.status IN ('CANCELLED', 'EXPIRED')) AS cancelled_orders,
        COALESCE(SUM(o.total_amount) FILTER (WHERE o.status IN ('CANCELLED', 'EXPIRED')), 0) AS cancelled_total
      FROM orders o
      WHERE ${u}
    `,r),v=await t.query(`
      SELECT COALESCE(SUM(oi.quantity), 0) AS total_units_sold
      FROM orders o
      JOIN order_items oi ON o.id = oi.order_id
      WHERE ${u} AND o.status IN (${p})
    `,r),M=await t.query(`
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
      WHERE ${u}
    `,r),F=await t.query(`
      SELECT p.provider AS method, COUNT(*) AS payments,
        COALESCE(SUM(CASE WHEN p.status = 'APPROVED' THEN p.transaction_amount
                          WHEN p.status = 'PARTIALLY_REFUNDED' THEN GREATEST(p.transaction_amount - p.refunded_amount, 0)
                          ELSE 0 END), 0) AS net_amount
      FROM orders o
      JOIN payments p ON p.order_id = o.id
      WHERE ${u} AND p.status IN ('APPROVED', 'PARTIALLY_REFUNDED')
      GROUP BY p.provider
      ORDER BY net_amount DESC, p.provider
    `,r),U=await t.query(`
      SELECT
        oi.product_name_snapshot AS product_name,
        SUM(oi.quantity) AS units_sold,
        SUM(oi.subtotal) AS revenue
      FROM orders o
      JOIN order_items oi ON o.id = oi.order_id
      WHERE ${u} AND o.status IN (${p})
      GROUP BY oi.product_name_snapshot
      ORDER BY units_sold DESC, revenue DESC, product_name
      LIMIT 10
    `,r),l=[n],m=["p.approved_at IS NOT NULL","p.status IN ('APPROVED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'CHARGED_BACK')"];E&&(l.push(E),m.push(`p.approved_at >= $${l.length}`)),i&&(l.push(i),m.push(`p.approved_at < $${l.length}`));const C=await t.query(`
      SELECT p.provider AS method,
             to_char(p.approved_at AT TIME ZONE $1, 'YYYY-MM-DD') AS day,
             COUNT(*)::int AS payments,
             COALESCE(SUM(p.transaction_amount), 0) AS collected,
             COALESCE(SUM(CASE WHEN p.status IN ('REFUNDED', 'CHARGED_BACK') THEN p.transaction_amount
                                WHEN p.status = 'PARTIALLY_REFUNDED' THEN LEAST(p.refunded_amount, p.transaction_amount)
                                ELSE 0 END), 0) AS refunded
        FROM payments p
       WHERE ${m.join(" AND ")}
       GROUP BY GROUPING SETS ((), (p.provider), (to_char(p.approved_at AT TIME ZONE $1, 'YYYY-MM-DD')))
    `,l),d=a=>Number(parseFloat(String(a??0)).toFixed(2)),c=C.rows.find(a=>a.method===null&&a.day===null),w={payments:c?Number(c.payments):0,collected:c?d(c.collected):0,refundedLater:c?d(c.refunded):0,net:c?d(parseFloat(c.collected)-parseFloat(c.refunded)):0,byMethod:C.rows.filter(a=>a.method!==null).map(a=>({method:a.method,payments:Number(a.payments),collected:d(a.collected),net:d(parseFloat(a.collected)-parseFloat(a.refunded))})).sort((a,A)=>A.net-a.net||a.method.localeCompare(A.method)),byDay:C.rows.filter(a=>a.day!==null).map(a=>({day:a.day,payments:Number(a.payments),collected:d(a.collected),net:d(parseFloat(a.collected)-parseFloat(a.refunded))})).sort((a,A)=>A.day.localeCompare(a.day)).slice(0,366)},_=y.rows[0],S=M.rows[0],L=parseFloat(_.total_revenue),T=parseInt(_.total_orders,10);return{period:e,timezone:n,periodStart:E?E.toISOString():null,periodEnd:i?i.toISOString():null,totalRevenue:L,totalOrders:T,totalUnitsSold:parseInt(v.rows[0].total_units_sold,10),averageTicket:T>0?Number((L/T).toFixed(2)):0,netCollected:parseFloat(S.net_collected),refundedTotal:parseFloat(S.refunded_total),chargebackCount:parseInt(S.chargeback_count,10),pending:{orders:parseInt(_.pending_orders,10),total:parseFloat(_.pending_total),partiallyPaid:parseFloat(_.pending_paid)},inReview:{orders:parseInt(_.review_orders,10),total:parseFloat(_.review_total),netPaid:parseFloat(S.review_net)},cancelled:{orders:parseInt(_.cancelled_orders,10),total:parseFloat(_.cancelled_total),netPaidToReturn:parseFloat(S.cancelled_net)},byPaymentMethod:F.rows.map(a=>({method:a.method,payments:parseInt(a.payments,10),netAmount:parseFloat(a.net_amount)})),topProducts:U.rows.map(a=>({productName:a.product_name,unitsSold:parseInt(a.units_sold,10),totalRevenue:parseFloat(a.revenue)})),cashflow:w}}finally{await t.query("COMMIT")}}export{P as BALANCE_PERIODS,R as BalanceQueryError,H as CONFIRMED_SALE_STATUSES,f as DEFAULT_LOW_STOCK_THRESHOLD,D as MAX_LOW_STOCK_THRESHOLD,x as getBalanceReport,I as getBusinessTimezone,z as getDashboardMetrics,G as getInventoryValuation,k as getLowStockThreshold,B as isValidTimeZone,Y as parseLowStockThreshold,b as resolveBalancePeriod};
