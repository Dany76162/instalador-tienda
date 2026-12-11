async function n(e){const t=(await e.query(`
    SELECT COALESCE(MAX((ascii(left(order_code, 1)) - ascii('A')) * 9000
        + substring(order_code FROM 3)::int + 1), 1001) AS next_value
      FROM orders
     WHERE order_code ~ '^[A-Z]-([1-9][0-9]{3}|10000)$'
  `)).rows[0].next_value;if(!/^[1-9][0-9]*$/.test(t))throw new Error("Secuencia de pedidos inv\xE1lida tras restaurar.");await e.query(`INSERT INTO tenant_counters (name, next_value) VALUES ('order_code', $1::bigint)
     ON CONFLICT (tenant_id, name) DO UPDATE SET next_value = GREATEST(tenant_counters.next_value, EXCLUDED.next_value)`,[t]),await e.query(`SELECT setval('order_code_seq', GREATEST($1::bigint - 1, (SELECT last_value FROM order_code_seq)))
      WHERE (SELECT count(*) FROM tenants) = 1`,[t])}export{n as alignRestoredOrderSequence};
