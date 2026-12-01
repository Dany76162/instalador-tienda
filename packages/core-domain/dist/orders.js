import{reservationMinutesFor as q}from"./payment-options.js";import{OrderStatus as i,PaymentStatus as R}from"@mayoristas/shared";import{reserveStock as g,releaseOrderReservations as C,deliverOrderStock as U}from"./inventory.js";import{calculateCommercialPrice as S}from"./commercial-rules.js";class m extends Error{constructor(e){super(e),this.name="InvalidOrderStateTransitionError"}}async function L(a){const e=await a.query("SELECT nextval('order_code_seq') as val;"),s=parseInt(e.rows[0].val,10),r=Math.floor((s-1001)/9e3),n=String.fromCharCode(65+r%26),c=1001+(s-1001)%9e3;return`${n}-${c}`}async function V(a,e){if(!e.items||e.items.length===0)throw new Error("El pedido debe incluir al menos un \xEDtem");const s=await L(a),r=q(e.paymentMethod),n=new Date(Date.now()+r*60*1e3),c=[];let _=0;const f=e.items.filter(t=>t.saleMode!=="CURVE"&&t.variantId).map(t=>t.variantId),A=new Map;if(f.length>0){const t=await a.query("SELECT id, product_id FROM product_variants WHERE id = ANY($1::uuid[])",[f]);for(const u of t.rows)A.set(u.id,u.product_id)}const y=new Map;for(const t of e.items)if(t.saleMode!=="CURVE"&&t.variantId){const u=A.get(t.variantId);if(u){const o=y.get(u)||0;y.set(u,o+t.quantity)}}for(const t of e.items)if(t.saleMode==="CURVE"&&t.curveId){const u=await a.query(`
        SELECT c.*, p.id as product_id, p.name as product_name, p.wholesale_price
        FROM product_curves c
        JOIN products p ON c.product_id = p.id
        WHERE c.id = $1 AND c.is_active = true
      `,[t.curveId]);if(u.rowCount===0)throw new Error(`Curva no encontrada o inactiva: ${t.curveId}`);const o=u.rows[0],w=await a.query(`
        SELECT ci.*, v.sku, v.size, v.color_name, v.attribute_values, v.id as v_id
        FROM product_curve_items ci
        LEFT JOIN product_variants v ON ci.variant_id = v.id
        WHERE ci.curve_id = $1
      `,[t.curveId]);if(w.rowCount===0)throw new Error(`La curva ${o.name} no tiene \xEDtems configurados`);const d=await S(a,{productId:o.product_id,quantity:t.quantity,saleMode:"CURVE",curveId:t.curveId,dateTime:e.dateTime}),l=t.quantity,P=Number((d.appliedUnitPrice*o.total_units*l).toFixed(2));_+=P;for(const p of w.rows){let $=p.variant_id,O=p.sku,N=p.size,T=p.color_name||"UNICO",D=p.attribute_values||{size:N,color:T};if(!$){const E=await a.query(`
            SELECT id, sku, size, color_name, attribute_values
            FROM product_variants
            WHERE product_id = $1 AND size = $2
            LIMIT 1
          `,[o.product_id,p.size]);if(E.rowCount&&E.rowCount>0)$=E.rows[0].id,O=E.rows[0].sku,N=E.rows[0].size,T=E.rows[0].color_name,D=E.rows[0].attribute_values;else throw new Error(`No se encontr\xF3 variante para el talle ${p.size} de la curva ${o.name}`)}const I=p.quantity*l,h=Number((d.appliedUnitPrice*I).toFixed(2));c.push({variantId:$,productName:o.product_name,sku:O,size:N,colorName:T,quantity:I,unitPrice:d.baseUnitPrice,appliedUnitPrice:d.appliedUnitPrice,subtotal:h,discountAmount:Number((d.discountPerUnit*I).toFixed(2)),saleMode:"CURVE",curveId:t.curveId,promotionId:d.promotionApplied?.id,attributeValues:D,ruleApplied:d.ruleExplanation})}}else{if(!t.variantId)throw new Error("variantId es requerido para compras fuera de curva");const u=await a.query(`
        SELECT v.id as variant_id, v.sku, v.size, v.color_name, v.attribute_values,
               p.id as product_id, p.name as product_name, p.wholesale_price, p.base_price, p.min_wholesale_units,
               p.sale_unit_name, p.sale_unit_size, p.sale_unit_mixable, p.sale_unit_loose
        FROM product_variants v
        JOIN products p ON v.product_id = p.id
        WHERE v.id = $1
      `,[t.variantId]);if(u.rowCount===0)throw new Error(`Variante no encontrada: ${t.variantId}`);const o=u.rows[0],w=y.get(o.product_id)||t.quantity,d=await S(a,{productId:o.product_id,variantId:o.variant_id,quantity:t.quantity,aggregateProductQuantity:w,saleMode:t.saleMode||"UNIT",dateTime:e.dateTime});if(!d.isMinimumSatisfied)throw new Error(d.validationError||`La compra m\xEDnima es de ${d.minimumUnitsRequired} unidades`);_+=d.total;const l=Number(o.sale_unit_size)||1,P=!!o.sale_unit_name&&l>=2&&o.sale_unit_mixable!==!0&&o.sale_unit_loose!==!0&&t.quantity%l===0;c.push({variantId:o.variant_id,productName:o.product_name,sku:o.sku,size:o.size,colorName:o.color_name,quantity:t.quantity,unitPrice:d.baseUnitPrice,appliedUnitPrice:d.appliedUnitPrice,subtotal:d.total,discountAmount:d.totalDiscount,saleMode:t.saleMode||"UNIT",promotionId:d.promotionApplied?.id,attributeValues:o.attribute_values||{size:o.size,color:o.color_name},ruleApplied:d.ruleExplanation,...P?{packName:String(o.sale_unit_name),packSize:l}:{}})}const v=(await a.query(`
    INSERT INTO orders (
      order_code, customer_id, status, payment_status,
      reconciliation_status, total_amount, amount_paid, balance_due,
      currency, shipping_type, shipping_address,
      reservation_expires_at, notes, payment_method
    ) VALUES ($1, $2, $3, $4, 'UNPAID', $5, 0, $5, 'ARS', $6, $7, $8, $9, $10)
    RETURNING id, order_code, status, payment_status, total_amount, reservation_expires_at;
  `,[s,e.customerId,i.PENDING_PAYMENT,R.PENDING,_.toFixed(2),e.shippingType||"PICKUP",e.shippingAddress?JSON.stringify(e.shippingAddress):null,n,e.notes||null,e.paymentMethod||null])).rows[0].id;for(const t of c)await a.query(`
      INSERT INTO order_items (
        order_id, variant_id, product_name_snapshot, sku_snapshot,
        size_snapshot, color_name_snapshot, quantity, unit_price, subtotal,
        sale_mode_snapshot, applied_unit_price, discount_amount,
        promotion_id_snapshot, curve_id_snapshot, pack_id_snapshot,
        attribute_values_snapshot, rule_applied_snapshot,
        sale_unit_name_snapshot, sale_unit_size_snapshot
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19);
    `,[v,t.variantId,t.productName,t.sku,t.size,t.colorName,t.quantity,t.unitPrice.toFixed(2),t.subtotal.toFixed(2),t.saleMode,t.appliedUnitPrice.toFixed(2),t.discountAmount.toFixed(2),t.promotionId||null,t.curveId||null,t.packId||null,JSON.stringify(t.attributeValues),t.ruleApplied||null,t.packName||null,t.packSize||null]),await g(a,t.variantId,t.quantity,v,`Reserva preventiva orden ${s}`);return{id:v,orderId:v,orderCode:s,status:i.PENDING_PAYMENT,paymentStatus:R.PENDING,totalAmount:_,reservationExpiresAt:n}}async function k(a,e,s){const r=await a.query(`
    SELECT id, status, payment_status, order_code
    FROM orders
    WHERE id = $1
    FOR UPDATE
  `,[e]);if(r.rowCount===0)throw new Error(`Pedido no encontrado: ${e}`);const n=r.rows[0];if(n.status===i.CANCELLED||n.status===i.EXPIRED)throw new m(`No se puede pagar un pedido ${n.status}`);await a.query(`
    UPDATE orders
    SET status = $1, payment_status = $2, reservation_expires_at = NULL,
        reconciliation_status = 'PAID', amount_paid = total_amount, balance_due = 0, updated_at = NOW()
    WHERE id = $3
  `,[i.PAID,R.APPROVED,e]),await a.query(`
    INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
    VALUES ('ORDER', $1, 'ORDER_PAID', $2);
  `,[e,JSON.stringify({orderId:e,orderCode:n.order_code,externalPaymentId:s})])}async function z(a,e){const s=await a.query("SELECT status FROM orders WHERE id = $1 FOR UPDATE;",[e]);if(s.rowCount===0)throw new Error("Pedido no encontrado");const r=s.rows[0].status;if(r!==i.PAID)throw new m(`Solo pedidos en estado PAID pueden pasar a preparaci\xF3n. Estado actual: ${r}`);await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[i.IN_PREPARATION,e])}async function H(a,e){const s=await a.query("SELECT status FROM orders WHERE id = $1 FOR UPDATE;",[e]);if(s.rowCount===0)throw new Error("Pedido no encontrado");const r=s.rows[0].status;if(r!==i.IN_PREPARATION&&r!==i.PAID)throw new m(`Transici\xF3n inv\xE1lida a READY_FOR_PICKUP desde ${r}`);await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[i.READY_FOR_PICKUP,e])}async function Y(a,e){const s=await a.query("SELECT id, status, order_code FROM orders WHERE id = $1 FOR UPDATE;",[e]);if(s.rowCount===0)throw new Error("Pedido no encontrado");const r=s.rows[0];if(r.status!==i.READY_FOR_PICKUP&&r.status!==i.PAID&&r.status!==i.IN_PREPARATION)throw new m(`No se puede entregar un pedido en estado ${r.status}`);const n=await a.query(`
    SELECT variant_id, quantity FROM order_items WHERE order_id = $1;
  `,[e]);for(const c of n.rows)await U(a,c.variant_id,c.quantity,e,`Entrega f\xEDsica de pedido ${r.order_code}`);await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[i.DELIVERED,e]),await a.query(`
    INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
    VALUES ('ORDER', $1, 'ORDER_DELIVERED', $2);
  `,[e,JSON.stringify({orderId:e,orderCode:r.order_code})])}async function J(a,e,s="Cancelaci\xF3n solicitada"){const r=await a.query("SELECT id, status, order_code FROM orders WHERE id = $1 FOR UPDATE;",[e]);if(r.rowCount===0)throw new Error("Pedido no encontrado");const n=r.rows[0];if(n.status===i.DELIVERED)throw new m("No se puede cancelar un pedido que ya fue entregado f\xEDsicamente");n.status===i.CANCELLED||n.status===i.EXPIRED||(await C(a,e,`Cancelaci\xF3n de pedido ${n.order_code}: ${s}`),await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[i.CANCELLED,e]))}async function G(a,e){const s=await a.query(`
    SELECT id, status, payment_status, order_code
    FROM orders
    WHERE id = $1
    FOR UPDATE;
  `,[e]);if(s.rowCount===0)return!1;const r=s.rows[0];if(r.payment_status===R.APPROVED||r.status===i.PAID)return!1;const n=await a.query("SELECT reconciliation_status, amount_paid FROM orders WHERE id = $1",[e]),c=n.rows[0]?.reconciliation_status,_=parseFloat(n.rows[0]?.amount_paid||"0");return c==="PARTIALLY_PAID"||_>0?(await a.query(`UPDATE orders
       SET status = 'PAYMENT_REVIEW', updated_at = NOW()
       WHERE id = $1`,[e]),await a.query(`INSERT INTO audit_logs (action, details)
       VALUES ('PARTIAL_PAYMENT_TTL_EXPIRED', $1)`,[JSON.stringify({orderId:e,orderCode:r.order_code,amountPaid:_,reason:"Venci\xF3 el TTL de reserva pero el pedido cuenta con pagos parciales acreditados. Mantenida reserva y derivado a revisi\xF3n."})]),!1):r.status!==i.PENDING_PAYMENT?!1:(await C(a,e,`Expiraci\xF3n de TTL orden impaga ${r.order_code}`),await a.query("UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2;",[i.EXPIRED,e]),!0)}export{m as InvalidOrderStateTransitionError,J as cancelOrder,V as createOrder,Y as deliverOrder,G as expireUnpaidOrder,L as generateOrderCode,k as markOrderPaid,H as markOrderReady,z as prepareOrder};
