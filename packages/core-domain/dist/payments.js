import{OrderStatus as u,PaymentStatus as E,OrderReconciliationStatus as c}from"@mayoristas/shared";import{releaseOrderReservations as v}from"./inventory.js";class M extends Error{code;constructor(I,d){super(I),this.code=d,this.name="PaymentVerificationError"}}async function q(r,I,d){let t=await I.getPayment(d),_=t.orderId,p=t.orderCode;if(t.externalReference)try{const R=JSON.parse(t.externalReference);_=_||R.orderId,p=p||R.orderCode}catch{_||(_=t.externalReference)}if(_&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(_))&&(_=void 0),p!==void 0&&(typeof p!="string"||p.length>50)&&(p=void 0),!_&&!p)throw new M(`El pago ${d} no posee referencia de pedido asociada en external_reference`,"MISSING_ORDER_REFERENCE");const O=await r.query(`SELECT id, order_code, status, payment_status, reconciliation_status,
            total_amount, currency, customer_id, reservation_expires_at
     FROM orders
     WHERE ${_?"id = $1":"order_code = $1"}
     FOR UPDATE`,[_||p]);if(O.rowCount===0)throw new M(`No se encontr\xF3 el pedido correspondiente a la referencia: ${_||p}`,"ORDER_NOT_FOUND");t=await I.getPayment(d);const s=O.rows[0],e=s.id,n=s.order_code,o=parseFloat(s.total_amount),D=t.transactionAmount||0,N=(t.currencyId||s.currency).toUpperCase(),S=(s.currency||"ARS").toUpperCase(),l=`MP_PAY_${d}`,C=await r.query("SELECT id, status, transaction_amount, refunded_amount, updated_at FROM payments WHERE provider = 'MERCADOPAGO' AND idempotency_key = $1",[l]),T=C.rowCount?C.rows[0]:null,U=t.status===E.REFUNDED||t.status===E.CHARGED_BACK,W=Number(t.transactionAmountRefunded||0),$=U?D:t.status===E.PARTIALLY_REFUNDED?Math.min(D,Math.max(0,W)):0,V=T&&T.status===t.status&&Math.abs(parseFloat(T.refunded_amount||"0")-$)<.005;if(N!==S)return await r.query(`INSERT INTO payments (
        order_id, provider, external_payment_id, idempotency_key, status, transaction_amount, currency, raw_payload
      ) VALUES ($1, 'MERCADOPAGO', $2, $3, 'IN_PROCESS', $4, $5, $6)
      ON CONFLICT (idempotency_key) DO UPDATE SET status = 'IN_PROCESS', updated_at = NOW()`,[e,d,l,D,N,JSON.stringify(t.rawPayload||{})]),await r.query(`UPDATE orders
       SET status = 'PAYMENT_REVIEW', reconciliation_status = 'PAYMENT_REVIEW', updated_at = NOW()
       WHERE id = $1`,[e]),await r.query(`INSERT INTO audit_logs (action, details)
       VALUES ('PAYMENT_CURRENCY_MISMATCH', $1)`,[JSON.stringify({orderId:e,orderCode:n,orderCurrency:S,paymentCurrency:N,paymentAmount:D,externalPaymentId:d})]),{success:!1,orderId:e,orderCode:n,paymentId:d,orderStatus:u.PAYMENT_REVIEW,paymentStatus:E.IN_PROCESS,reconciliationStatus:c.PAYMENT_REVIEW,expectedAmount:o,netPaidAmount:0,balanceDue:o,overpaymentAmount:0,actionTaken:"PAYMENT_REVIEW",reason:`Moneda discordante: pedido ${S}, pago recibido ${N}. Requiere revisi\xF3n manual.`};const m=(await r.query(`INSERT INTO payments (
      order_id, provider, external_payment_id, idempotency_key, status, transaction_amount, currency, raw_payload, refunded_amount
    ) VALUES ($1, 'MERCADOPAGO', $2, $3, $4, $5, $6, $7, $8)
    ON CONFLICT (idempotency_key) DO UPDATE
      SET status = EXCLUDED.status,
          transaction_amount = EXCLUDED.transaction_amount,
          raw_payload = EXCLUDED.raw_payload,
          refunded_amount = EXCLUDED.refunded_amount,
          updated_at = NOW()
    RETURNING id`,[e,d,l,t.status,D,N,JSON.stringify(t.rawPayload||{}),$])).rows[0].id;if(V){const i=(await r.query("SELECT status, payment_status, reconciliation_status, amount_paid, balance_due FROM orders WHERE id = $1",[e])).rows[0],P=parseFloat(i?.amount_paid||"0"),Y=parseFloat(i?.balance_due||"0"),g=Math.max(0,P-o);return{success:!0,orderId:e,orderCode:n,paymentId:m,orderStatus:i.status,paymentStatus:i.payment_status,reconciliationStatus:i.reconciliation_status,expectedAmount:o,netPaidAmount:P,balanceDue:Y,overpaymentAmount:g,actionTaken:"ALREADY_PROCESSED",reason:"El webhook duplicado ya hab\xEDa sido procesado previamente con id\xE9ntico estado."}}const f=await r.query(`SELECT
       COALESCE(SUM(CASE
         WHEN status = 'APPROVED' THEN transaction_amount
         WHEN status = 'PARTIALLY_REFUNDED' THEN GREATEST(transaction_amount - refunded_amount, 0)
         ELSE 0 END), 0) as net_total,
       COALESCE(SUM(CASE
         WHEN status IN ('REFUNDED', 'CHARGED_BACK') THEN transaction_amount
         WHEN status = 'PARTIALLY_REFUNDED' THEN LEAST(refunded_amount, transaction_amount)
         ELSE 0 END), 0) as refunded_total
     FROM payments
     WHERE order_id = $1`,[e]),w=parseFloat(f.rows[0].refunded_total||"0"),a=Math.max(0,parseFloat(f.rows[0].net_total||"0")),A=Math.max(0,o-a),y=Math.max(0,a-o);if(t.status===E.REFUNDED||t.status===E.PARTIALLY_REFUNDED||t.status===E.CHARGED_BACK){const R=[u.SHIPPED,u.DELIVERED,u.READY_FOR_PICKUP,u.IN_PREPARATION].includes(s.status);let i=s.status,P=c.REFUND_REVIEW;return R?(i=u.PAYMENT_REVIEW,P=c.REFUND_REVIEW):a<=.01?(i=u.CANCELLED,P=c.UNPAID,await v(r,e,`Cancelaci\xF3n por reembolso total del pedido ${n}`)):(i=u.PENDING_PAYMENT,P=c.PARTIALLY_PAID),await r.query(`UPDATE orders
       SET status = $1,
           payment_status = $2,
           reconciliation_status = $3,
           amount_paid = $4,
           balance_due = $5,
           updated_at = NOW()
       WHERE id = $6`,[i,t.status,P,a,A,e]),await r.query(`INSERT INTO audit_logs (action, details)
       VALUES ('PAYMENT_REFUND_RECORDED', $1)`,[JSON.stringify({orderId:e,orderCode:n,externalPaymentId:d,paymentStatus:t.status,refundedTotal:w,netPaid:a,balanceDue:A,previousOrderStatus:s.status,nextOrderStatus:i})]),{success:!0,orderId:e,orderCode:n,paymentId:m,orderStatus:i,paymentStatus:t.status,reconciliationStatus:P,expectedAmount:o,netPaidAmount:a,balanceDue:A,overpaymentAmount:y,actionTaken:"REFUND_REVIEW",reason:`Reembolso o contracargo registrado (${t.status}). Monto neto restante: $${a}.`}}if(t.status!==E.APPROVED){const R=a>0?c.PARTIALLY_PAID:c.UNPAID;return a>=o-.01||await r.query(`UPDATE orders
         SET payment_status = CASE WHEN $3::numeric > 0 THEN payment_status ELSE $1 END,
             reconciliation_status = $2,
             amount_paid = $3,
             balance_due = $4,
             updated_at = NOW()
         WHERE id = $5`,[t.status,R,a,A,e]),{success:!1,orderId:e,orderCode:n,paymentId:m,orderStatus:s.status,paymentStatus:t.status,reconciliationStatus:R,expectedAmount:o,netPaidAmount:a,balanceDue:A,overpaymentAmount:y,actionTaken:"IGNORED",reason:`El pago se encuentra en estado no aprobado: ${t.status}. No computa para cancelaci\xF3n de saldo.`}}if(s.status===u.EXPIRED||s.status===u.CANCELLED)return await r.query(`UPDATE orders
       SET status = 'PAYMENT_REVIEW',
           payment_status = 'APPROVED',
           reconciliation_status = 'PAYMENT_REVIEW',
           amount_paid = $1,
           balance_due = $2,
           updated_at = NOW()
       WHERE id = $3`,[a,A,e]),await r.query(`INSERT INTO audit_logs (action, details)
       VALUES ('LATE_PAYMENT_ON_EXPIRED_ORDER', $1)`,[JSON.stringify({orderId:e,orderCode:n,previousStatus:s.status,externalPaymentId:d,amountPaid:a})]),{success:!1,orderId:e,orderCode:n,paymentId:m,orderStatus:u.PAYMENT_REVIEW,paymentStatus:E.APPROVED,reconciliationStatus:c.PAYMENT_REVIEW,expectedAmount:o,netPaidAmount:a,balanceDue:A,overpaymentAmount:y,actionTaken:"PAYMENT_REVIEW",reason:`Pago recibido para pedido en estado ${s.status}. Stock liberado previamente; requiere resoluci\xF3n administrativa.`};if(a>.01&&a<o-.01)return await r.query(`UPDATE orders
       SET status = 'PENDING_PAYMENT',
           payment_status = 'PARTIALLY_REFUNDED', -- Indica estado compuesto de cobro en tabla orders
           reconciliation_status = 'PARTIALLY_PAID',
           amount_paid = $1,
           balance_due = $2,
           updated_at = NOW()
       WHERE id = $3`,[a,A,e]),{success:!0,orderId:e,orderCode:n,paymentId:m,orderStatus:u.PENDING_PAYMENT,paymentStatus:E.APPROVED,reconciliationStatus:c.PARTIALLY_PAID,expectedAmount:o,netPaidAmount:a,balanceDue:A,overpaymentAmount:0,actionTaken:"PARTIALLY_PAID",reason:`Pago parcial acreditado. Monto neto acumulado: $${a}, saldo restante: $${A}.`};if(a>o+.01)return await r.query(`UPDATE orders
       SET status = 'PAYMENT_REVIEW',
           payment_status = 'APPROVED',
           reconciliation_status = 'OVERPAID',
           amount_paid = $1,
           balance_due = 0,
           updated_at = NOW()
       WHERE id = $2`,[a,e]),await r.query(`INSERT INTO audit_logs (action, details)
       VALUES ('OVERPAYMENT_DETECTED', $1)`,[JSON.stringify({orderId:e,orderCode:n,orderTotal:o,netPaid:a,overpayment:y,externalPaymentId:d})]),{success:!0,orderId:e,orderCode:n,paymentId:m,orderStatus:u.PAYMENT_REVIEW,paymentStatus:E.APPROVED,reconciliationStatus:c.OVERPAID,expectedAmount:o,netPaidAmount:a,balanceDue:0,overpaymentAmount:y,actionTaken:"PAYMENT_REVIEW",reason:`Sobrepago detectado: pedido $${o}, pagado acumulado $${a}. Excedente de $${y} requiere resoluci\xF3n comercial.`};const L=["PAID","IN_PREPARATION","READY_FOR_PICKUP","SHIPPED","DELIVERED"].includes(s.status);return await r.query(`UPDATE orders
     SET status = CASE WHEN $3::boolean THEN status ELSE 'PAID' END,
         payment_status = 'APPROVED',
         reconciliation_status = 'PAID',
         amount_paid = $1,
         balance_due = 0,
         reservation_expires_at = NULL,
         updated_at = NOW()
     WHERE id = $2`,[o,e,L]),L?{success:!0,orderId:e,orderCode:n,paymentId:m,orderStatus:s.status,paymentStatus:E.APPROVED,reconciliationStatus:c.PAID,expectedAmount:o,netPaidAmount:o,balanceDue:0,overpaymentAmount:0,actionTaken:"PAID",reason:"Pago total conciliado. El pedido ya estaba confirmado: se conserva su estado."}:(await r.query(`INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
     VALUES ('ORDER', $1, 'ORDER_PAID', $2)`,[e,JSON.stringify({orderId:e,orderCode:n,paymentId:m,externalPaymentId:d,totalAmount:o,customerId:s.customer_id})]),{success:!0,orderId:e,orderCode:n,paymentId:m,orderStatus:u.PAID,paymentStatus:E.APPROVED,reconciliationStatus:c.PAID,expectedAmount:o,netPaidAmount:o,balanceDue:0,overpaymentAmount:0,actionTaken:"PAID",reason:"Pago total acreditado y conciliado con \xE9xito."})}export{M as PaymentVerificationError,q as verifyAndApplyPayment};
