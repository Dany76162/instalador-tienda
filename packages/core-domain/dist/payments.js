import{OrderStatus as E,PaymentStatus as i,OrderReconciliationStatus as _}from"@mayoristas/shared";import{releaseOrderReservations as Y,wasOrderDelivered as F}from"./inventory.js";class W extends Error{code;constructor(u,n){super(u),this.code=n,this.name="PaymentVerificationError"}}function H(t){if(t.status!==i.APPROVED)return t;const u=Number(t.transactionAmount||0),n=Number(t.transactionAmountRefunded||0),e=String(t.statusDetail||"").toLowerCase();return u>0&&n>=u-.005?{...t,status:i.REFUNDED}:n>.005||e==="partially_refunded"?{...t,status:i.PARTIALLY_REFUNDED}:t}async function J(t,u,n){let e=await u.getPayment(n),p=e.orderId,N=e.orderCode;if(e.externalReference)try{const m=JSON.parse(e.externalReference);p=p||m.orderId,N=N||m.orderCode}catch{p||(p=e.externalReference)}if(p&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(p))&&(p=void 0),N!==void 0&&(typeof N!="string"||N.length>50)&&(N=void 0),!p&&!N)throw new W(`El pago ${n} no posee referencia de pedido asociada en external_reference`,"MISSING_ORDER_REFERENCE");const D=await t.query(`SELECT id, order_code, status, payment_status, reconciliation_status,
            total_amount, currency, customer_id, reservation_expires_at
     FROM orders
     WHERE ${p?"id = $1":"order_code = $1"}
     FOR UPDATE`,[p||N]);if(D.rowCount===0)throw new W(`No se encontr\xF3 el pedido correspondiente a la referencia: ${p||N}`,"ORDER_NOT_FOUND");e=await u.getPayment(n),e=H(e);const s=D.rows[0],a=s.id,d=s.order_code,o=parseFloat(s.total_amount),I=e.transactionAmount||0,S=(e.currencyId||s.currency).toUpperCase(),f=(s.currency||"ARS").toUpperCase(),C=`MP_PAY_${n}`,L=await t.query("SELECT id, status, transaction_amount, refunded_amount, updated_at FROM payments WHERE provider = 'MERCADOPAGO' AND idempotency_key = $1",[C]),$=L.rowCount?L.rows[0]:null,M=e.status===i.REFUNDED||e.status===i.CHARGED_BACK,v=Number(e.transactionAmountRefunded||0),T=M?I:e.status===i.PARTIALLY_REFUNDED?Math.min(I,Math.max(0,v)):0,g=$&&$.status===e.status&&Math.abs(parseFloat($.refunded_amount||"0")-T)<.005;if(S!==f)return await t.query(`INSERT INTO payments (
        order_id, provider, external_payment_id, idempotency_key, status, transaction_amount, currency, raw_payload
      ) VALUES ($1, 'MERCADOPAGO', $2, $3, 'IN_PROCESS', $4, $5, $6)
      ON CONFLICT (tenant_id, idempotency_key) DO UPDATE SET status = 'IN_PROCESS', updated_at = NOW()`,[a,n,C,I,S,JSON.stringify(e.rawPayload||{})]),await t.query(`UPDATE orders
       SET status = 'PAYMENT_REVIEW', reconciliation_status = 'PAYMENT_REVIEW', updated_at = NOW()
       WHERE id = $1`,[a]),await t.query(`INSERT INTO audit_logs (action, details)
       VALUES ('PAYMENT_CURRENCY_MISMATCH', $1)`,[JSON.stringify({orderId:a,orderCode:d,orderCurrency:f,paymentCurrency:S,paymentAmount:I,externalPaymentId:n})]),{success:!1,orderId:a,orderCode:d,paymentId:n,orderStatus:E.PAYMENT_REVIEW,paymentStatus:i.IN_PROCESS,reconciliationStatus:_.PAYMENT_REVIEW,expectedAmount:o,netPaidAmount:0,balanceDue:o,overpaymentAmount:0,actionTaken:"PAYMENT_REVIEW",reason:`Moneda discordante: pedido ${f}, pago recibido ${S}. Requiere revisi\xF3n manual.`};const y=(await t.query(`INSERT INTO payments (
      order_id, provider, external_payment_id, idempotency_key, status, transaction_amount, currency, raw_payload, refunded_amount
    ) VALUES ($1, 'MERCADOPAGO', $2, $3, $4, $5, $6, $7, $8)
    ON CONFLICT (tenant_id, idempotency_key) DO UPDATE
      SET status = EXCLUDED.status,
          transaction_amount = EXCLUDED.transaction_amount,
          raw_payload = EXCLUDED.raw_payload,
          refunded_amount = EXCLUDED.refunded_amount,
          updated_at = NOW()
    RETURNING id`,[a,n,C,e.status,I,S,JSON.stringify(e.rawPayload||{}),T])).rows[0].id;if(e.status===i.APPROVED){const m=typeof e.dateApproved=="string"&&!Number.isNaN(Date.parse(e.dateApproved))?e.dateApproved:null;await t.query("UPDATE payments SET approved_at = COALESCE(approved_at, $2::timestamptz, NOW()) WHERE id = $1",[y,m])}if(T>0&&await x(t,{paymentId:y,orderId:a,refundedAmount:T,chargeback:e.status===i.CHARGED_BACK,rawPayload:e.rawPayload}),g){const c=(await t.query("SELECT status, payment_status, reconciliation_status, amount_paid, balance_due FROM orders WHERE id = $1",[a])).rows[0],R=parseFloat(c?.amount_paid||"0"),l=parseFloat(c?.balance_due||"0"),O=Math.max(0,R-o);return{success:!0,orderId:a,orderCode:d,paymentId:y,orderStatus:c.status,paymentStatus:c.payment_status,reconciliationStatus:c.reconciliation_status,expectedAmount:o,netPaidAmount:R,balanceDue:l,overpaymentAmount:O,actionTaken:"ALREADY_PROCESSED",reason:"El webhook duplicado ya hab\xEDa sido procesado previamente con id\xE9ntico estado."}}const w=await t.query(`SELECT
       COALESCE(SUM(CASE
         WHEN status = 'APPROVED' THEN transaction_amount
         WHEN status = 'PARTIALLY_REFUNDED' THEN GREATEST(transaction_amount - refunded_amount, 0)
         ELSE 0 END), 0) as net_total,
       COALESCE(SUM(CASE
         WHEN status IN ('REFUNDED', 'CHARGED_BACK') THEN transaction_amount
         WHEN status = 'PARTIALLY_REFUNDED' THEN LEAST(refunded_amount, transaction_amount)
         ELSE 0 END), 0) as refunded_total
     FROM payments
     WHERE order_id = $1`,[a]),b=parseFloat(w.rows[0].refunded_total||"0"),r=Math.max(0,parseFloat(w.rows[0].net_total||"0")),A=Math.max(0,o-r),P=Math.max(0,r-o);if(e.status===i.REFUNDED||e.status===i.PARTIALLY_REFUNDED||e.status===i.CHARGED_BACK){const m=[E.SHIPPED,E.DELIVERED,E.READY_FOR_PICKUP,E.IN_PREPARATION,E.PAYMENT_REVIEW].includes(s.status);let c=s.status,R=_.REFUND_REVIEW;return m?(c=E.PAYMENT_REVIEW,R=_.REFUND_REVIEW):r<=.01?(c=E.CANCELLED,R=_.UNPAID,await Y(t,a,`Cancelaci\xF3n por reembolso total del pedido ${d}`)):(c=E.PENDING_PAYMENT,R=_.PARTIALLY_PAID),await t.query(`UPDATE orders
       SET status = $1,
           payment_status = $2,
           reconciliation_status = $3,
           amount_paid = $4,
           balance_due = $5,
           updated_at = NOW()
       WHERE id = $6`,[c,e.status,R,r,A,a]),await t.query(`INSERT INTO audit_logs (action, details)
       VALUES ('PAYMENT_REFUND_RECORDED', $1)`,[JSON.stringify({orderId:a,orderCode:d,externalPaymentId:n,paymentStatus:e.status,refundedTotal:b,netPaid:r,balanceDue:A,previousOrderStatus:s.status,nextOrderStatus:c})]),{success:!0,orderId:a,orderCode:d,paymentId:y,orderStatus:c,paymentStatus:e.status,reconciliationStatus:R,expectedAmount:o,netPaidAmount:r,balanceDue:A,overpaymentAmount:P,actionTaken:"REFUND_REVIEW",reason:`Reembolso o contracargo registrado (${e.status}). Monto neto restante: $${r}.`}}if(e.status!==i.APPROVED){const m=r>0?_.PARTIALLY_PAID:_.UNPAID;return r>=o-.01||await t.query(`UPDATE orders
         SET payment_status = CASE WHEN $3::numeric > 0 THEN payment_status ELSE $1 END,
             reconciliation_status = $2,
             amount_paid = $3,
             balance_due = $4,
             updated_at = NOW()
         WHERE id = $5`,[e.status,m,r,A,a]),{success:!1,orderId:a,orderCode:d,paymentId:y,orderStatus:s.status,paymentStatus:e.status,reconciliationStatus:m,expectedAmount:o,netPaidAmount:r,balanceDue:A,overpaymentAmount:P,actionTaken:"IGNORED",reason:`El pago se encuentra en estado no aprobado: ${e.status}. No computa para cancelaci\xF3n de saldo.`}}if(s.status===E.EXPIRED||s.status===E.CANCELLED)return await t.query(`UPDATE orders
       SET status = 'PAYMENT_REVIEW',
           payment_status = 'APPROVED',
           reconciliation_status = 'PAYMENT_REVIEW',
           amount_paid = $1,
           balance_due = $2,
           updated_at = NOW()
       WHERE id = $3`,[r,A,a]),await t.query(`INSERT INTO audit_logs (action, details)
       VALUES ('LATE_PAYMENT_ON_EXPIRED_ORDER', $1)`,[JSON.stringify({orderId:a,orderCode:d,previousStatus:s.status,externalPaymentId:n,amountPaid:r})]),{success:!1,orderId:a,orderCode:d,paymentId:y,orderStatus:E.PAYMENT_REVIEW,paymentStatus:i.APPROVED,reconciliationStatus:_.PAYMENT_REVIEW,expectedAmount:o,netPaidAmount:r,balanceDue:A,overpaymentAmount:P,actionTaken:"PAYMENT_REVIEW",reason:`Pago recibido para pedido en estado ${s.status}. Stock liberado previamente; requiere resoluci\xF3n administrativa.`};if(s.status===E.PAYMENT_REVIEW){const m=await F(t,a),c=A<=.01,R=m&&c&&P<=.01,l=R?E.DELIVERED:E.PAYMENT_REVIEW,O=R?_.PAID:m?_.REFUND_REVIEW:_.PAYMENT_REVIEW;return await t.query(`UPDATE orders
       SET status = $1, payment_status = 'APPROVED', reconciliation_status = $2,
           amount_paid = $3, balance_due = $4, updated_at = NOW()
       WHERE id = $5`,[l,O,r,A,a]),await t.query("INSERT INTO audit_logs (action, details) VALUES ('PAYMENT_ON_ORDER_IN_REVIEW', $1)",[JSON.stringify({orderId:a,orderCode:d,externalPaymentId:n,netPaid:r,balanceDue:A,overpayment:P,delivered:m,nextStatus:l})]),{success:!0,orderId:a,orderCode:d,paymentId:y,orderStatus:l,paymentStatus:i.APPROVED,reconciliationStatus:O,expectedAmount:o,netPaidAmount:r,balanceDue:A,overpaymentAmount:P,actionTaken:R?"PAID":"PAYMENT_REVIEW",reason:R?"El cobro volvi\xF3 a cubrir el total de un pedido ya entregado: se conserva como entregado.":"El pedido est\xE1 en revisi\xF3n: el cobro se registr\xF3 y queda a resolver por el administrador."}}if(r>.01&&r<o-.01)return await t.query(`UPDATE orders
       SET status = 'PENDING_PAYMENT',
           payment_status = 'PARTIALLY_REFUNDED', -- Indica estado compuesto de cobro en tabla orders
           reconciliation_status = 'PARTIALLY_PAID',
           amount_paid = $1,
           balance_due = $2,
           updated_at = NOW()
       WHERE id = $3`,[r,A,a]),{success:!0,orderId:a,orderCode:d,paymentId:y,orderStatus:E.PENDING_PAYMENT,paymentStatus:i.APPROVED,reconciliationStatus:_.PARTIALLY_PAID,expectedAmount:o,netPaidAmount:r,balanceDue:A,overpaymentAmount:0,actionTaken:"PARTIALLY_PAID",reason:`Pago parcial acreditado. Monto neto acumulado: $${r}, saldo restante: $${A}.`};if(r>o+.01)return await t.query(`UPDATE orders
       SET status = 'PAYMENT_REVIEW',
           payment_status = 'APPROVED',
           reconciliation_status = 'OVERPAID',
           amount_paid = $1,
           balance_due = 0,
           updated_at = NOW()
       WHERE id = $2`,[r,a]),await t.query(`INSERT INTO audit_logs (action, details)
       VALUES ('OVERPAYMENT_DETECTED', $1)`,[JSON.stringify({orderId:a,orderCode:d,orderTotal:o,netPaid:r,overpayment:P,externalPaymentId:n})]),{success:!0,orderId:a,orderCode:d,paymentId:y,orderStatus:E.PAYMENT_REVIEW,paymentStatus:i.APPROVED,reconciliationStatus:_.OVERPAID,expectedAmount:o,netPaidAmount:r,balanceDue:0,overpaymentAmount:P,actionTaken:"PAYMENT_REVIEW",reason:`Sobrepago detectado: pedido $${o}, pagado acumulado $${r}. Excedente de $${P} requiere resoluci\xF3n comercial.`};const V=["PAID","IN_PREPARATION","READY_FOR_PICKUP","SHIPPED","DELIVERED"].includes(s.status);return await t.query(`UPDATE orders
     SET status = CASE WHEN $3::boolean THEN status ELSE 'PAID' END,
         payment_status = 'APPROVED',
         reconciliation_status = 'PAID',
         amount_paid = $1,
         balance_due = 0,
         reservation_expires_at = NULL,
         updated_at = NOW()
     WHERE id = $2`,[o,a,V]),V?{success:!0,orderId:a,orderCode:d,paymentId:y,orderStatus:s.status,paymentStatus:i.APPROVED,reconciliationStatus:_.PAID,expectedAmount:o,netPaidAmount:o,balanceDue:0,overpaymentAmount:0,actionTaken:"PAID",reason:"Pago total conciliado. El pedido ya estaba confirmado: se conserva su estado."}:(await t.query(`INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
     VALUES ('ORDER', $1, 'ORDER_PAID', $2)`,[a,JSON.stringify({orderId:a,orderCode:d,paymentId:y,externalPaymentId:n,totalAmount:o,customerId:s.customer_id})]),{success:!0,orderId:a,orderCode:d,paymentId:y,orderStatus:E.PAID,paymentStatus:i.APPROVED,reconciliationStatus:_.PAID,expectedAmount:o,netPaidAmount:o,balanceDue:0,overpaymentAmount:0,actionTaken:"PAID",reason:"Pago total acreditado y conciliado con \xE9xito."})}const U=t=>typeof t=="string"&&!Number.isNaN(Date.parse(t))?new Date(t).toISOString():null;async function x(t,u){const n=u.rawPayload&&typeof u.rawPayload=="object"?u.rawPayload:{},e=Array.isArray(n.refunds)?n.refunds:[];for(const D of e){const s=Math.round(Number(D?.amount)*100)/100,a=D?.id!==void 0&&D?.id!==null?String(D.id).slice(0,64):null;if(!a||!(s>0))continue;const d=U(D?.date_created);await t.query(`INSERT INTO payment_refund_events (payment_id, order_id, kind, amount, effective_at, date_source, external_refund_id)
       VALUES ($1, $2, 'REFUND', $3, COALESCE($4::timestamptz, NOW()), $5, $6)
       ON CONFLICT (payment_id, external_refund_id) WHERE external_refund_id IS NOT NULL DO NOTHING`,[u.paymentId,u.orderId,s,d,d?"PROVEEDOR":"REGISTRO",a])}const p=await t.query("SELECT COALESCE(SUM(amount), 0) AS total FROM payment_refund_events WHERE payment_id = $1",[u.paymentId]),N=Math.round((u.refundedAmount-parseFloat(p.rows[0].total))*100)/100;if(N>.005){const D=u.chargeback?U(n.date_last_updated):null;await t.query(`INSERT INTO payment_refund_events (payment_id, order_id, kind, amount, effective_at, date_source)
       VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, NOW()), $6)`,[u.paymentId,u.orderId,u.chargeback?"CHARGEBACK":"REFUND",N,D,D?"PROVEEDOR":"REGISTRO"])}}export{W as PaymentVerificationError,H as normalizeRefundState,x as recordRefundEvents,J as verifyAndApplyPayment};
