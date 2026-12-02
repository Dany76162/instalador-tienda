import{InventoryMovementType as E}from"@mayoristas/shared";class y extends Error{constructor(e){super(e),this.name="InsufficientStockError"}}class v extends Error{constructor(e){super(e),this.name="VariantNotFoundError"}}async function w(r,e){const t=await r.query(`
    SELECT id, sku, physical_stock, reserved_stock
    FROM product_variants
    WHERE id = $1
  `,[e]);if(t.rowCount===0)throw new v(`Variante no encontrada: ${e}`);const s=t.rows[0],n=parseInt(s.physical_stock,10),a=parseInt(s.reserved_stock,10);return{variantId:s.id,sku:s.sku,physicalStock:n,reservedStock:a,availableStock:n-a}}async function k(r,e,t,s,n="Reserva preventiva por orden de compra"){if(t<=0)throw new Error("La cantidad a reservar debe ser mayor a cero");const a=await r.query(`
    SELECT id, sku, physical_stock, reserved_stock
    FROM product_variants
    WHERE id = $1
    FOR UPDATE
  `,[e]);if(a.rowCount===0)throw new v(`Variante ${e} no encontrada`);const o=a.rows[0],i=parseInt(o.physical_stock,10),_=parseInt(o.reserved_stock,10),c=i-_;if(c<t)throw new y(`Stock insuficiente para SKU ${o.sku}. Disponible: ${c}, Solicitado: ${t}`);const d=_+t;return await r.query(`
    UPDATE product_variants
    SET reserved_stock = $1, updated_at = NOW()
    WHERE id = $2
  `,[d,e]),await r.query(`
    INSERT INTO inventory_movements (
      variant_id, movement_type, quantity,
      physical_before, physical_after,
      reserved_before, reserved_after,
      reference_order_id, reason
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
  `,[e,E.RESERVATION_HOLD,t,i,i,_,d,s||null,n]),{variantId:o.id,sku:o.sku,physicalStock:i,reservedStock:d,availableStock:i-d}}async function R(r,e,t,s,n="Liberaci\xF3n de reserva por cancelaci\xF3n o expiraci\xF3n"){if(t<=0)throw new Error("La cantidad a liberar debe ser mayor a cero");const a=await r.query(`
    SELECT id, sku, physical_stock, reserved_stock
    FROM product_variants
    WHERE id = $1
    FOR UPDATE
  `,[e]);if(a.rowCount===0)throw new v(`Variante ${e} no encontrada`);const o=a.rows[0],i=parseInt(o.physical_stock,10),_=parseInt(o.reserved_stock,10),c=Math.max(0,_-t);return await r.query(`
    UPDATE product_variants
    SET reserved_stock = $1, updated_at = NOW()
    WHERE id = $2
  `,[c,e]),await r.query(`
    INSERT INTO inventory_movements (
      variant_id, movement_type, quantity,
      physical_before, physical_after,
      reserved_before, reserved_after,
      reference_order_id, reason
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
  `,[e,E.RESERVATION_RELEASE,-t,i,i,_,c,s||null,n]),{variantId:o.id,sku:o.sku,physicalStock:i,reservedStock:c,availableStock:i-c}}async function S(r,e,t,s,n="Entrega f\xEDsica y despacho al cliente"){if(t<=0)throw new Error("La cantidad a entregar debe ser mayor a cero");const a=await r.query(`
    SELECT id, sku, physical_stock, reserved_stock
    FROM product_variants
    WHERE id = $1
    FOR UPDATE
  `,[e]);if(a.rowCount===0)throw new v(`Variante ${e} no encontrada`);const o=a.rows[0],i=parseInt(o.physical_stock,10),_=parseInt(o.reserved_stock,10),c=i-t,d=_-t;if(c<0||d<0)throw new Error("Inconsistencia al entregar mercader\xEDa: no puede resultar en stock negativo");return await r.query(`
    UPDATE product_variants
    SET physical_stock = $1, reserved_stock = $2, updated_at = NOW()
    WHERE id = $3
  `,[c,d,e]),await r.query(`
    INSERT INTO inventory_movements (
      variant_id, movement_type, quantity,
      physical_before, physical_after,
      reserved_before, reserved_after,
      reference_order_id, reason
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
  `,[e,E.SALE_DELIVERY,-t,i,c,_,d,s,n]),{variantId:o.id,sku:o.sku,physicalStock:c,reservedStock:d,availableStock:c-d}}async function l(r,e,t,s,n,a="Devoluci\xF3n de cliente"){const o=await r.query(`
    SELECT id, sku, physical_stock, reserved_stock
    FROM product_variants
    WHERE id = $1
    FOR UPDATE
  `,[e]);if(o.rowCount===0)throw new v(`Variante ${e} no encontrada`);const i=o.rows[0],_=parseInt(i.physical_stock,10),c=parseInt(i.reserved_stock,10),d=n?_+t:_,p=n?E.CUSTOMER_RETURN:E.DAMAGED_LOSS;return n&&await r.query(`
      UPDATE product_variants
      SET physical_stock = $1, updated_at = NOW()
      WHERE id = $2
    `,[d,e]),await r.query(`
    INSERT INTO inventory_movements (
      variant_id, movement_type, quantity,
      physical_before, physical_after,
      reserved_before, reserved_after,
      reference_order_id, reason
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
  `,[e,p,n?t:0,_,d,c,c,s,a]),{variantId:i.id,sku:i.sku,physicalStock:d,reservedStock:c,availableStock:d-c}}async function u(r,e){return(await r.query(`SELECT variant_id, SUM(quantity)::int AS outstanding
       FROM inventory_movements
      WHERE reference_order_id = $1
        AND movement_type IN ('RESERVATION_HOLD', 'RESERVATION_RELEASE', 'SALE_DELIVERY')
      GROUP BY variant_id
     HAVING SUM(quantity) > 0
      ORDER BY variant_id`,[e])).rows.map(s=>({variantId:s.variant_id,quantity:Number(s.outstanding)}))}async function f(r,e){return!!(await r.query("SELECT 1 FROM inventory_movements WHERE reference_order_id = $1 AND movement_type = 'SALE_DELIVERY' LIMIT 1",[e])).rowCount}async function m(r,e,t){const s=await r.query("SELECT variant_id, SUM(quantity)::int AS quantity FROM order_items WHERE order_id = $1 GROUP BY variant_id ORDER BY variant_id",[e]),n=new Map((await u(r,e)).map(a=>[a.variantId,a.quantity]));for(const a of s.rows){const o=Number(a.quantity)-(n.get(a.variant_id)||0);o>0&&await k(r,a.variant_id,o,e,`Reserva repuesta al confirmar el cobro del pedido ${t}`)}}async function h(r,e,t){const s=await u(r,e);let n=0;for(const a of s)await R(r,a.variantId,a.quantity,e,t),n+=a.quantity;return n}export{y as InsufficientStockError,v as VariantNotFoundError,S as deliverOrderStock,m as ensureOrderReservations,w as getAvailableStock,u as getOrderOutstandingReservations,h as releaseOrderReservations,R as releaseReservation,k as reserveStock,l as returnStock,f as wasOrderDelivered};
