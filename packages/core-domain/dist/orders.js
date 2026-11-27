import{reservationMinutesFor as h}from"./payment-options.js";import{OrderStatus as s,PaymentStatus as w}from"@mayoristas/shared";import{reserveStock as g,releaseOrderReservations as D,deliverOrderStock as U}from"./inventory.js";import{calculateCommercialPrice as C}from"./commercial-rules.js";class l extends Error{constructor(t){super(t),this.name="InvalidOrderStateTransitionError"}}async function L(a){const t=await a.query("SELECT nextval('order_code_seq') as val;"),o=parseInt(t.rows[0].val,10),r=Math.floor((o-1001)/9e3),n=String.fromCharCode(65+r%26),c=1001+(o-1001)%9e3;return`${n}-${c}`}async function V(a,t){if(!t.items||t.items.length===0)throw new Error("El pedido debe incluir al menos un \xEDtem");const o=await L(a),r=h(t.paymentMethod),n=new Date(Date.now()+r*60*1e3),c=[];let E=0;const N=t.items.filter(e=>e.saleMode!=="CURVE"&&e.variantId).map(e=>e.variantId),I=new Map;if(N.length>0){const e=await a.query("SELECT id, product_id FROM product_variants WHERE id = ANY($1::uuid[])",[N]);for(const u of e.rows)I.set(u.id,u.product_id)}const R=new Map;for(const e of t.items)if(e.saleMode!=="CURVE"&&e.variantId){const u=I.get(e.variantId);if(u){const i=R.get(u)||0;R.set(u,i+e.quantity)}}for(const e of t.items)if(e.saleMode==="CURVE"&&e.curveId){const u=await a.query(`
        SELECT c.*, p.id as product_id, p.name as product_name, p.wholesale_price
        FROM product_curves c
        JOIN products p ON c.product_id = p.id
        WHERE c.id = $1 AND c.is_active = true
      `,[e.curveId]);if(u.rowCount===0)throw new Error(`Curva no encontrada o inactiva: ${e.curveId}`);const i=u.rows[0],v=await a.query(`
        SELECT ci.*, v.sku, v.size, v.color_name, v.attribute_values, v.id as v_id
        FROM product_curve_items ci
        LEFT JOIN product_variants v ON ci.variant_id = v.id
        WHERE ci.curve_id = $1
      `,[e.curveId]);if(v.rowCount===0)throw new Error(`La curva ${i.name} no tiene \xEDtems configurados`);const d=await C(a,{productId:i.product_id,quantity:e.quantity,saleMode:"CURVE",curveId:e.curveId,dateTime:t.dateTime}),f=e.quantity,S=Number((d.appliedUnitPrice*i.total_units*f).toFixed(2));E+=S;for(const p of v.rows){let P=p.variant_id,A=p.sku,y=p.size,$=p.color_name||"UNICO",O=p.attribute_values||{size:y,color:$};if(!P){const _=await a.query(`
            SELECT id, sku, size, color_name, attribute_values
            FROM product_variants
            WHERE product_id = $1 AND size = $2
            LIMIT 1
          `,[i.product_id,p.size]);if(_.rowCount&&_.rowCount>0)P=_.rows[0].id,A=_.rows[0].sku,y=_.rows[0].size,$=_.rows[0].color_name,O=_.rows[0].attribute_values;else throw new Error(`No se encontr\xF3 variante para el talle ${p.size} de la curva ${i.name}`)}const T=p.quantity*f,q=Number((d.appliedUnitPrice*T).toFixed(2));c.push({variantId:P,productName:i.product_name,sku:A,size:y,colorName:$,quantity:T,unitPrice:d.baseUnitPrice,appliedUnitPrice:d.appliedUnitPrice,subtotal:q,discountAmount:Number((d.discountPerUnit*T).toFixed(2)),saleMode:"CURVE",curveId:e.curveId,promotionId:d.promotionApplied?.id,attributeValues:O,ruleApplied:d.ruleExplanation})}}else{if(!e.variantId)throw new Error("variantId es requerido para compras fuera de curva");const u=await a.query(`
        SELECT v.id as variant_id, v.sku, v.size, v.color_name, v.attribute_values,
               p.id as product_id, p.name as product_name, p.wholesale_price, p.base_price, p.min_wholesale_units
        FROM product_variants v
        JOIN products p ON v.product_id = p.id
        WHERE v.id = $1
      `,[e.variantId]);if(u.rowCount===0)throw new Error(`Variante no encontrada: ${e.variantId}`);const i=u.rows[0],v=R.get(i.product_id)||e.quantity,d=await C(a,{productId:i.product_id,variantId:i.variant_id,quantity:e.quantity,aggregateProductQuantity:v,saleMode:e.saleMode||"UNIT",dateTime:t.dateTime});if(!d.isMinimumSatisfied)throw new Error(d.validationError||`La compra m\xEDnima es de ${d.minimumUnitsRequired} unidades`);E+=d.total,c.push({variantId:i.variant_id,productName:i.product_name,sku:i.sku,size:i.size,colorName:i.color_name,quantity:e.quantity,unitPrice:d.baseUnitPrice,appliedUnitPrice:d.appliedUnitPrice,subtotal:d.total,discountAmount:d.totalDiscount,saleMode:e.saleMode||"UNIT",promotionId:d.promotionApplied?.id,attributeValues:i.attribute_values||{size:i.size,color:i.color_name},ruleApplied:d.ruleExplanation})}const m=(await a.query(`
    INSERT INTO orders (
      order_code, customer_id, status, payment_status,
      reconciliation_status, total_amount, amount_paid, balance_due,
      currency, shipping_type, shipping_address,
      reservation_expires_at, notes, payment_method
    ) VALUES ($1, $2, $3, $4, 'UNPAID', $5, 0, $5, 'ARS', $6, $7, $8, $9, $10)
    RETURNING id, order_code, status, payment_status, total_amount, reservation_expires_at;
  `,[o,t.customerId,s.PENDING_PAYMENT,w.PENDING,E.toFixed(2),t.shippingType||"PICKUP",t.shippingAddress?JSON.stringify(t.shippingAddress):null,n,t.notes||null,t.paymentMethod||null])).rows[0].id;for(const e of c)await a.query(`
      INSERT INTO order_items (
        order_id, variant_id, product_name_snapshot, sku_snapshot,
        size_snapshot, color_name_snapshot, quantity, unit_price, subtotal,
        sale_mode_snapshot, applied_unit_price, discount_amount,
        promotion_id_snapshot, curve_id_snapshot, pack_id_snapshot,
        attribute_values_snapshot, rule_applied_snapshot
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17);
    `,[m,e.variantId,e.productName,e.sku,e.size,e.colorName,e.quantity,e.unitPrice.toFixed(2),e.subtotal.toFixed(2),e.saleMode,e.appliedUnitPrice.toFixed(2),e.discountAmount.toFixed(2),e.promotionId||null,e.curveId||null,e.packId||null,JSON.stringify(e.attributeValues),e.ruleApplied||null]),await g(a,e.variantId,e.quantity,m,`Reserva preventiva orden ${o}`);return{id:m,orderId:m,orderCode:o,status:s.PENDING_PAYMENT,paymentStatus:w.PENDING,totalAmount:E,reservationExpiresAt:n}}async function H(a,t,o){const r=await a.query(`
    SELECT id, status, payment_status, order_code
    FROM orders
    WHERE id = $1
    FOR UPDATE
  `,[t]);if(r.rowCount===0)throw new Error(`Pedido no encontrado: ${t}`);const n=r.rows[0];if(n.status===s.CANCELLED||n.status===s.EXPIRED)throw new l(`No se puede pagar un pedido ${n.status}`);await a.query(`
    UPDATE orders
    SET status = $1, payment_status = $2, reservation_expires_at = NULL,
        reconciliation_status = 'PAID', amount_paid = total_amount, balance_due = 0, updated_at = NOW()
    WHERE id = $3
  `,[s.PAID,w.APPROVED,t]),await a.query(`
    INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
    VALUES ('ORDER', $1, 'ORDER_PAID', $2);
  `,[t,JSON.stringify({orderId:t,orderCode:n.order_code,externalPaymentId:o})])}async function k(a,t){const o=await a.query("SELECT status FROM orders WHERE id = $1 FOR UPDATE;",[t]);if(o.rowCount===0)throw new Error("Pedido no encontrado");const r=o.rows[0].status;if(r!==s.PAID)throw new l(`Solo pedidos en estado PAID pueden pasar a preparaci\xF3n. Estado actual: ${r}`);await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[s.IN_PREPARATION,t])}async function z(a,t){const o=await a.query("SELECT status FROM orders WHERE id = $1 FOR UPDATE;",[t]);if(o.rowCount===0)throw new Error("Pedido no encontrado");const r=o.rows[0].status;if(r!==s.IN_PREPARATION&&r!==s.PAID)throw new l(`Transici\xF3n inv\xE1lida a READY_FOR_PICKUP desde ${r}`);await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[s.READY_FOR_PICKUP,t])}async function Y(a,t){const o=await a.query("SELECT id, status, order_code FROM orders WHERE id = $1 FOR UPDATE;",[t]);if(o.rowCount===0)throw new Error("Pedido no encontrado");const r=o.rows[0];if(r.status!==s.READY_FOR_PICKUP&&r.status!==s.PAID&&r.status!==s.IN_PREPARATION)throw new l(`No se puede entregar un pedido en estado ${r.status}`);const n=await a.query(`
    SELECT variant_id, quantity FROM order_items WHERE order_id = $1;
  `,[t]);for(const c of n.rows)await U(a,c.variant_id,c.quantity,t,`Entrega f\xEDsica de pedido ${r.order_code}`);await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[s.DELIVERED,t]),await a.query(`
    INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
    VALUES ('ORDER', $1, 'ORDER_DELIVERED', $2);
  `,[t,JSON.stringify({orderId:t,orderCode:r.order_code})])}async function J(a,t,o="Cancelaci\xF3n solicitada"){const r=await a.query("SELECT id, status, order_code FROM orders WHERE id = $1 FOR UPDATE;",[t]);if(r.rowCount===0)throw new Error("Pedido no encontrado");const n=r.rows[0];if(n.status===s.DELIVERED)throw new l("No se puede cancelar un pedido que ya fue entregado f\xEDsicamente");n.status===s.CANCELLED||n.status===s.EXPIRED||(await D(a,t,`Cancelaci\xF3n de pedido ${n.order_code}: ${o}`),await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[s.CANCELLED,t]))}async function G(a,t){const o=await a.query(`
    SELECT id, status, payment_status, order_code
    FROM orders
    WHERE id = $1
    FOR UPDATE;
  `,[t]);if(o.rowCount===0)return!1;const r=o.rows[0];if(r.payment_status===w.APPROVED||r.status===s.PAID)return!1;const n=await a.query("SELECT reconciliation_status, amount_paid FROM orders WHERE id = $1",[t]),c=n.rows[0]?.reconciliation_status,E=parseFloat(n.rows[0]?.amount_paid||"0");return c==="PARTIALLY_PAID"||E>0?(await a.query(`UPDATE orders
       SET status = 'PAYMENT_REVIEW', updated_at = NOW()
       WHERE id = $1`,[t]),await a.query(`INSERT INTO audit_logs (action, details)
       VALUES ('PARTIAL_PAYMENT_TTL_EXPIRED', $1)`,[JSON.stringify({orderId:t,orderCode:r.order_code,amountPaid:E,reason:"Venci\xF3 el TTL de reserva pero el pedido cuenta con pagos parciales acreditados. Mantenida reserva y derivado a revisi\xF3n."})]),!1):r.status!==s.PENDING_PAYMENT?!1:(await D(a,t,`Expiraci\xF3n de TTL orden impaga ${r.order_code}`),await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[s.EXPIRED,t]),!0)}export{l as InvalidOrderStateTransitionError,J as cancelOrder,V as createOrder,Y as deliverOrder,G as expireUnpaidOrder,L as generateOrderCode,H as markOrderPaid,z as markOrderReady,k as prepareOrder};
