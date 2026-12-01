import{validateSaleUnitInput as b}from"./sale-unit.js";import{validateProductBrand as A,validateProductDetails as P}from"./product-details.js";import{InventoryMovementType as k}from"@mayoristas/shared";class O extends Error{constructor(e){super(e),this.name="DuplicateSkuError"}}function D(r,e,a){const s={};let u=0;for(const i of r){let t=0;for(const n of e){const d=`${i.name}_${n}`,p=Math.max(0,a[d]||0);t+=p}s[i.name]=t,u+=t}const c=r.length*e.length;return{colorSubtotals:s,totalStock:u,variantsCount:c,colorsCount:r.length,sizesCount:e.length}}async function V(r,e,a){const s=await r.query("SELECT id FROM products WHERE sku_base = $1",[e.skuBase.trim().toUpperCase()]);if(s.rowCount&&s.rowCount>0)throw new O(`El SKU base '${e.skuBase}' ya se encuentra registrado`);const u=e.saleModes&&e.saleModes.length>0?e.saleModes:["UNIT"],c=b(e.saleUnit),i=A(e.brand),t=P(e.details),d=(await r.query(`INSERT INTO products (
      name, sku_base, description, category, images,
      base_price, wholesale_price, cost_price, min_wholesale_units,
      product_type_id, sale_modes,
      sale_unit_name, sale_unit_size, sale_unit_mixable, sale_unit_loose, brand, details
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
    RETURNING id, name, sku_base, category, base_price, wholesale_price, is_active, product_type_id, sale_modes`,[e.name.trim(),e.skuBase.trim().toUpperCase(),e.description?.trim()||null,e.category.trim(),JSON.stringify(e.images||[]),e.basePrice.toFixed(2),e.wholesalePrice.toFixed(2),e.costPrice?e.costPrice.toFixed(2):null,e.minWholesaleUnits||1,e.productTypeId||null,JSON.stringify(u),c?c.name:null,c?c.size:1,c?c.mixable:!1,c?c.looseAllowed:!1,i,JSON.stringify(t)])).rows[0],p=[],m=new Set;for(const o of e.variants){const _=o.size?.trim()||o.attributeValues?.size||o.attributeValues?.talle||"UNICO",R=o.colorName?.trim()||o.attributeValues?.color||o.attributeValues?.colorName||"UNICO",w=o.colorHex?.trim()||"#000000",y=o.attributeValues||{size:_,color:R},g=S=>S.normalize("NFD").replace(/[^a-zA-Z0-9]/g,"").toUpperCase();let l=o.sku?.trim().toUpperCase()||"";if(!l){const S=`${e.skuBase.trim().toUpperCase()}-${g(R).slice(0,3)||"X"}-${g(_).slice(0,12)||"X"}`;l=S;for(let U=2;m.has(l);U++)l=`${S}-${U}`}if(m.has(l))throw new O(`El SKU de variante '${l}' est\xE1 duplicado en la solicitud`);m.add(l);const T=await r.query("SELECT id FROM product_variants WHERE sku = $1",[l]);if(T.rowCount&&T.rowCount>0)throw new O(`El SKU de variante '${l}' ya existe`);const I=Math.max(0,o.initialStock||0),C=(await r.query(`INSERT INTO product_variants (
        product_id, sku, size, color_name, color_hex, attribute_values, physical_stock, reserved_stock
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 0)
      RETURNING id, sku, size, color_name, color_hex, attribute_values, physical_stock, reserved_stock`,[d.id,l,_,R,w,JSON.stringify(y),I])).rows[0];p.push(C),I>0&&await r.query(`INSERT INTO inventory_movements (
          variant_id, movement_type, quantity,
          physical_before, physical_after,
          reserved_before, reserved_after,
          reason, created_by_user_id
        ) VALUES ($1, $2, $3, 0, $3, 0, 0, $4, $5)`,[C.id,k.IN_PURCHASE,I,"Carga inicial al crear producto",a||null])}const E=[];if(e.priceTiers&&e.priceTiers.length>0)for(const o of e.priceTiers){const _=await r.query(`
        INSERT INTO price_tiers (product_id, min_quantity, max_quantity, unit_price, discount_percentage)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *;
      `,[d.id,o.minQuantity,o.maxQuantity||null,o.unitPrice.toFixed(2),o.discountPercentage?o.discountPercentage.toFixed(2):null]);E.push(_.rows[0])}const N=[];if(e.curves&&e.curves.length>0)for(const o of e.curves){const R=(await r.query(`
        INSERT INTO product_curves (product_id, name, total_units, price)
        VALUES ($1, $2, $3, $4)
        RETURNING *;
      `,[d.id,o.name.trim(),o.totalUnits,o.price?o.price.toFixed(2):null])).rows[0],w=[];for(const y of o.items){const g=p.find(T=>T.size===y.size&&(!y.colorName||T.color_name===y.colorName)),l=await r.query(`
          INSERT INTO product_curve_items (curve_id, variant_id, size, color_name, quantity)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING *;
        `,[R.id,g?g.id:null,y.size,y.colorName||null,y.quantity]);w.push(l.rows[0])}}const v=[];if(e.packs&&e.packs.length>0)for(const o of e.packs){const _=await r.query(`
        INSERT INTO product_packs (product_id, name, pack_type, total_units, pack_price)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *;
      `,[d.id,o.name.trim(),o.packType||"ASSORTED",o.totalUnits,o.packPrice.toFixed(2)]);v.push(_.rows[0])}const $=[];if(e.images&&e.images.length>0){let o=0;for(const _ of e.images){const R=o===0,w=await r.query(`
        INSERT INTO product_images (product_id, storage_key, url, alt_text, sort_order, is_primary)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *;
      `,[d.id,_,_,d.name,o,R]);$.push(w.rows[0]),o++}}return{...d,variants:p,priceTiers:E,curves:N,packs:v,gallery:$,primaryImage:$.find(o=>o.is_primary)||$[0]||null}}async function z(r,e,a,s,u){if(a<0)throw new Error("El stock f\xEDsico no puede ser negativo");const c=await r.query(`SELECT id, sku, physical_stock, reserved_stock 
     FROM product_variants 
     WHERE id = $1 
     FOR UPDATE`,[e]);if(c.rowCount===0)throw new Error(`Variante no encontrada: ${e}`);const i=c.rows[0],t=parseInt(i.physical_stock,10),n=parseInt(i.reserved_stock,10);if(a<n)throw new Error(`El nuevo stock f\xEDsico (${a}) no puede ser menor al stock reservado comprometido (${n})`);const d=a-t;return await r.query(`UPDATE product_variants 
     SET physical_stock = $1, updated_at = NOW() 
     WHERE id = $2`,[a,e]),await r.query(`INSERT INTO inventory_movements (
      variant_id, movement_type, quantity,
      physical_before, physical_after,
      reserved_before, reserved_after,
      reason, created_by_user_id
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,[e,k.MANUAL_ADJUSTMENT,d,t,a,n,n,s,u||null]),{variantId:i.id,sku:i.sku,physicalStock:a,reservedStock:n,availableStock:a-n}}async function B(r,e){const a=await r.query(`UPDATE products 
     SET is_active = false, archived_at = NOW(), updated_at = NOW() 
     WHERE id = $1 
     RETURNING id, name, sku_base, is_active, archived_at`,[e]);if(a.rowCount===0)throw new Error(`Producto no encontrado: ${e}`);return a.rows[0]}async function G(r,e){const a=await r.query(`SELECT p.*,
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
     GROUP BY p.id`,[e]);if(a.rowCount===0)return null;const s=a.rows[0],u=await r.query("SELECT * FROM price_tiers WHERE product_id = $1 ORDER BY min_quantity ASC",[e]);s.priceTiers=u.rows.map(n=>({...n,minQuantity:Number(n.min_quantity),maxQuantity:n.max_quantity===null?null:Number(n.max_quantity),unitPrice:Number(n.unit_price),discountPercentage:n.discount_percentage===null?null:Number(n.discount_percentage)}));const c=await r.query(`SELECT c.*,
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
     GROUP BY c.id`,[e]);s.curves=c.rows;const i=await r.query("SELECT * FROM product_packs WHERE product_id = $1 AND is_active = true",[e]);s.packs=i.rows;const t=await r.query(`SELECT pi.*,
            pv.sku as variant_sku,
            pv.color_name as variant_color_name,
            pv.size as variant_size
     FROM product_images pi
     LEFT JOIN product_variants pv ON pi.variant_id = pv.id
     WHERE pi.product_id = $1
     ORDER BY pi.sort_order ASC, pi.created_at ASC`,[e]);if(s.gallery=t.rows,s.primaryImage=t.rows.find(n=>n.is_primary)||t.rows[0]||null,t.rows.length>0){const n=t.rows.map(d=>d.url);s.primaryImage&&n[0]!==s.primaryImage.url?s.images=[s.primaryImage.url,...n.filter(d=>d!==s.primaryImage.url)]:s.images=n}return s.skuBase=s.sku_base,s}const q=8;async function j(r,e,a){const u=(await r.query(`SELECT pi.*,
            pv.sku as variant_sku,
            pv.color_name as variant_color_name,
            pv.size as variant_size
     FROM product_images pi
     LEFT JOIN product_variants pv ON pi.variant_id = pv.id
     WHERE pi.product_id = $1
     ORDER BY pi.sort_order ASC, pi.created_at ASC`,[e])).rows,c=u.find(t=>t.is_primary)||u[0]||null;let i=null;return a&&(i=u.find(t=>t.variant_id===a)||c),{gallery:u,primaryImage:c,variantImage:i}}async function h(r,e){const s=(await r.query(`SELECT url FROM product_images
     WHERE product_id = $1
     ORDER BY is_primary DESC, sort_order ASC, created_at ASC`,[e])).rows.map(u=>u.url);await r.query("UPDATE products SET images = to_jsonb($1::text[]), updated_at = NOW() WHERE id = $2",[s,e])}async function J(r,e){const s=(await r.query("SELECT COUNT(*)::int as count FROM product_images WHERE product_id = $1",[e.productId])).rows[0]?.count??0;if(s>=q)throw new Error(`L\xEDmite m\xE1ximo de ${q} im\xE1genes por producto alcanzado`);const u=e.isPrimary??s===0;u&&await r.query("UPDATE product_images SET is_primary = false WHERE product_id = $1",[e.productId]);const c=e.sortOrder!==void 0?e.sortOrder:s,i=await r.query(`INSERT INTO product_images (
       product_id, variant_id, storage_key, url, alt_text, sort_order, is_primary
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,[e.productId,e.variantId||null,e.storageKey,e.url,e.altText||null,c,u]);return await h(r,e.productId),i.rows[0]}async function Y(r,e,a){const s=await r.query("SELECT * FROM product_images WHERE id = $1",[e]);if(s.rowCount===0)throw new Error(`Imagen no encontrada: ${e}`);const c=s.rows[0].product_id;a.isPrimary===!0&&await r.query("UPDATE product_images SET is_primary = false WHERE product_id = $1",[c]);const i=[],t=[e];return a.variantId!==void 0&&(t.push(a.variantId),i.push(`variant_id = $${t.length}`)),a.sortOrder!==void 0&&(t.push(a.sortOrder),i.push(`sort_order = $${t.length}`)),a.isPrimary!==void 0&&(t.push(a.isPrimary),i.push(`is_primary = $${t.length}`)),a.altText!==void 0&&(t.push(a.altText),i.push(`alt_text = $${t.length}`)),i.length>0&&await r.query(`UPDATE product_images SET ${i.join(", ")} WHERE id = $1`,t),await h(r,c),(await r.query("SELECT * FROM product_images WHERE id = $1",[e])).rows[0]}async function K(r,e,a){for(let s=0;s<a.length;s++)await r.query("UPDATE product_images SET sort_order = $1 WHERE id = $2 AND product_id = $3",[s,a[s],e]);await h(r,e)}async function X(r,e,a){const s=await r.query("SELECT * FROM product_images WHERE id = $1 FOR UPDATE",[a]);if(s.rowCount===0)return{success:!1,deletedId:a,physicalDeleted:!1,orphanPrevented:!1,newPrimaryId:null};const u=s.rows[0],c=u.product_id,i=u.storage_key,t=u.url,n=u.is_primary;await r.query("DELETE FROM product_images WHERE id = $1",[a]);let d=null;if(n){const o=await r.query("SELECT id FROM product_images WHERE product_id = $1 ORDER BY sort_order ASC, created_at ASC LIMIT 1",[c]);o.rowCount&&o.rowCount>0&&(d=o.rows[0].id,await r.query("UPDATE product_images SET is_primary = true WHERE id = $1",[d]))}await h(r,c);const p=await r.query("SELECT 1 FROM product_images WHERE storage_key = $1 OR url = $2 LIMIT 1",[i,t]),m=await r.query("SELECT 1 FROM products WHERE images @> to_jsonb($1::text) OR images @> to_jsonb($2::text) LIMIT 1",[i,t]),E=await r.query(`SELECT 1 FROM app_settings 
     WHERE icon_url = $1 OR icon_url = $2 
        OR branding->>'logoUrl' = $1 OR branding->>'logoUrl' = $2 
     LIMIT 1`,[i,t]),N=(p.rowCount??0)>0||(m.rowCount??0)>0||(E.rowCount??0)>0;let v=!1,$=!1;if(N)$=!0,v=!1;else try{v=await e.deleteFile(t)}catch(o){console.warn(`[Storage] Advertencia: no se pudo eliminar archivo f\xEDsico ${t}:`,o),v=!1}return{success:!0,deletedId:a,physicalDeleted:v,orphanPrevented:$,newPrimaryId:d}}class f extends Error{}const x=500,L=1e6;function Q(r){const e=r??{};if(!Array.isArray(e.items)||e.items.length===0)throw new f("Carg\xE1 la cantidad que entr\xF3 de al menos un producto.");if(e.items.length>x)throw new f(`Una reposici\xF3n admite hasta ${x} renglones. Cargala en dos partes.`);const a=new Map;for(const u of e.items){const c=u??{},i=typeof c.variantId=="string"?c.variantId.trim():"",t=Number(c.quantity);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(i))throw new f("Hay un producto que no se reconoce. Recarg\xE1 la p\xE1gina y prob\xE1 de nuevo.");if(!Number.isInteger(t)||t<=0)throw new f("Las cantidades tienen que ser n\xFAmeros enteros mayores a 0.");const n=(a.get(i)||0)+t;if(n>L)throw new f("Hay una cantidad demasiado grande. Revisala.");a.set(i,n)}const s=typeof e.note=="string"?e.note.replace(/\s+/g," ").trim().slice(0,120):"";return{items:[...a.entries()].map(([u,c])=>({variantId:u,quantity:c})),note:s}}async function Z(r,e,a,s){const u=[...e].sort((t,n)=>t.variantId.localeCompare(n.variantId)),c=a?`Reposici\xF3n: ${a}`:"Reposici\xF3n",i=[];for(const t of u){const n=await r.query(`SELECT v.id, v.sku, v.physical_stock, v.reserved_stock, p.is_active
         FROM product_variants v JOIN products p ON p.id = v.product_id
        WHERE v.id = $1 FOR UPDATE OF v`,[t.variantId]);if(n.rowCount===0)throw new f("Uno de los productos ya no existe. Recarg\xE1 la p\xE1gina y prob\xE1 de nuevo.");const d=n.rows[0];if(!d.is_active)throw new f(`El producto de c\xF3digo ${d.sku} est\xE1 archivado: no se le puede sumar stock.`);const p=parseInt(d.physical_stock,10),m=parseInt(d.reserved_stock,10),E=p+t.quantity;await r.query("UPDATE product_variants SET physical_stock = $1, updated_at = NOW() WHERE id = $2",[E,t.variantId]),await r.query(`INSERT INTO inventory_movements (
         variant_id, movement_type, quantity, physical_before, physical_after, reserved_before, reserved_after, reason, created_by_user_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,[t.variantId,k.IN_PURCHASE,t.quantity,p,E,m,m,c,s||null]),i.push({variantId:t.variantId,sku:d.sku,added:t.quantity,physicalStock:E})}return{variants:i.length,units:i.reduce((t,n)=>t+n.added,0),results:i}}export{O as DuplicateSkuError,q as MAX_PRODUCT_IMAGES,x as RESTOCK_MAX_ITEMS,L as RESTOCK_MAX_UNITS,f as RestockInputError,J as addProductImage,z as adjustStock,B as archiveProduct,D as computeMatrixStockTotals,V as createProductWithVariants,X as deleteProductImageSafely,j as getProductImages,G as getProductWithVariants,K as reorderProductImages,Z as restockVariants,h as syncLegacyProductImages,Y as updateProductImage,Q as validateRestockInput};
