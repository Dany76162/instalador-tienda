const X=["PAID","IN_PREPARATION","READY_FOR_PICKUP","SHIPPED","DELIVERED"],p=X.map(e=>`'${e}'`).join(", "),x="America/Argentina/Buenos_Aires";async function G(e){const a=(await e.query("SELECT business_timezone FROM app_settings ORDER BY id ASC LIMIT 1")).rows[0]?.business_timezone;if(typeof a!="string"||!a)return x;try{return new Intl.DateTimeFormat("es-AR",{timeZone:a}),a}catch{return x}}const h="(p.sale_unit_name IS NOT NULL AND COALESCE(p.sale_unit_size, 1) >= 2 AND COALESCE(p.sale_unit_mixable, false) = false AND COALESCE(p.sale_unit_loose, false) = false)",q=3,B=1e5;async function tt(e){const o=await e.query("SELECT low_stock_threshold FROM app_settings ORDER BY id ASC LIMIT 1");return et(o.rows[0]?.low_stock_threshold)}function et(e){if(e==null||typeof e=="string"&&e.trim()==="")return q;const o=typeof e=="number"?e:Number(e);return Number.isInteger(o)&&o>=0&&o<=B?o:q}function Et(e){const o=typeof e=="string"&&e.trim()!==""?Number(e):e;if(typeof o!="number"||!Number.isInteger(o)||o<0||o>B)throw new Error("El aviso de stock bajo tiene que ser un n\xFAmero entero de 0 o m\xE1s (0 = avisar solo cuando se agota).");return o}function ut(e){if(typeof e!="string"||!e.trim()||e.length>64)return!1;try{return new Intl.DateTimeFormat("es-AR",{timeZone:e.trim()}),!0}catch{return!1}}async function ct(e){await e.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");try{const o=await ot(e);return await e.query("COMMIT"),o}catch(o){throw await e.query("ROLLBACK").catch(()=>{}),o}}async function ot(e){const a=(await e.query(`
    SELECT
      COALESCE(SUM(CASE WHEN status IN (${p}) THEN total_amount - COALESCE(returned_amount, 0) ELSE 0 END), 0) as sales_today,
      COUNT(id) as orders_today,
      COUNT(CASE WHEN status IN (${p}) THEN 1 END) as paid_orders_today
    FROM orders
    WHERE created_at >= (date_trunc('day', NOW() AT TIME ZONE $1) AT TIME ZONE $1);
  `,[await G(e)])).rows[0],c=await e.query("SELECT COUNT(*)::int AS to_prepare FROM orders WHERE status = 'PAID' AND archived_at IS NULL"),i=await e.query(`
    SELECT
      COALESCE(SUM(v.physical_stock), 0) as total_physical,
      COALESCE(SUM(v.physical_stock - v.reserved_stock) FILTER (WHERE v.is_active AND p.is_active), 0) as total_available,
      COALESCE(SUM(v.physical_stock) FILTER (WHERE NOT (v.is_active AND p.is_active)), 0) as archived_physical
    FROM product_variants v
    JOIN products p ON p.id = v.product_id;
  `),E=await tt(e),u=await e.query(`
    SELECT
      p.id as product_id, p.name as product_name,
      v.sku,
      v.color_name,
      v.size,
      (v.physical_stock - v.reserved_stock) as available_stock,
      CASE WHEN ${h} THEN p.sale_unit_name END AS pack_name,
      CASE WHEN ${h} THEN p.sale_unit_size END AS pack_size,
      CASE WHEN ${h}
           THEN FLOOR(GREATEST(v.physical_stock - v.reserved_stock, 0)::numeric / p.sale_unit_size)::int
           ELSE (v.physical_stock - v.reserved_stock) END AS available_in_sale_units
    FROM product_variants v
    JOIN products p ON v.product_id = p.id
    WHERE v.is_active = true
      AND p.is_active = true
      AND (CASE WHEN ${h}
                THEN FLOOR(GREATEST(v.physical_stock - v.reserved_stock, 0)::numeric / p.sale_unit_size)::int
                ELSE (v.physical_stock - v.reserved_stock) END) <= $1
    ORDER BY available_stock, p.name, v.sku;
  `,[E]),l=await e.query(`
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
  `);return{salesToday:parseFloat(a.sales_today||"0"),ordersTodayCount:parseInt(a.orders_today||"0",10),paidOrdersTodayCount:parseInt(a.paid_orders_today||"0",10),totalPhysicalStock:parseInt(i.rows[0].total_physical||"0",10),totalAvailableStock:parseInt(i.rows[0].total_available||"0",10),archivedPhysicalStock:parseInt(i.rows[0].archived_physical||"0",10),toPrepareCount:Number(c.rows[0].to_prepare),lowStockAlerts:u.rows.map(r=>({productId:r.product_id,productName:r.product_name,sku:r.sku,colorName:r.color_name,size:r.size,availableStock:parseInt(r.available_stock,10),packName:r.pack_name||null,packSize:r.pack_size?Number(r.pack_size):null,availableInSaleUnits:parseInt(r.available_in_sale_units,10)})),lowStockThreshold:E,recentOrders:l.rows.map(r=>({id:r.id,orderCode:r.order_code,customerName:r.customer_name||"Cliente",totalAmount:parseFloat(r.total_amount),status:r.status,paymentStatus:r.payment_status,createdAt:r.created_at.toISOString(),itemsCount:parseInt(r.items_count,10)}))}}async function dt(e){const a=(await e.query(`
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
  `)).rows[0];return{physicalUnits:Number(a.physical_units),reservedUnits:Number(a.reserved_units),availableUnits:Number(a.available_units),productsWithoutCost:Number(a.products_without_cost),unitsWithoutCost:Number(a.units_without_cost),productsAtZeroCost:Number(a.products_at_zero_cost),unitsAtZeroCost:Number(a.units_at_zero_cost),unitsWithCost:Number(a.units_with_cost),investmentAtCostKnown:Number(a.investment_at_cost_known),potentialWholesaleValue:Number(a.potential_wholesale_value)}}const st=["today","week","month","all","custom"];class U extends Error{constructor(o){super(o),this.name="BalanceQueryError"}}const at=/^\d{4}-\d{2}-\d{2}$/;function z(e){if(!at.test(e))return!1;const o=new Date(`${e}T00:00:00Z`);return!Number.isNaN(o.getTime())&&o.toISOString().slice(0,10)===e}async function rt(e,o={}){const a=o.period??"all";if(!st.includes(a))throw new U("Per\xEDodo de balance desconocido");const c=await G(e);if(a==="all")return{period:a,timezone:c,start:null,end:null};if(a==="custom"){if(!o.from||!o.to||!z(o.from)||!z(o.to))throw new U("Indic\xE1 las dos fechas del per\xEDodo con formato AAAA-MM-DD");if(o.from>o.to)throw new U("La fecha inicial no puede ser posterior a la final");const u=await e.query(`SELECT ($1::date)::timestamp AT TIME ZONE $3 AS start_at,
              (($2::date + 1))::timestamp AT TIME ZONE $3 AS end_at`,[o.from,o.to,c]);return{period:a,timezone:c,start:u.rows[0].start_at,end:u.rows[0].end_at}}const i=a==="today"?"day":a,E=await e.query("SELECT date_trunc($1, $2::timestamptz AT TIME ZONE $3) AT TIME ZONE $3 AS start_at",[i,o.now??new Date,c]);return{period:a,timezone:c,start:E.rows[0].start_at,end:null}}async function _t(e,o={}){await e.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");try{const{period:a,timezone:c,start:i,end:E}=await rt(e,o),u=[],l=[];i&&(u.push(i),l.push(`o.created_at >= $${u.length}`)),E&&(u.push(E),l.push(`o.created_at < $${u.length}`));const r=l.length?l.join(" AND "):"TRUE",Z=await e.query(`
      SELECT
        -- POS-02: la venta neta descuenta las devoluciones de mercader\xEDa registradas en la caja
        COALESCE(SUM(o.total_amount - COALESCE(o.returned_amount, 0)) FILTER (WHERE o.status IN (${p})), 0) AS total_revenue,
        COUNT(*) FILTER (WHERE o.status IN (${p})) AS total_orders,
        COUNT(*) FILTER (WHERE o.status = 'PENDING_PAYMENT') AS pending_orders,
        COALESCE(SUM(o.total_amount) FILTER (WHERE o.status = 'PENDING_PAYMENT'), 0) AS pending_total,
        COALESCE(SUM(o.amount_paid) FILTER (WHERE o.status = 'PENDING_PAYMENT'), 0) AS pending_paid,
        COUNT(*) FILTER (WHERE o.status = 'PAYMENT_REVIEW') AS review_orders,
        COALESCE(SUM(o.total_amount) FILTER (WHERE o.status = 'PAYMENT_REVIEW'), 0) AS review_total,
        COUNT(*) FILTER (WHERE o.status IN ('CANCELLED', 'EXPIRED')) AS cancelled_orders,
        COALESCE(SUM(o.total_amount) FILTER (WHERE o.status IN ('CANCELLED', 'EXPIRED')), 0) AS cancelled_total
      FROM orders o
      WHERE ${r}
    `,u),J=await e.query(`
      SELECT COALESCE(SUM(oi.quantity - COALESCE((SELECT SUM(ri.quantity) FROM sale_return_items ri JOIN sale_returns r ON r.id = ri.return_id WHERE ri.order_item_id = oi.id AND r.refund_status IN ('PENDING_PAYMENT', 'COMPLETED')), 0)), 0) AS total_units_sold
      FROM orders o
      JOIN order_items oi ON o.id = oi.order_id
      WHERE ${r} AND o.status IN (${p})
    `,u),V=await e.query(`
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
      WHERE ${r}
    `,u),j=await e.query(`
      SELECT p.provider AS method, COUNT(*) AS payments,
        COALESCE(SUM(CASE WHEN p.status = 'APPROVED' THEN p.transaction_amount
                          WHEN p.status = 'PARTIALLY_REFUNDED' THEN GREATEST(p.transaction_amount - p.refunded_amount, 0)
                          ELSE 0 END), 0) AS net_amount
      FROM orders o
      JOIN payments p ON p.order_id = o.id
      WHERE ${r} AND p.status IN ('APPROVED', 'PARTIALLY_REFUNDED')
      GROUP BY p.provider
      ORDER BY net_amount DESC, p.provider
    `,u),K=await e.query(`
      SELECT
        oi.product_name_snapshot AS product_name,
        SUM(oi.quantity - COALESCE(ret.quantity, 0)) AS units_sold,
        SUM(oi.subtotal - COALESCE(ret.amount, 0)) AS revenue
      FROM orders o
      JOIN order_items oi ON o.id = oi.order_id
      LEFT JOIN (SELECT ri.order_item_id, SUM(ri.quantity) AS quantity, SUM(ri.amount) AS amount FROM sale_return_items ri JOIN sale_returns r ON r.id = ri.return_id WHERE r.refund_status IN ('PENDING_PAYMENT', 'COMPLETED') GROUP BY ri.order_item_id) ret
        ON ret.order_item_id = oi.id
      WHERE ${r} AND o.status IN (${p})
      GROUP BY oi.product_name_snapshot
      ORDER BY units_sold DESC, revenue DESC, product_name
      LIMIT 10
    `,u),F=await e.query(`
      SELECT
        COALESCE(SUM(l.net_revenue) FILTER (WHERE l.unit_cost IS NOT NULL), 0) AS revenue_with_cost,
        COALESCE(SUM(l.net_units * l.unit_cost) FILTER (WHERE l.unit_cost IS NOT NULL), 0) AS cogs,
        COALESCE(SUM(l.net_revenue) FILTER (WHERE l.unit_cost IS NULL), 0) AS revenue_without_cost,
        COALESCE(SUM(l.net_units) FILTER (WHERE l.unit_cost IS NULL), 0) AS units_without_cost
      FROM (
        SELECT oi.unit_cost_snapshot AS unit_cost,
               oi.quantity - COALESCE(ret.quantity, 0) AS net_units,
               oi.subtotal - COALESCE(ret.amount, 0) AS net_revenue
          FROM orders o
          JOIN order_items oi ON oi.order_id = o.id
          LEFT JOIN (SELECT ri.order_item_id, SUM(ri.quantity) AS quantity, SUM(ri.amount) AS amount FROM sale_return_items ri JOIN sale_returns r ON r.id = ri.return_id WHERE r.refund_status IN ('PENDING_PAYMENT', 'COMPLETED') GROUP BY ri.order_item_id) ret
            ON ret.order_item_id = oi.id
         WHERE ${r} AND o.status IN (${p})
      ) l
    `,u),S=[c],O=["p.approved_at IS NOT NULL","p.status IN ('APPROVED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'CHARGED_BACK')"];i&&(S.push(i),O.push(`p.approved_at >= $${S.length}`)),E&&(S.push(E),O.push(`p.approved_at < $${S.length}`));const H=await e.query(`
      SELECT p.provider AS method,
             to_char(p.approved_at AT TIME ZONE $1, 'YYYY-MM-DD') AS day,
             COUNT(*)::int AS payments,
             COALESCE(SUM(p.transaction_amount), 0) AS collected,
             COALESCE(SUM(CASE WHEN p.status IN ('REFUNDED', 'CHARGED_BACK') THEN p.transaction_amount
                                WHEN p.status = 'PARTIALLY_REFUNDED' THEN LEAST(p.refunded_amount, p.transaction_amount)
                                ELSE 0 END), 0) AS refunded
        FROM payments p
       WHERE ${O.join(" AND ")}
       GROUP BY GROUPING SETS ((), (p.provider), (to_char(p.approved_at AT TIME ZONE $1, 'YYYY-MM-DD')))
    `,S),N=[c],y=["e.effective_at IS NOT NULL"];i&&(N.push(i),y.push(`e.effective_at >= $${N.length}`)),E&&(N.push(E),y.push(`e.effective_at < $${N.length}`));const P=await e.query(`
      SELECT p.provider AS method,
             to_char(e.effective_at AT TIME ZONE $1, 'YYYY-MM-DD') AS day,
             COUNT(*)::int AS events,
             COALESCE(SUM(e.amount), 0) AS refunded
        FROM payment_refund_events e
        JOIN payments p ON p.id = e.payment_id
       WHERE ${y.join(" AND ")}
       GROUP BY GROUPING SETS ((), (p.provider), (to_char(e.effective_at AT TIME ZONE $1, 'YYYY-MM-DD')))
    `,N),g=await e.query(`
      SELECT COUNT(e.id)::int AS events, COALESCE(SUM(e.amount), 0) AS amount
        FROM payment_refund_events e
        JOIN payments p ON p.id = e.payment_id
       WHERE $1::text IS NOT NULL AND e.effective_at IS NULL AND ${O.join(" AND ")}
    `,S),A=[c],f=["x.voided_at IS NULL"];i&&(A.push(i),f.push(`((x.expense_date)::timestamp AT TIME ZONE $1) >= $${A.length}`)),E&&(A.push(E),f.push(`((x.expense_date)::timestamp AT TIME ZONE $1) < $${A.length}`));const W=await e.query(`
      SELECT x.category, COUNT(*)::int AS n, COALESCE(SUM(x.amount), 0) AS amount
        FROM expenses x
       WHERE $1::text IS NOT NULL AND ${f.join(" AND ")}
       GROUP BY GROUPING SETS ((), (x.category))
    `,A),b=await e.query("SELECT COUNT(*)::int AS n, COALESCE(SUM(refund_amount), 0) AS amount FROM sale_returns WHERE refund_status = 'PENDING_PAYMENT'"),n=t=>Number(parseFloat(String(t??0)).toFixed(2)),T=W.rows.find(t=>t.category===null),m=T?n(T.amount):0,_=H.rows.find(t=>t.method===null&&t.day===null),R=P.rows.find(t=>t.method===null&&t.day===null),L=_?parseFloat(_.collected):0,D=R?parseFloat(R.refunded):0,v=new Map,M=new Map,I=(t,s)=>(t.has(s)||t.set(s,{payments:0,collected:0,refunds:0}),t.get(s));for(const t of H.rows)t.method!==null&&Object.assign(I(v,t.method),{payments:Number(t.payments),collected:parseFloat(t.collected)}),t.day!==null&&Object.assign(I(M,t.day),{payments:Number(t.payments),collected:parseFloat(t.collected)});for(const t of P.rows)t.method!==null&&(I(v,t.method).refunds=parseFloat(t.refunded)),t.day!==null&&(I(M,t.day).refunds=parseFloat(t.refunded));const Q={payments:_?Number(_.payments):0,collected:n(L),refunds:n(D),refundEvents:R?Number(R.events):0,net:n(L-D),undatedRefunds:{count:Number(g.rows[0].events),amount:n(g.rows[0].amount)},refundedLater:_?n(_.refunded):0,operationsNet:_?n(L-parseFloat(_.refunded)):0,byMethod:[...v.entries()].map(([t,s])=>({method:t,payments:s.payments,collected:n(s.collected),refunds:n(s.refunds),net:n(s.collected-s.refunds)})).sort((t,s)=>s.net-t.net||t.method.localeCompare(s.method)),byDay:[...M.entries()].map(([t,s])=>({day:t,payments:s.payments,collected:n(s.collected),refunds:n(s.refunds),net:n(s.collected-s.refunds)})).sort((t,s)=>s.day.localeCompare(t.day)).slice(0,366),expenses:m,netAfterExpenses:n(L-D-m)},d=Z.rows[0],C=V.rows[0],k=parseFloat(d.total_revenue),w=parseInt(d.total_orders,10);return{period:a,timezone:c,periodStart:i?i.toISOString():null,periodEnd:E?E.toISOString():null,totalRevenue:k,totalOrders:w,totalUnitsSold:parseInt(J.rows[0].total_units_sold,10),averageTicket:w>0?Number((k/w).toFixed(2)):0,netCollected:parseFloat(C.net_collected),refundedTotal:parseFloat(C.refunded_total),chargebackCount:parseInt(C.chargeback_count,10),pending:{orders:parseInt(d.pending_orders,10),total:parseFloat(d.pending_total),partiallyPaid:parseFloat(d.pending_paid)},expenses:{count:T?Number(T.n):0,total:m,byCategory:W.rows.filter(t=>t.category!==null).map(t=>({category:t.category,count:Number(t.n),amount:n(t.amount)})).sort((t,s)=>s.amount-t.amount||t.category.localeCompare(s.category))},operatingResult:(()=>{const t=F.rows[0],s=n(n(t.revenue_with_cost)-n(t.cogs));return{grossProfit:s,expenses:m,result:n(s-m),complete:Number(t.units_without_cost)===0,revenueWithoutCost:n(t.revenue_without_cost)}})(),pendingRefunds:{count:Number(b.rows[0].n),amount:n(b.rows[0].amount)},grossProfit:(()=>{const t=F.rows[0],s=n(t.revenue_with_cost),$=n(t.cogs),Y=n(s-$);return{revenueWithCost:s,costOfGoodsSold:$,profit:Y,marginPercent:s>0?Math.round(Y/s*1e3)/10:null,revenueWithoutCost:n(t.revenue_without_cost),unitsWithoutCost:Number(t.units_without_cost)}})(),inReview:{orders:parseInt(d.review_orders,10),total:parseFloat(d.review_total),netPaid:parseFloat(C.review_net)},cancelled:{orders:parseInt(d.cancelled_orders,10),total:parseFloat(d.cancelled_total),netPaidToReturn:parseFloat(C.cancelled_net)},byPaymentMethod:j.rows.map(t=>({method:t.method,payments:parseInt(t.payments,10),netAmount:parseFloat(t.net_amount)})),topProducts:K.rows.map(t=>({productName:t.product_name,unitsSold:parseInt(t.units_sold,10),totalRevenue:parseFloat(t.revenue)})),cashflow:Q}}finally{await e.query("COMMIT")}}export{st as BALANCE_PERIODS,U as BalanceQueryError,X as CONFIRMED_SALE_STATUSES,q as DEFAULT_LOW_STOCK_THRESHOLD,B as MAX_LOW_STOCK_THRESHOLD,_t as getBalanceReport,G as getBusinessTimezone,ct as getDashboardMetrics,dt as getInventoryValuation,tt as getLowStockThreshold,ut as isValidTimeZone,Et as parseLowStockThreshold,rt as resolveBalancePeriod,et as resolveLowStockThreshold};
