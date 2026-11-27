import{InventoryMovementType as E}from"@mayoristas/shared";class u extends Error{constructor(e){super(e),this.name="InsufficientStockError"}}class v extends Error{constructor(e){super(e),this.name="VariantNotFoundError"}}async function l(r,e){const t=await r.query(`
    SELECT id, sku, physical_stock, reserved_stock
    FROM product_variants
    WHERE id = $1
  `,[e]);if(t.rowCount===0)throw new v(`Variante no encontrada: ${e}`);const n=t.rows[0],i=parseInt(n.physical_stock,10),c=parseInt(n.reserved_stock,10);return{variantId:n.id,sku:n.sku,physicalStock:i,reservedStock:c,availableStock:i-c}}async function R(r,e,t,n,i="Reserva preventiva por orden de compra"){if(t<=0)throw new Error("La cantidad a reservar debe ser mayor a cero");const c=await r.query(`
    SELECT id, sku, physical_stock, reserved_stock
    FROM product_variants
    WHERE id = $1
    FOR UPDATE
  `,[e]);if(c.rowCount===0)throw new v(`Variante ${e} no encontrada`);const a=c.rows[0],o=parseInt(a.physical_stock,10),_=parseInt(a.reserved_stock,10),s=o-_;if(s<t)throw new u(`Stock insuficiente para SKU ${a.sku}. Disponible: ${s}, Solicitado: ${t}`);const d=_+t;return await r.query(`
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
  `,[e,E.RESERVATION_HOLD,t,o,o,_,d,n||null,i]),{variantId:a.id,sku:a.sku,physicalStock:o,reservedStock:d,availableStock:o-d}}async function y(r,e,t,n,i="Liberaci\xF3n de reserva por cancelaci\xF3n o expiraci\xF3n"){if(t<=0)throw new Error("La cantidad a liberar debe ser mayor a cero");const c=await r.query(`
    SELECT id, sku, physical_stock, reserved_stock
    FROM product_variants
    WHERE id = $1
    FOR UPDATE
  `,[e]);if(c.rowCount===0)throw new v(`Variante ${e} no encontrada`);const a=c.rows[0],o=parseInt(a.physical_stock,10),_=parseInt(a.reserved_stock,10),s=Math.max(0,_-t);return await r.query(`
    UPDATE product_variants
    SET reserved_stock = $1, updated_at = NOW()
    WHERE id = $2
  `,[s,e]),await r.query(`
    INSERT INTO inventory_movements (
      variant_id, movement_type, quantity,
      physical_before, physical_after,
      reserved_before, reserved_after,
      reference_order_id, reason
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
  `,[e,E.RESERVATION_RELEASE,-t,o,o,_,s,n||null,i]),{variantId:a.id,sku:a.sku,physicalStock:o,reservedStock:s,availableStock:o-s}}async function S(r,e,t,n,i="Entrega f\xEDsica y despacho al cliente"){if(t<=0)throw new Error("La cantidad a entregar debe ser mayor a cero");const c=await r.query(`
    SELECT id, sku, physical_stock, reserved_stock
    FROM product_variants
    WHERE id = $1
    FOR UPDATE
  `,[e]);if(c.rowCount===0)throw new v(`Variante ${e} no encontrada`);const a=c.rows[0],o=parseInt(a.physical_stock,10),_=parseInt(a.reserved_stock,10),s=o-t,d=_-t;if(s<0||d<0)throw new Error("Inconsistencia al entregar mercader\xEDa: no puede resultar en stock negativo");return await r.query(`
    UPDATE product_variants
    SET physical_stock = $1, reserved_stock = $2, updated_at = NOW()
    WHERE id = $3
  `,[s,d,e]),await r.query(`
    INSERT INTO inventory_movements (
      variant_id, movement_type, quantity,
      physical_before, physical_after,
      reserved_before, reserved_after,
      reference_order_id, reason
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
  `,[e,E.SALE_DELIVERY,-t,o,s,_,d,n,i]),{variantId:a.id,sku:a.sku,physicalStock:s,reservedStock:d,availableStock:s-d}}async function w(r,e,t,n,i,c="Devoluci\xF3n de cliente"){const a=await r.query(`
    SELECT id, sku, physical_stock, reserved_stock
    FROM product_variants
    WHERE id = $1
    FOR UPDATE
  `,[e]);if(a.rowCount===0)throw new v(`Variante ${e} no encontrada`);const o=a.rows[0],_=parseInt(o.physical_stock,10),s=parseInt(o.reserved_stock,10),d=i?_+t:_,p=i?E.CUSTOMER_RETURN:E.DAMAGED_LOSS;return i&&await r.query(`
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
  `,[e,p,i?t:0,_,d,s,s,n,c]),{variantId:o.id,sku:o.sku,physicalStock:d,reservedStock:s,availableStock:d-s}}async function k(r,e){return(await r.query(`SELECT variant_id, SUM(quantity)::int AS outstanding
       FROM inventory_movements
      WHERE reference_order_id = $1
        AND movement_type IN ('RESERVATION_HOLD', 'RESERVATION_RELEASE', 'SALE_DELIVERY')
      GROUP BY variant_id
     HAVING SUM(quantity) > 0
      ORDER BY variant_id`,[e])).rows.map(n=>({variantId:n.variant_id,quantity:Number(n.outstanding)}))}async function f(r,e,t){const n=await k(r,e);let i=0;for(const c of n)await y(r,c.variantId,c.quantity,e,t),i+=c.quantity;return i}export{u as InsufficientStockError,v as VariantNotFoundError,S as deliverOrderStock,l as getAvailableStock,k as getOrderOutstandingReservations,f as releaseOrderReservations,y as releaseReservation,R as reserveStock,w as returnStock};
