async function a(e){const r=(await e.query(`
    SELECT GREATEST(
      (SELECT CASE WHEN is_called THEN last_value + 1 ELSE last_value END FROM order_code_seq),
      COALESCE(MAX((ascii(left(order_code, 1)) - ascii('A')) * 9000
        + substring(order_code FROM 3)::int + 1), 1001)
    ) AS next_value
    FROM orders
    WHERE order_code ~ '^[A-Z]-([1-9][0-9]{3}|10000)$'
  `)).rows[0].next_value;if(!/^[1-9][0-9]*$/.test(r))throw new Error("Secuencia de pedidos inv\xE1lida tras restaurar.");await e.query(`ALTER SEQUENCE order_code_seq RESTART WITH ${r}`)}export{a as alignRestoredOrderSequence};
