import{validateSaleUnitInput as A}from"./sale-unit.js";import{validateProductBrand as L,validateProductDetails as W}from"./product-details.js";import{InventoryMovementType as q}from"@mayoristas/shared";class _ extends Error{constructor(e){super(e),this.name="ProductInputError"}}const M=9999999999,I=r=>typeof r=="number"&&Number.isFinite(r)&&r>=0&&r<=M;function F(r){if(typeof r.name!="string"||!r.name.trim())throw new _("Escrib\xED el nombre del producto.");if(typeof r.skuBase!="string"||!r.skuBase.trim())throw new _("Falta el c\xF3digo (SKU) del producto.");if(typeof r.category!="string"||!r.category.trim())throw new _("Eleg\xED o escrib\xED la categor\xEDa del producto.");if(!I(r.wholesalePrice)||r.wholesalePrice<=0)throw new _("El precio mayorista tiene que ser un importe mayor que cero.");if(!I(r.basePrice))throw new _("El precio por unidad no puede ser negativo (dejalo en 0 si no vend\xE9s por unidad).");if(r.costPrice!==void 0&&r.costPrice!==null&&!I(r.costPrice))throw new _("El costo tiene que ser un importe de cero o m\xE1s.");if(r.minWholesaleUnits!==void 0&&(!Number.isInteger(r.minWholesaleUnits)||r.minWholesaleUnits<1||r.minWholesaleUnits>1e5))throw new _("El m\xEDnimo mayorista tiene que ser un n\xFAmero entero de 1 o m\xE1s.");if(!Array.isArray(r.variants)||r.variants.length===0)throw new _("El producto necesita al menos una variante.");for(const e of r.variants)if(!Number.isInteger(e?.initialStock)||e.initialStock<0||e.initialStock>1e7)throw new _("El stock inicial de cada variante tiene que ser un n\xFAmero entero de cero o m\xE1s.");for(const e of r.priceTiers||[]){if(!Number.isInteger(e?.minQuantity)||e.minQuantity<1)throw new _("Cada escala necesita una cantidad m\xEDnima entera de 1 o m\xE1s.");if(e.maxQuantity!==void 0&&e.maxQuantity!==null&&(!Number.isInteger(e.maxQuantity)||e.maxQuantity<e.minQuantity))throw new _("En cada escala, la cantidad m\xE1xima no puede ser menor que la m\xEDnima.");if(!I(e.unitPrice)||e.unitPrice<=0)throw new _("El precio de cada escala tiene que ser un importe mayor que cero.")}}class C extends Error{constructor(e){super(e),this.name="DuplicateSkuError"}}function j(r,e,a){const o={};let u=0;for(const i of r){let t=0;for(const n of e){const d=`${i.name}_${n}`,p=Math.max(0,a[d]||0);t+=p}o[i.name]=t,u+=t}const c=r.length*e.length;return{colorSubtotals:o,totalStock:u,variantsCount:c,colorsCount:r.length,sizesCount:e.length}}async function G(r,e,a){F(e);const o=await r.query("SELECT id FROM products WHERE sku_base = $1",[e.skuBase.trim().toUpperCase()]);if(o.rowCount&&o.rowCount>0)throw new C(`El SKU base '${e.skuBase}' ya se encuentra registrado`);const u=e.saleModes&&e.saleModes.length>0?e.saleModes:["UNIT"],c=A(e.saleUnit),i=L(e.brand),t=W(e.details),d=(await r.query(`INSERT INTO products (
      name, sku_base, description, category, images,
      base_price, wholesale_price, cost_price, min_wholesale_units,
      product_type_id, sale_modes,
      sale_unit_name, sale_unit_size, sale_unit_mixable, sale_unit_loose, brand, details
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
    RETURNING id, name, sku_base, category, base_price, wholesale_price, is_active, product_type_id, sale_modes`,[e.name.trim(),e.skuBase.trim().toUpperCase(),e.description?.trim()||null,e.category.trim(),JSON.stringify(e.images||[]),e.basePrice.toFixed(2),e.wholesalePrice.toFixed(2),e.costPrice===void 0||e.costPrice===null?null:e.costPrice.toFixed(2),e.minWholesaleUnits||1,e.productTypeId||null,JSON.stringify(u),c?c.name:null,c?c.size:1,c?c.mixable:!1,c?c.looseAllowed:!1,i,JSON.stringify(t)])).rows[0],p=[],E=new Set;for(const s of e.variants){const m=s.size?.trim()||s.attributeValues?.size||s.attributeValues?.talle||"UNICO",$=s.colorName?.trim()||s.attributeValues?.color||s.attributeValues?.colorName||"UNICO",g=s.colorHex?.trim()||"#000000",v=s.attributeValues||{size:m,color:$},h=S=>S.normalize("NFD").replace(/[^a-zA-Z0-9]/g,"").toUpperCase();let l=s.sku?.trim().toUpperCase()||"";if(!l){const S=`${e.skuBase.trim().toUpperCase()}-${h($).slice(0,3)||"X"}-${h(m).slice(0,12)||"X"}`;l=S;for(let b=2;E.has(l);b++)l=`${S}-${b}`}if(E.has(l))throw new C(`El SKU de variante '${l}' est\xE1 duplicado en la solicitud`);E.add(l);const T=await r.query("SELECT id FROM product_variants WHERE sku = $1",[l]);if(T.rowCount&&T.rowCount>0)throw new C(`El SKU de variante '${l}' ya existe`);const O=Math.max(0,s.initialStock||0),U=(await r.query(`INSERT INTO product_variants (
        product_id, sku, size, color_name, color_hex, attribute_values, physical_stock, reserved_stock
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 0)
      RETURNING id, sku, size, color_name, color_hex, attribute_values, physical_stock, reserved_stock`,[d.id,l,m,$,g,JSON.stringify(v),O])).rows[0];p.push(U),O>0&&await r.query(`INSERT INTO inventory_movements (
          variant_id, movement_type, quantity,
          physical_before, physical_after,
          reserved_before, reserved_after,
          reason, created_by_user_id
        ) VALUES ($1, $2, $3, 0, $3, 0, 0, $4, $5)`,[U.id,q.IN_PURCHASE,O,"Carga inicial al crear producto",a||null])}const y=[];if(e.priceTiers&&e.priceTiers.length>0)for(const s of e.priceTiers){const m=await r.query(`
        INSERT INTO price_tiers (product_id, min_quantity, max_quantity, unit_price, discount_percentage)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *;
      `,[d.id,s.minQuantity,s.maxQuantity||null,s.unitPrice.toFixed(2),s.discountPercentage?s.discountPercentage.toFixed(2):null]);y.push(m.rows[0])}const k=[];if(e.curves&&e.curves.length>0)for(const s of e.curves){const $=(await r.query(`
        INSERT INTO product_curves (product_id, name, total_units, price)
        VALUES ($1, $2, $3, $4)
        RETURNING *;
      `,[d.id,s.name.trim(),s.totalUnits,s.price?s.price.toFixed(2):null])).rows[0],g=[];for(const v of s.items){const h=p.find(T=>T.size===v.size&&(!v.colorName||T.color_name===v.colorName)),l=await r.query(`
          INSERT INTO product_curve_items (curve_id, variant_id, size, color_name, quantity)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING *;
        `,[$.id,h?h.id:null,v.size,v.colorName||null,v.quantity]);g.push(l.rows[0])}}const f=[];if(e.packs&&e.packs.length>0)for(const s of e.packs){const m=await r.query(`
        INSERT INTO product_packs (product_id, name, pack_type, total_units, pack_price)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *;
      `,[d.id,s.name.trim(),s.packType||"ASSORTED",s.totalUnits,s.packPrice.toFixed(2)]);f.push(m.rows[0])}const w=[];if(e.images&&e.images.length>0){let s=0;for(const m of e.images){const $=s===0,g=await r.query(`
        INSERT INTO product_images (product_id, storage_key, url, alt_text, sort_order, is_primary)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *;
      `,[d.id,m,m,d.name,s,$]);w.push(g.rows[0]),s++}}return{...d,variants:p,priceTiers:y,curves:k,packs:f,gallery:w,primaryImage:w.find(s=>s.is_primary)||w[0]||null}}async function Q(r,e,a,o,u){if(a<0)throw new Error("El stock f\xEDsico no puede ser negativo");const c=await r.query(`SELECT id, sku, physical_stock, reserved_stock 
     FROM product_variants 
     WHERE id = $1 
     FOR UPDATE`,[e]);if(c.rowCount===0)throw new Error(`Variante no encontrada: ${e}`);const i=c.rows[0],t=parseInt(i.physical_stock,10),n=parseInt(i.reserved_stock,10);if(a<n)throw new Error(`El nuevo stock f\xEDsico (${a}) no puede ser menor al stock reservado comprometido (${n})`);const d=a-t;return await r.query(`UPDATE product_variants 
     SET physical_stock = $1, updated_at = NOW() 
     WHERE id = $2`,[a,e]),await r.query(`INSERT INTO inventory_movements (
      variant_id, movement_type, quantity,
      physical_before, physical_after,
      reserved_before, reserved_after,
      reason, created_by_user_id
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,[e,q.MANUAL_ADJUSTMENT,d,t,a,n,n,o,u||null]),{variantId:i.id,sku:i.sku,physicalStock:a,reservedStock:n,availableStock:a-n}}async function J(r,e){const a=await r.query(`UPDATE products 
     SET is_active = false, archived_at = NOW(), updated_at = NOW() 
     WHERE id = $1 
     RETURNING id, name, sku_base, is_active, archived_at`,[e]);if(a.rowCount===0)throw new Error(`Producto no encontrado: ${e}`);return a.rows[0]}async function K(r,e){const a=await r.query(`SELECT p.*,
      json_agg(
        json_build_object(
          'id', v.id,
          'sku', v.sku,
          'size', v.size,
          'colorName', v.color_name,
          'colorHex', v.color_hex,
          'attributeValues', v.attribute_values,
          'physicalStock', v.physical_stock,
          'reservedStock', v.reserved_stock,
          'availableStock', (v.physical_stock - v.reserved_stock),
          'isActive', v.is_active
        ) ORDER BY v.size, v.color_name
      ) as variants
     FROM products p
     LEFT JOIN product_variants v ON p.id = v.product_id
     WHERE p.id = $1
     GROUP BY p.id`,[e]);if(a.rowCount===0)return null;const o=a.rows[0],u=await r.query("SELECT * FROM price_tiers WHERE product_id = $1 ORDER BY min_quantity ASC",[e]);o.priceTiers=u.rows.map(n=>({...n,minQuantity:Number(n.min_quantity),maxQuantity:n.max_quantity===null?null:Number(n.max_quantity),unitPrice:Number(n.unit_price),discountPercentage:n.discount_percentage===null?null:Number(n.discount_percentage)}));const c=await r.query(`SELECT c.*,
       json_agg(
         json_build_object(
           'id', ci.id,
           'variantId', ci.variant_id,
           'size', ci.size,
           'colorName', ci.color_name,
           'quantity', ci.quantity
         )
       ) FILTER (WHERE ci.id IS NOT NULL) as items
     FROM product_curves c
     LEFT JOIN product_curve_items ci ON c.id = ci.curve_id
     WHERE c.product_id = $1 AND c.is_active = true
     GROUP BY c.id`,[e]);o.curves=c.rows;const i=await r.query("SELECT * FROM product_packs WHERE product_id = $1 AND is_active = true",[e]);o.packs=i.rows;const t=await r.query(`SELECT pi.*,
            pv.sku as variant_sku,
            pv.color_name as variant_color_name,
            pv.size as variant_size
     FROM product_images pi
     LEFT JOIN product_variants pv ON pi.variant_id = pv.id
     WHERE pi.product_id = $1
     ORDER BY pi.sort_order ASC, pi.created_at ASC`,[e]);if(o.gallery=t.rows,o.primaryImage=t.rows.find(n=>n.is_primary)||t.rows[0]||null,t.rows.length>0){const n=t.rows.map(d=>d.url);o.primaryImage&&n[0]!==o.primaryImage.url?o.images=[o.primaryImage.url,...n.filter(d=>d!==o.primaryImage.url)]:o.images=n}return o.skuBase=o.sku_base,o}const x=8;async function Y(r,e,a){const u=(await r.query(`SELECT pi.*,
            pv.sku as variant_sku,
            pv.color_name as variant_color_name,
            pv.size as variant_size
     FROM product_images pi
     LEFT JOIN product_variants pv ON pi.variant_id = pv.id
     WHERE pi.product_id = $1
     ORDER BY pi.sort_order ASC, pi.created_at ASC`,[e])).rows,c=u.find(t=>t.is_primary)||u[0]||null;let i=null;return a&&(i=u.find(t=>t.variant_id===a)||c),{gallery:u,primaryImage:c,variantImage:i}}async function N(r,e){const o=(await r.query(`SELECT url FROM product_images
     WHERE product_id = $1
     ORDER BY is_primary DESC, sort_order ASC, created_at ASC`,[e])).rows.map(u=>u.url);await r.query("UPDATE products SET images = to_jsonb($1::text[]), updated_at = NOW() WHERE id = $2",[o,e])}async function X(r,e){const o=(await r.query("SELECT COUNT(*)::int as count FROM product_images WHERE product_id = $1",[e.productId])).rows[0]?.count??0;if(o>=x)throw new Error(`L\xEDmite m\xE1ximo de ${x} im\xE1genes por producto alcanzado`);const u=e.isPrimary??o===0;u&&await r.query("UPDATE product_images SET is_primary = false WHERE product_id = $1",[e.productId]);const c=e.sortOrder!==void 0?e.sortOrder:o,i=await r.query(`INSERT INTO product_images (
       product_id, variant_id, storage_key, url, alt_text, sort_order, is_primary
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,[e.productId,e.variantId||null,e.storageKey,e.url,e.altText||null,c,u]);return await N(r,e.productId),i.rows[0]}async function Z(r,e,a){const o=await r.query("SELECT * FROM product_images WHERE id = $1",[e]);if(o.rowCount===0)throw new Error(`Imagen no encontrada: ${e}`);const c=o.rows[0].product_id;a.isPrimary===!0&&await r.query("UPDATE product_images SET is_primary = false WHERE product_id = $1",[c]);const i=[],t=[e];return a.variantId!==void 0&&(t.push(a.variantId),i.push(`variant_id = $${t.length}`)),a.sortOrder!==void 0&&(t.push(a.sortOrder),i.push(`sort_order = $${t.length}`)),a.isPrimary!==void 0&&(t.push(a.isPrimary),i.push(`is_primary = $${t.length}`)),a.altText!==void 0&&(t.push(a.altText),i.push(`alt_text = $${t.length}`)),i.length>0&&await r.query(`UPDATE product_images SET ${i.join(", ")} WHERE id = $1`,t),await N(r,c),(await r.query("SELECT * FROM product_images WHERE id = $1",[e])).rows[0]}async function ee(r,e,a){for(let o=0;o<a.length;o++)await r.query("UPDATE product_images SET sort_order = $1 WHERE id = $2 AND product_id = $3",[o,a[o],e]);await N(r,e)}async function re(r,e,a){const o=await r.query("SELECT * FROM product_images WHERE id = $1 FOR UPDATE",[a]);if(o.rowCount===0)return{success:!1,deletedId:a,physicalDeleted:!1,orphanPrevented:!1,newPrimaryId:null};const u=o.rows[0],c=u.product_id,i=u.storage_key,t=u.url,n=u.is_primary;await r.query("DELETE FROM product_images WHERE id = $1",[a]);let d=null;if(n){const s=await r.query("SELECT id FROM product_images WHERE product_id = $1 ORDER BY sort_order ASC, created_at ASC LIMIT 1",[c]);s.rowCount&&s.rowCount>0&&(d=s.rows[0].id,await r.query("UPDATE product_images SET is_primary = true WHERE id = $1",[d]))}await N(r,c);const p=await r.query("SELECT 1 FROM product_images WHERE storage_key = $1 OR url = $2 LIMIT 1",[i,t]),E=await r.query("SELECT 1 FROM products WHERE images @> to_jsonb($1::text) OR images @> to_jsonb($2::text) LIMIT 1",[i,t]),y=await r.query(`SELECT 1 FROM app_settings 
     WHERE icon_url = $1 OR icon_url = $2 
        OR branding->>'logoUrl' = $1 OR branding->>'logoUrl' = $2 
     LIMIT 1`,[i,t]),k=(p.rowCount??0)>0||(E.rowCount??0)>0||(y.rowCount??0)>0;let f=!1,w=!1;if(k)w=!0,f=!1;else try{f=await e.deleteFile(t)}catch(s){console.warn(`[Storage] Advertencia: no se pudo eliminar archivo f\xEDsico ${t}:`,s),f=!1}return{success:!0,deletedId:a,physicalDeleted:f,orphanPrevented:w,newPrimaryId:d}}class R extends Error{}const P=500,H=1e6;function te(r){const e=r??{};if(!Array.isArray(e.items)||e.items.length===0)throw new R("Carg\xE1 la cantidad que entr\xF3 de al menos un producto.");if(e.items.length>P)throw new R(`Una reposici\xF3n admite hasta ${P} renglones. Cargala en dos partes.`);const a=new Map;for(const u of e.items){const c=u??{},i=typeof c.variantId=="string"?c.variantId.trim():"",t=Number(c.quantity);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(i))throw new R("Hay un producto que no se reconoce. Recarg\xE1 la p\xE1gina y prob\xE1 de nuevo.");if(!Number.isInteger(t)||t<=0)throw new R("Las cantidades tienen que ser n\xFAmeros enteros mayores a 0.");const n=(a.get(i)||0)+t;if(n>H)throw new R("Hay una cantidad demasiado grande. Revisala.");a.set(i,n)}const o=typeof e.note=="string"?e.note.replace(/\s+/g," ").trim().slice(0,120):"";return{items:[...a.entries()].map(([u,c])=>({variantId:u,quantity:c})),note:o}}async function ae(r,e,a,o){const u=[...e].sort((t,n)=>t.variantId.localeCompare(n.variantId)),c=a?`Reposici\xF3n: ${a}`:"Reposici\xF3n",i=[];for(const t of u){const n=await r.query(`SELECT v.id, v.sku, v.physical_stock, v.reserved_stock, p.is_active
         FROM product_variants v JOIN products p ON p.id = v.product_id
        WHERE v.id = $1 FOR UPDATE OF v`,[t.variantId]);if(n.rowCount===0)throw new R("Uno de los productos ya no existe. Recarg\xE1 la p\xE1gina y prob\xE1 de nuevo.");const d=n.rows[0];if(!d.is_active)throw new R(`El producto de c\xF3digo ${d.sku} est\xE1 archivado: no se le puede sumar stock.`);const p=parseInt(d.physical_stock,10),E=parseInt(d.reserved_stock,10),y=p+t.quantity;await r.query("UPDATE product_variants SET physical_stock = $1, updated_at = NOW() WHERE id = $2",[y,t.variantId]),await r.query(`INSERT INTO inventory_movements (
         variant_id, movement_type, quantity, physical_before, physical_after, reserved_before, reserved_after, reason, created_by_user_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,[t.variantId,q.IN_PURCHASE,t.quantity,p,y,E,E,c,o||null]),i.push({variantId:t.variantId,sku:d.sku,added:t.quantity,physicalStock:y})}return{variants:i.length,units:i.reduce((t,n)=>t+n.added,0),results:i}}export{C as DuplicateSkuError,x as MAX_PRODUCT_IMAGES,_ as ProductInputError,P as RESTOCK_MAX_ITEMS,H as RESTOCK_MAX_UNITS,R as RestockInputError,X as addProductImage,Q as adjustStock,J as archiveProduct,j as computeMatrixStockTotals,G as createProductWithVariants,re as deleteProductImageSafely,Y as getProductImages,K as getProductWithVariants,ee as reorderProductImages,ae as restockVariants,N as syncLegacyProductImages,Z as updateProductImage,F as validateProductPricing,te as validateRestockInput};
