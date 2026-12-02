import{OrderStatus as s,PaymentStatus as d,OrderReconciliationStatus as c}from"@mayoristas/shared";import{releaseOrderReservations as g,wasOrderDelivered as b}from"./inventory.js";class M extends Error{code;constructor(D,n){super(D),this.code=n,this.name="PaymentVerificationError"}}function F(e){if(e.status!==d.APPROVED)return e;const D=Number(e.transactionAmount||0),n=Number(e.transactionAmountRefunded||0),t=String(e.statusDetail||"").toLowerCase();return D>0&&n>=D-.005?{...e,status:d.REFUNDED}:n>.005||t==="partially_refunded"?{...e,status:d.PARTIALLY_REFUNDED}:e}async function k(e,D,n){let t=await D.getPayment(n),m=t.orderId,P=t.orderCode;if(t.externalReference)try{const _=JSON.parse(t.externalReference);m=m||_.orderId,P=P||_.orderCode}catch{m||(m=t.externalReference)}if(m&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(m))&&(m=void 0),P!==void 0&&(typeof P!="string"||P.length>50)&&(P=void 0),!m&&!P)throw new M(`El pago ${n} no posee referencia de pedido asociada en external_reference`,"MISSING_ORDER_REFERENCE");const $=await e.query(`SELECT id, order_code, status, payment_status, reconciliation_status,
            total_amount, currency, customer_id, reservation_expires_at
     FROM orders
     WHERE ${m?"id = $1":"order_code = $1"}
     FOR UPDATE`,[m||P]);if($.rowCount===0)throw new M(`No se encontr\xF3 el pedido correspondiente a la referencia: ${m||P}`,"ORDER_NOT_FOUND");t=await D.getPayment(n),t=F(t);const u=$.rows[0],a=u.id,i=u.order_code,o=parseFloat(u.total_amount),y=t.transactionAmount||0,I=(t.currencyId||u.currency).toUpperCase(),l=(u.currency||"ARS").toUpperCase(),O=`MP_PAY_${n}`,f=await e.query("SELECT id, status, transaction_amount, refunded_amount, updated_at FROM payments WHERE provider = 'MERCADOPAGO' AND idempotency_key = $1",[O]),C=f.rowCount?f.rows[0]:null,U=t.status===d.REFUNDED||t.status===d.CHARGED_BACK,v=Number(t.transactionAmountRefunded||0),L=U?y:t.status===d.PARTIALLY_REFUNDED?Math.min(y,Math.max(0,v)):0,w=C&&C.status===t.status&&Math.abs(parseFloat(C.refunded_amount||"0")-L)<.005;if(I!==l)return await e.query(`INSERT INTO payments (
        order_id, provider, external_payment_id, idempotency_key, status, transaction_amount, currency, raw_payload
      ) VALUES ($1, 'MERCADOPAGO', $2, $3, 'IN_PROCESS', $4, $5, $6)
      ON CONFLICT (idempotency_key) DO UPDATE SET status = 'IN_PROCESS', updated_at = NOW()`,[a,n,O,y,I,JSON.stringify(t.rawPayload||{})]),await e.query(`UPDATE orders
       SET status = 'PAYMENT_REVIEW', reconciliation_status = 'PAYMENT_REVIEW', updated_at = NOW()
       WHERE id = $1`,[a]),await e.query(`INSERT INTO audit_logs (action, details)
       VALUES ('PAYMENT_CURRENCY_MISMATCH', $1)`,[JSON.stringify({orderId:a,orderCode:i,orderCurrency:l,paymentCurrency:I,paymentAmount:y,externalPaymentId:n})]),{success:!1,orderId:a,orderCode:i,paymentId:n,orderStatus:s.PAYMENT_REVIEW,paymentStatus:d.IN_PROCESS,reconciliationStatus:c.PAYMENT_REVIEW,expectedAmount:o,netPaidAmount:0,balanceDue:o,overpaymentAmount:0,actionTaken:"PAYMENT_REVIEW",reason:`Moneda discordante: pedido ${l}, pago recibido ${I}. Requiere revisi\xF3n manual.`};const R=(await e.query(`INSERT INTO payments (
      order_id, provider, external_payment_id, idempotency_key, status, transaction_amount, currency, raw_payload, refunded_amount
    ) VALUES ($1, 'MERCADOPAGO', $2, $3, $4, $5, $6, $7, $8)
    ON CONFLICT (idempotency_key) DO UPDATE
      SET status = EXCLUDED.status,
          transaction_amount = EXCLUDED.transaction_amount,
          raw_payload = EXCLUDED.raw_payload,
          refunded_amount = EXCLUDED.refunded_amount,
          updated_at = NOW()
    RETURNING id`,[a,n,O,t.status,y,I,JSON.stringify(t.rawPayload||{}),L])).rows[0].id;if(t.status===d.APPROVED){const _=typeof t.dateApproved=="string"&&!Number.isNaN(Date.parse(t.dateApproved))?t.dateApproved:null;await e.query("UPDATE payments SET approved_at = COALESCE(approved_at, $2::timestamptz, NOW()) WHERE id = $1",[R,_])}if(w){const E=(await e.query("SELECT status, payment_status, reconciliation_status, amount_paid, balance_due FROM orders WHERE id = $1",[a])).rows[0],p=parseFloat(E?.amount_paid||"0"),S=parseFloat(E?.balance_due||"0"),T=Math.max(0,p-o);return{success:!0,orderId:a,orderCode:i,paymentId:R,orderStatus:E.status,paymentStatus:E.payment_status,reconciliationStatus:E.reconciliation_status,expectedAmount:o,netPaidAmount:p,balanceDue:S,overpaymentAmount:T,actionTaken:"ALREADY_PROCESSED",reason:"El webhook duplicado ya hab\xEDa sido procesado previamente con id\xE9ntico estado."}}const V=await e.query(`SELECT
       COALESCE(SUM(CASE
         WHEN status = 'APPROVED' THEN transaction_amount
         WHEN status = 'PARTIALLY_REFUNDED' THEN GREATEST(transaction_amount - refunded_amount, 0)
         ELSE 0 END), 0) as net_total,
       COALESCE(SUM(CASE
         WHEN status IN ('REFUNDED', 'CHARGED_BACK') THEN transaction_amount
         WHEN status = 'PARTIALLY_REFUNDED' THEN LEAST(refunded_amount, transaction_amount)
         ELSE 0 END), 0) as refunded_total
     FROM payments
     WHERE order_id = $1`,[a]),Y=parseFloat(V.rows[0].refunded_total||"0"),r=Math.max(0,parseFloat(V.rows[0].net_total||"0")),A=Math.max(0,o-r),N=Math.max(0,r-o);if(t.status===d.REFUNDED||t.status===d.PARTIALLY_REFUNDED||t.status===d.CHARGED_BACK){const _=[s.SHIPPED,s.DELIVERED,s.READY_FOR_PICKUP,s.IN_PREPARATION,s.PAYMENT_REVIEW].includes(u.status);let E=u.status,p=c.REFUND_REVIEW;return _?(E=s.PAYMENT_REVIEW,p=c.REFUND_REVIEW):r<=.01?(E=s.CANCELLED,p=c.UNPAID,await g(e,a,`Cancelaci\xF3n por reembolso total del pedido ${i}`)):(E=s.PENDING_PAYMENT,p=c.PARTIALLY_PAID),await e.query(`UPDATE orders
       SET status = $1,
           payment_status = $2,
           reconciliation_status = $3,
           amount_paid = $4,
           balance_due = $5,
           updated_at = NOW()
       WHERE id = $6`,[E,t.status,p,r,A,a]),await e.query(`INSERT INTO audit_logs (action, details)
       VALUES ('PAYMENT_REFUND_RECORDED', $1)`,[JSON.stringify({orderId:a,orderCode:i,externalPaymentId:n,paymentStatus:t.status,refundedTotal:Y,netPaid:r,balanceDue:A,previousOrderStatus:u.status,nextOrderStatus:E})]),{success:!0,orderId:a,orderCode:i,paymentId:R,orderStatus:E,paymentStatus:t.status,reconciliationStatus:p,expectedAmount:o,netPaidAmount:r,balanceDue:A,overpaymentAmount:N,actionTaken:"REFUND_REVIEW",reason:`Reembolso o contracargo registrado (${t.status}). Monto neto restante: $${r}.`}}if(t.status!==d.APPROVED){const _=r>0?c.PARTIALLY_PAID:c.UNPAID;return r>=o-.01||await e.query(`UPDATE orders
         SET payment_status = CASE WHEN $3::numeric > 0 THEN payment_status ELSE $1 END,
             reconciliation_status = $2,
             amount_paid = $3,
             balance_due = $4,
             updated_at = NOW()
         WHERE id = $5`,[t.status,_,r,A,a]),{success:!1,orderId:a,orderCode:i,paymentId:R,orderStatus:u.status,paymentStatus:t.status,reconciliationStatus:_,expectedAmount:o,netPaidAmount:r,balanceDue:A,overpaymentAmount:N,actionTaken:"IGNORED",reason:`El pago se encuentra en estado no aprobado: ${t.status}. No computa para cancelaci\xF3n de saldo.`}}if(u.status===s.EXPIRED||u.status===s.CANCELLED)return await e.query(`UPDATE orders
       SET status = 'PAYMENT_REVIEW',
           payment_status = 'APPROVED',
           reconciliation_status = 'PAYMENT_REVIEW',
           amount_paid = $1,
           balance_due = $2,
           updated_at = NOW()
       WHERE id = $3`,[r,A,a]),await e.query(`INSERT INTO audit_logs (action, details)
       VALUES ('LATE_PAYMENT_ON_EXPIRED_ORDER', $1)`,[JSON.stringify({orderId:a,orderCode:i,previousStatus:u.status,externalPaymentId:n,amountPaid:r})]),{success:!1,orderId:a,orderCode:i,paymentId:R,orderStatus:s.PAYMENT_REVIEW,paymentStatus:d.APPROVED,reconciliationStatus:c.PAYMENT_REVIEW,expectedAmount:o,netPaidAmount:r,balanceDue:A,overpaymentAmount:N,actionTaken:"PAYMENT_REVIEW",reason:`Pago recibido para pedido en estado ${u.status}. Stock liberado previamente; requiere resoluci\xF3n administrativa.`};if(u.status===s.PAYMENT_REVIEW){const _=await b(e,a),E=A<=.01,p=_&&E&&N<=.01,S=p?s.DELIVERED:s.PAYMENT_REVIEW,T=p?c.PAID:_?c.REFUND_REVIEW:c.PAYMENT_REVIEW;return await e.query(`UPDATE orders
       SET status = $1, payment_status = 'APPROVED', reconciliation_status = $2,
           amount_paid = $3, balance_due = $4, updated_at = NOW()
       WHERE id = $5`,[S,T,r,A,a]),await e.query("INSERT INTO audit_logs (action, details) VALUES ('PAYMENT_ON_ORDER_IN_REVIEW', $1)",[JSON.stringify({orderId:a,orderCode:i,externalPaymentId:n,netPaid:r,balanceDue:A,overpayment:N,delivered:_,nextStatus:S})]),{success:!0,orderId:a,orderCode:i,paymentId:R,orderStatus:S,paymentStatus:d.APPROVED,reconciliationStatus:T,expectedAmount:o,netPaidAmount:r,balanceDue:A,overpaymentAmount:N,actionTaken:p?"PAID":"PAYMENT_REVIEW",reason:p?"El cobro volvi\xF3 a cubrir el total de un pedido ya entregado: se conserva como entregado.":"El pedido est\xE1 en revisi\xF3n: el cobro se registr\xF3 y queda a resolver por el administrador."}}if(r>.01&&r<o-.01)return await e.query(`UPDATE orders
       SET status = 'PENDING_PAYMENT',
           payment_status = 'PARTIALLY_REFUNDED', -- Indica estado compuesto de cobro en tabla orders
           reconciliation_status = 'PARTIALLY_PAID',
           amount_paid = $1,
           balance_due = $2,
           updated_at = NOW()
       WHERE id = $3`,[r,A,a]),{success:!0,orderId:a,orderCode:i,paymentId:R,orderStatus:s.PENDING_PAYMENT,paymentStatus:d.APPROVED,reconciliationStatus:c.PARTIALLY_PAID,expectedAmount:o,netPaidAmount:r,balanceDue:A,overpaymentAmount:0,actionTaken:"PARTIALLY_PAID",reason:`Pago parcial acreditado. Monto neto acumulado: $${r}, saldo restante: $${A}.`};if(r>o+.01)return await e.query(`UPDATE orders
       SET status = 'PAYMENT_REVIEW',
           payment_status = 'APPROVED',
           reconciliation_status = 'OVERPAID',
           amount_paid = $1,
           balance_due = 0,
           updated_at = NOW()
       WHERE id = $2`,[r,a]),await e.query(`INSERT INTO audit_logs (action, details)
       VALUES ('OVERPAYMENT_DETECTED', $1)`,[JSON.stringify({orderId:a,orderCode:i,orderTotal:o,netPaid:r,overpayment:N,externalPaymentId:n})]),{success:!0,orderId:a,orderCode:i,paymentId:R,orderStatus:s.PAYMENT_REVIEW,paymentStatus:d.APPROVED,reconciliationStatus:c.OVERPAID,expectedAmount:o,netPaidAmount:r,balanceDue:0,overpaymentAmount:N,actionTaken:"PAYMENT_REVIEW",reason:`Sobrepago detectado: pedido $${o}, pagado acumulado $${r}. Excedente de $${N} requiere resoluci\xF3n comercial.`};const W=["PAID","IN_PREPARATION","READY_FOR_PICKUP","SHIPPED","DELIVERED"].includes(u.status);return await e.query(`UPDATE orders
     SET status = CASE WHEN $3::boolean THEN status ELSE 'PAID' END,
         payment_status = 'APPROVED',
         reconciliation_status = 'PAID',
         amount_paid = $1,
         balance_due = 0,
         reservation_expires_at = NULL,
         updated_at = NOW()
     WHERE id = $2`,[o,a,W]),W?{success:!0,orderId:a,orderCode:i,paymentId:R,orderStatus:u.status,paymentStatus:d.APPROVED,reconciliationStatus:c.PAID,expectedAmount:o,netPaidAmount:o,balanceDue:0,overpaymentAmount:0,actionTaken:"PAID",reason:"Pago total conciliado. El pedido ya estaba confirmado: se conserva su estado."}:(await e.query(`INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
     VALUES ('ORDER', $1, 'ORDER_PAID', $2)`,[a,JSON.stringify({orderId:a,orderCode:i,paymentId:R,externalPaymentId:n,totalAmount:o,customerId:u.customer_id})]),{success:!0,orderId:a,orderCode:i,paymentId:R,orderStatus:s.PAID,paymentStatus:d.APPROVED,reconciliationStatus:c.PAID,expectedAmount:o,netPaidAmount:o,balanceDue:0,overpaymentAmount:0,actionTaken:"PAID",reason:"Pago total acreditado y conciliado con \xE9xito."})}export{M as PaymentVerificationError,F as normalizeRefundState,k as verifyAndApplyPayment};
