import{reservationMinutesFor as h}from"./payment-options.js";import{OrderStatus as n,PaymentStatus as R}from"@mayoristas/shared";import{reserveStock as q,releaseOrderReservations as D,deliverOrderStock as U,getOrderOutstandingReservations as L,wasOrderDelivered as M}from"./inventory.js";import{calculateCommercialPrice as C}from"./commercial-rules.js";class l extends Error{constructor(t){super(t),this.name="InvalidOrderStateTransitionError"}}function b(a){const t=Math.floor((a-1001)/9e3),i=String.fromCharCode(65+t%26),r=1001+(a-1001)%9e3;return`${i}-${r}`}async function F(a){for(let t=0;t<50;t++){const i=await a.query(`INSERT INTO tenant_counters (name, next_value) VALUES ('order_code', 1002)
       ON CONFLICT (tenant_id, name) DO UPDATE SET next_value = tenant_counters.next_value + 1
       RETURNING next_value - 1 AS val`),r=parseInt(i.rows[0].val,10),s=b(r);if((await a.query("SELECT 1 FROM orders WHERE order_code = $1",[s])).rowCount===0)return await a.query(`SELECT setval('order_code_seq', GREATEST($1::bigint, (SELECT last_value FROM order_code_seq)))
          WHERE (SELECT count(*) FROM tenants) = 1`,[r]),s}throw new Error("No se encontr\xF3 un c\xF3digo de pedido libre.")}class x extends Error{constructor(t){super(`\xAB${t}\xBB ya no est\xE1 disponible. Quitalo del pedido para continuar.`),this.name="ProductUnavailableError"}}async function Y(a,t){if(!t.items||t.items.length===0)throw new Error("El pedido debe incluir al menos un \xEDtem");const i=await F(a),r=h(t.paymentMethod),s=new Date(Date.now()+r*60*1e3),p=[];let u=0;const f=t.items.filter(e=>e.saleMode!=="CURVE"&&e.variantId).map(e=>e.variantId),A=new Map;if(f.length>0){const e=await a.query("SELECT id, product_id FROM product_variants WHERE id = ANY($1::uuid[])",[f]);for(const c of e.rows)A.set(c.id,c.product_id)}const N=new Map;for(const e of t.items)if(e.saleMode!=="CURVE"&&e.variantId){const c=A.get(e.variantId);if(c){const o=N.get(c)||0;N.set(c,o+e.quantity)}}for(const e of t.items)if(e.saleMode==="CURVE"&&e.curveId){const c=await a.query(`
        SELECT c.*, p.id as product_id, p.name as product_name, p.wholesale_price
        FROM product_curves c
        JOIN products p ON c.product_id = p.id
        WHERE c.id = $1 AND c.is_active = true
      `,[e.curveId]);if(c.rowCount===0)throw new Error(`Curva no encontrada o inactiva: ${e.curveId}`);const o=c.rows[0],w=await a.query(`
        SELECT ci.*, v.sku, v.size, v.color_name, v.attribute_values, v.id as v_id
        FROM product_curve_items ci
        LEFT JOIN product_variants v ON ci.variant_id = v.id
        WHERE ci.curve_id = $1
      `,[e.curveId]);if(w.rowCount===0)throw new Error(`La curva ${o.name} no tiene \xEDtems configurados`);const d=await C(a,{productId:o.product_id,quantity:e.quantity,saleMode:"CURVE",curveId:e.curveId,dateTime:t.dateTime}),m=e.quantity,y=Number((d.appliedUnitPrice*o.total_units*m).toFixed(2));u+=y;for(const _ of w.rows){let T=_.variant_id,I=_.sku,P=_.size,$=_.color_name||"UNICO",S=_.attribute_values||{size:P,color:$};if(!T){const E=await a.query(`
            SELECT id, sku, size, color_name, attribute_values
            FROM product_variants
            WHERE product_id = $1 AND size = $2
            LIMIT 1
          `,[o.product_id,_.size]);if(E.rowCount&&E.rowCount>0)T=E.rows[0].id,I=E.rows[0].sku,P=E.rows[0].size,$=E.rows[0].color_name,S=E.rows[0].attribute_values;else throw new Error(`No se encontr\xF3 variante para el talle ${_.size} de la curva ${o.name}`)}const O=_.quantity*m,g=Number((d.appliedUnitPrice*O).toFixed(2));p.push({variantId:T,productName:o.product_name,sku:I,size:P,colorName:$,quantity:O,unitPrice:d.baseUnitPrice,appliedUnitPrice:d.appliedUnitPrice,subtotal:g,discountAmount:Number((d.discountPerUnit*O).toFixed(2)),saleMode:"CURVE",curveId:e.curveId,promotionId:d.promotionApplied?.id,attributeValues:S,ruleApplied:d.ruleExplanation})}}else{if(!e.variantId)throw new Error("variantId es requerido para compras fuera de curva");const c=await a.query(`
        SELECT v.id as variant_id, v.sku, v.size, v.color_name, v.attribute_values,
               p.id as product_id, p.name as product_name, p.wholesale_price, p.base_price, p.min_wholesale_units,
               p.sale_unit_name, p.sale_unit_size, p.sale_unit_mixable, p.sale_unit_loose,
               p.is_active AS product_active, v.is_active AS variant_active
        FROM product_variants v
        JOIN products p ON v.product_id = p.id
        WHERE v.id = $1
      `,[e.variantId]);if(c.rowCount===0)throw new Error(`Variante no encontrada: ${e.variantId}`);const o=c.rows[0];if(o.product_active===!1||o.variant_active===!1)throw new x(o.product_name);const w=N.get(o.product_id)||e.quantity,d=await C(a,{productId:o.product_id,variantId:o.variant_id,quantity:e.quantity,aggregateProductQuantity:w,saleMode:e.saleMode||"UNIT",dateTime:t.dateTime});if(!d.isMinimumSatisfied)throw new Error(d.validationError||`La compra m\xEDnima es de ${d.minimumUnitsRequired} unidades`);u+=d.total;const m=Number(o.sale_unit_size)||1,y=!!o.sale_unit_name&&m>=2&&o.sale_unit_mixable!==!0&&o.sale_unit_loose!==!0&&e.quantity%m===0;p.push({variantId:o.variant_id,productName:o.product_name,sku:o.sku,size:o.size,colorName:o.color_name,quantity:e.quantity,unitPrice:d.baseUnitPrice,appliedUnitPrice:d.appliedUnitPrice,subtotal:d.total,discountAmount:d.totalDiscount,saleMode:e.saleMode||"UNIT",promotionId:d.promotionApplied?.id,attributeValues:o.attribute_values||{size:o.size,color:o.color_name},ruleApplied:d.ruleExplanation,...y?{packName:String(o.sale_unit_name),packSize:m}:{}})}const v=(await a.query(`
    INSERT INTO orders (
      order_code, customer_id, status, payment_status,
      reconciliation_status, total_amount, amount_paid, balance_due,
      currency, shipping_type, shipping_address,
      reservation_expires_at, notes, payment_method
    ) VALUES ($1, $2, $3, $4, 'UNPAID', $5, 0, $5, 'ARS', $6, $7, $8, $9, $10)
    RETURNING id, order_code, status, payment_status, total_amount, reservation_expires_at;
  `,[i,t.customerId,n.PENDING_PAYMENT,R.PENDING,u.toFixed(2),t.shippingType||"PICKUP",t.shippingAddress?JSON.stringify(t.shippingAddress):null,s,t.notes||null,t.paymentMethod||null])).rows[0].id;for(const e of p)await a.query(`
      INSERT INTO order_items (
        order_id, variant_id, product_name_snapshot, sku_snapshot,
        size_snapshot, color_name_snapshot, quantity, unit_price, subtotal,
        sale_mode_snapshot, applied_unit_price, discount_amount,
        promotion_id_snapshot, curve_id_snapshot, pack_id_snapshot,
        attribute_values_snapshot, rule_applied_snapshot,
        sale_unit_name_snapshot, sale_unit_size_snapshot
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19);
    `,[v,e.variantId,e.productName,e.sku,e.size,e.colorName,e.quantity,e.unitPrice.toFixed(2),e.subtotal.toFixed(2),e.saleMode,e.appliedUnitPrice.toFixed(2),e.discountAmount.toFixed(2),e.promotionId||null,e.curveId||null,e.packId||null,JSON.stringify(e.attributeValues),e.ruleApplied||null,e.packName||null,e.packSize||null]),await q(a,e.variantId,e.quantity,v,`Reserva preventiva orden ${i}`);return await a.query(`UPDATE order_items oi
        SET unit_cost_snapshot = p.cost_price
       FROM product_variants v
       JOIN products p ON p.id = v.product_id
      WHERE oi.order_id = $1 AND oi.variant_id = v.id AND p.cost_price IS NOT NULL`,[v]),{id:v,orderId:v,orderCode:i,status:n.PENDING_PAYMENT,paymentStatus:R.PENDING,totalAmount:Number(u.toFixed(2)),reservationExpiresAt:s}}async function G(a,t,i){const r=await a.query(`
    SELECT id, status, payment_status, order_code
    FROM orders
    WHERE id = $1
    FOR UPDATE
  `,[t]);if(r.rowCount===0)throw new Error(`Pedido no encontrado: ${t}`);const s=r.rows[0];if(s.status===n.CANCELLED||s.status===n.EXPIRED)throw new l(`No se puede pagar un pedido ${s.status}`);await a.query(`
    UPDATE orders
    SET status = $1, payment_status = $2, reservation_expires_at = NULL,
        reconciliation_status = 'PAID', amount_paid = total_amount, balance_due = 0, updated_at = NOW()
    WHERE id = $3
  `,[n.PAID,R.APPROVED,t]),await a.query(`
    INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
    VALUES ('ORDER', $1, 'ORDER_PAID', $2);
  `,[t,JSON.stringify({orderId:t,orderCode:s.order_code,externalPaymentId:i})])}async function J(a,t){const i=await a.query("SELECT status FROM orders WHERE id = $1 FOR UPDATE;",[t]);if(i.rowCount===0)throw new Error("Pedido no encontrado");const r=i.rows[0].status;if(r!==n.PAID)throw new l(`Solo pedidos en estado PAID pueden pasar a preparaci\xF3n. Estado actual: ${r}`);await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[n.IN_PREPARATION,t])}async function Q(a,t){const i=await a.query("SELECT status FROM orders WHERE id = $1 FOR UPDATE;",[t]);if(i.rowCount===0)throw new Error("Pedido no encontrado");const r=i.rows[0].status;if(r!==n.IN_PREPARATION&&r!==n.PAID)throw new l(`Transici\xF3n inv\xE1lida a READY_FOR_PICKUP desde ${r}`);await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[n.READY_FOR_PICKUP,t])}async function B(a,t){const i=await a.query("SELECT id, status, order_code FROM orders WHERE id = $1 FOR UPDATE;",[t]);if(i.rowCount===0)throw new Error("Pedido no encontrado");const r=i.rows[0];if(r.status!==n.READY_FOR_PICKUP&&r.status!==n.PAID&&r.status!==n.IN_PREPARATION)throw new l(`No se puede entregar un pedido en estado ${r.status}`);if(await M(a,t))throw new l("Este pedido ya se entreg\xF3: no se puede volver a entregar.");const s=await a.query("SELECT variant_id, SUM(quantity)::int AS quantity FROM order_items WHERE order_id = $1 GROUP BY variant_id ORDER BY variant_id",[t]),p=new Map((await L(a,t)).map(u=>[u.variantId,u.quantity]));for(const u of s.rows)if((p.get(u.variant_id)||0)<Number(u.quantity))throw new l("Este pedido no tiene su mercader\xEDa reservada (venci\xF3 o se cancel\xF3 antes de cobrarse). Revis\xE1 el stock y aprobalo desde \xABPedidos\xBB antes de entregarlo.");for(const u of s.rows)await U(a,u.variant_id,Number(u.quantity),t,`Entrega f\xEDsica de pedido ${r.order_code}`);await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[n.DELIVERED,t]),await a.query(`
    INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
    VALUES ('ORDER', $1, 'ORDER_DELIVERED', $2);
  `,[t,JSON.stringify({orderId:t,orderCode:r.order_code})])}async function K(a,t,i="Cancelaci\xF3n solicitada"){const r=await a.query("SELECT id, status, order_code FROM orders WHERE id = $1 FOR UPDATE;",[t]);if(r.rowCount===0)throw new Error("Pedido no encontrado");const s=r.rows[0];if(s.status===n.DELIVERED)throw new l("No se puede cancelar un pedido que ya fue entregado f\xEDsicamente");s.status===n.CANCELLED||s.status===n.EXPIRED||(await D(a,t,`Cancelaci\xF3n de pedido ${s.order_code}: ${i}`),await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[n.CANCELLED,t]))}async function X(a,t){const i=await a.query(`
    SELECT id, status, payment_status, order_code
    FROM orders
    WHERE id = $1
    FOR UPDATE;
  `,[t]);if(i.rowCount===0)return!1;const r=i.rows[0];if(r.payment_status===R.APPROVED||r.status===n.PAID)return!1;const s=await a.query("SELECT reconciliation_status, amount_paid FROM orders WHERE id = $1",[t]),p=s.rows[0]?.reconciliation_status,u=parseFloat(s.rows[0]?.amount_paid||"0");return p==="PARTIALLY_PAID"||u>0?(await a.query(`UPDATE orders
       SET status = 'PAYMENT_REVIEW', updated_at = NOW()
       WHERE id = $1`,[t]),await a.query(`INSERT INTO audit_logs (action, details)
       VALUES ('PARTIAL_PAYMENT_TTL_EXPIRED', $1)`,[JSON.stringify({orderId:t,orderCode:r.order_code,amountPaid:u,reason:"Venci\xF3 el TTL de reserva pero el pedido cuenta con pagos parciales acreditados. Mantenida reserva y derivado a revisi\xF3n."})]),!1):r.status!==n.PENDING_PAYMENT?!1:(await D(a,t,`Expiraci\xF3n de TTL orden impaga ${r.order_code}`),await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[n.EXPIRED,t]),!0)}export{l as InvalidOrderStateTransitionError,x as ProductUnavailableError,K as cancelOrder,Y as createOrder,B as deliverOrder,X as expireUnpaidOrder,F as generateOrderCode,G as markOrderPaid,Q as markOrderReady,b as orderCodeFromNumber,J as prepareOrder};
