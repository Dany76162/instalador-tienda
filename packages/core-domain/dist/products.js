import{validateSaleUnitInput as x}from"./sale-unit.js";import{validateProductBrand as q,validateProductDetails as b}from"./product-details.js";import{InventoryMovementType as C}from"@mayoristas/shared";class k extends Error{constructor(e){super(e),this.name="DuplicateSkuError"}}function M(r,e,t){const a={};let u=0;for(const i of r){let o=0;for(const n of e){const d=`${i.name}_${n}`,m=Math.max(0,t[d]||0);o+=m}a[i.name]=o,u+=o}const c=r.length*e.length;return{colorSubtotals:a,totalStock:u,variantsCount:c,colorsCount:r.length,sizesCount:e.length}}async function W(r,e,t){const a=await r.query("SELECT id FROM products WHERE sku_base = $1",[e.skuBase.trim().toUpperCase()]);if(a.rowCount&&a.rowCount>0)throw new k(`El SKU base '${e.skuBase}' ya se encuentra registrado`);const u=e.saleModes&&e.saleModes.length>0?e.saleModes:["UNIT"],c=x(e.saleUnit),i=q(e.brand),o=b(e.details),d=(await r.query(`INSERT INTO products (
      name, sku_base, description, category, images,
      base_price, wholesale_price, cost_price, min_wholesale_units,
      product_type_id, sale_modes,
      sale_unit_name, sale_unit_size, sale_unit_mixable, sale_unit_loose, brand, details
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
    RETURNING id, name, sku_base, category, base_price, wholesale_price, is_active, product_type_id, sale_modes`,[e.name.trim(),e.skuBase.trim().toUpperCase(),e.description?.trim()||null,e.category.trim(),JSON.stringify(e.images||[]),e.basePrice.toFixed(2),e.wholesalePrice.toFixed(2),e.costPrice?e.costPrice.toFixed(2):null,e.minWholesaleUnits||1,e.productTypeId||null,JSON.stringify(u),c?c.name:null,c?c.size:1,c?c.mixable:!1,c?c.looseAllowed:!1,i,JSON.stringify(o)])).rows[0],m=[],R=new Set;for(const s of e.variants){const _=s.size?.trim()||s.attributeValues?.size||s.attributeValues?.talle||"UNICO",$=s.colorName?.trim()||s.attributeValues?.color||s.attributeValues?.colorName||"UNICO",v=s.colorHex?.trim()||"#000000",p=s.attributeValues||{size:_,color:$},f=T=>T.normalize("NFD").replace(/[^a-zA-Z0-9]/g,"").toUpperCase();let l=s.sku?.trim().toUpperCase()||"";if(!l){const T=`${e.skuBase.trim().toUpperCase()}-${f($).slice(0,3)||"X"}-${f(_).slice(0,12)||"X"}`;l=T;for(let I=2;R.has(l);I++)l=`${T}-${I}`}if(R.has(l))throw new k(`El SKU de variante '${l}' est\xE1 duplicado en la solicitud`);R.add(l);const w=await r.query("SELECT id FROM product_variants WHERE sku = $1",[l]);if(w.rowCount&&w.rowCount>0)throw new k(`El SKU de variante '${l}' ya existe`);const h=Math.max(0,s.initialStock||0),O=(await r.query(`INSERT INTO product_variants (
        product_id, sku, size, color_name, color_hex, attribute_values, physical_stock, reserved_stock
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 0)
      RETURNING id, sku, size, color_name, color_hex, attribute_values, physical_stock, reserved_stock`,[d.id,l,_,$,v,JSON.stringify(p),h])).rows[0];m.push(O),h>0&&await r.query(`INSERT INTO inventory_movements (
          variant_id, movement_type, quantity,
          physical_before, physical_after,
          reserved_before, reserved_after,
          reason, created_by_user_id
        ) VALUES ($1, $2, $3, 0, $3, 0, 0, $4, $5)`,[O.id,C.IN_PURCHASE,h,"Carga inicial al crear producto",t||null])}const g=[];if(e.priceTiers&&e.priceTiers.length>0)for(const s of e.priceTiers){const _=await r.query(`
        INSERT INTO price_tiers (product_id, min_quantity, max_quantity, unit_price, discount_percentage)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *;
      `,[d.id,s.minQuantity,s.maxQuantity||null,s.unitPrice.toFixed(2),s.discountPercentage?s.discountPercentage.toFixed(2):null]);g.push(_.rows[0])}const N=[];if(e.curves&&e.curves.length>0)for(const s of e.curves){const $=(await r.query(`
        INSERT INTO product_curves (product_id, name, total_units, price)
        VALUES ($1, $2, $3, $4)
        RETURNING *;
      `,[d.id,s.name.trim(),s.totalUnits,s.price?s.price.toFixed(2):null])).rows[0],v=[];for(const p of s.items){const f=m.find(w=>w.size===p.size&&(!p.colorName||w.color_name===p.colorName)),l=await r.query(`
          INSERT INTO product_curve_items (curve_id, variant_id, size, color_name, quantity)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING *;
        `,[$.id,f?f.id:null,p.size,p.colorName||null,p.quantity]);v.push(l.rows[0])}}const E=[];if(e.packs&&e.packs.length>0)for(const s of e.packs){const _=await r.query(`
        INSERT INTO product_packs (product_id, name, pack_type, total_units, pack_price)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *;
      `,[d.id,s.name.trim(),s.packType||"ASSORTED",s.totalUnits,s.packPrice.toFixed(2)]);E.push(_.rows[0])}const y=[];if(e.images&&e.images.length>0){let s=0;for(const _ of e.images){const $=s===0,v=await r.query(`
        INSERT INTO product_images (product_id, storage_key, url, alt_text, sort_order, is_primary)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *;
      `,[d.id,_,_,d.name,s,$]);y.push(v.rows[0]),s++}}return{...d,variants:m,priceTiers:g,curves:N,packs:E,gallery:y,primaryImage:y.find(s=>s.is_primary)||y[0]||null}}async function H(r,e,t,a,u){if(t<0)throw new Error("El stock f\xEDsico no puede ser negativo");const c=await r.query(`SELECT id, sku, physical_stock, reserved_stock 
     FROM product_variants 
     WHERE id = $1 
     FOR UPDATE`,[e]);if(c.rowCount===0)throw new Error(`Variante no encontrada: ${e}`);const i=c.rows[0],o=parseInt(i.physical_stock,10),n=parseInt(i.reserved_stock,10);if(t<n)throw new Error(`El nuevo stock f\xEDsico (${t}) no puede ser menor al stock reservado comprometido (${n})`);const d=t-o;return await r.query(`UPDATE product_variants 
     SET physical_stock = $1, updated_at = NOW() 
     WHERE id = $2`,[t,e]),await r.query(`INSERT INTO inventory_movements (
      variant_id, movement_type, quantity,
      physical_before, physical_after,
      reserved_before, reserved_after,
      reason, created_by_user_id
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,[e,C.MANUAL_ADJUSTMENT,d,o,t,n,n,a,u||null]),{variantId:i.id,sku:i.sku,physicalStock:t,reservedStock:n,availableStock:t-n}}async function D(r,e){const t=await r.query(`UPDATE products 
     SET is_active = false, archived_at = NOW(), updated_at = NOW() 
     WHERE id = $1 
     RETURNING id, name, sku_base, is_active, archived_at`,[e]);if(t.rowCount===0)throw new Error(`Producto no encontrado: ${e}`);return t.rows[0]}async function V(r,e){const t=await r.query(`SELECT p.*,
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
     GROUP BY p.id`,[e]);if(t.rowCount===0)return null;const a=t.rows[0],u=await r.query("SELECT * FROM price_tiers WHERE product_id = $1 ORDER BY min_quantity ASC",[e]);a.priceTiers=u.rows.map(n=>({...n,minQuantity:Number(n.min_quantity),maxQuantity:n.max_quantity===null?null:Number(n.max_quantity),unitPrice:Number(n.unit_price),discountPercentage:n.discount_percentage===null?null:Number(n.discount_percentage)}));const c=await r.query(`SELECT c.*,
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
     GROUP BY c.id`,[e]);a.curves=c.rows;const i=await r.query("SELECT * FROM product_packs WHERE product_id = $1 AND is_active = true",[e]);a.packs=i.rows;const o=await r.query(`SELECT pi.*,
            pv.sku as variant_sku,
            pv.color_name as variant_color_name,
            pv.size as variant_size
     FROM product_images pi
     LEFT JOIN product_variants pv ON pi.variant_id = pv.id
     WHERE pi.product_id = $1
     ORDER BY pi.sort_order ASC, pi.created_at ASC`,[e]);if(a.gallery=o.rows,a.primaryImage=o.rows.find(n=>n.is_primary)||o.rows[0]||null,o.rows.length>0){const n=o.rows.map(d=>d.url);a.primaryImage&&n[0]!==a.primaryImage.url?a.images=[a.primaryImage.url,...n.filter(d=>d!==a.primaryImage.url)]:a.images=n}return a.skuBase=a.sku_base,a}const U=8;async function z(r,e,t){const u=(await r.query(`SELECT pi.*,
            pv.sku as variant_sku,
            pv.color_name as variant_color_name,
            pv.size as variant_size
     FROM product_images pi
     LEFT JOIN product_variants pv ON pi.variant_id = pv.id
     WHERE pi.product_id = $1
     ORDER BY pi.sort_order ASC, pi.created_at ASC`,[e])).rows,c=u.find(o=>o.is_primary)||u[0]||null;let i=null;return t&&(i=u.find(o=>o.variant_id===t)||c),{gallery:u,primaryImage:c,variantImage:i}}async function S(r,e){const a=(await r.query(`SELECT url FROM product_images
     WHERE product_id = $1
     ORDER BY is_primary DESC, sort_order ASC, created_at ASC`,[e])).rows.map(u=>u.url);await r.query("UPDATE products SET images = to_jsonb($1::text[]), updated_at = NOW() WHERE id = $2",[a,e])}async function B(r,e){const a=(await r.query("SELECT COUNT(*)::int as count FROM product_images WHERE product_id = $1",[e.productId])).rows[0]?.count??0;if(a>=U)throw new Error(`L\xEDmite m\xE1ximo de ${U} im\xE1genes por producto alcanzado`);const u=e.isPrimary??a===0;u&&await r.query("UPDATE product_images SET is_primary = false WHERE product_id = $1",[e.productId]);const c=e.sortOrder!==void 0?e.sortOrder:a,i=await r.query(`INSERT INTO product_images (
       product_id, variant_id, storage_key, url, alt_text, sort_order, is_primary
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,[e.productId,e.variantId||null,e.storageKey,e.url,e.altText||null,c,u]);return await S(r,e.productId),i.rows[0]}async function G(r,e,t){const a=await r.query("SELECT * FROM product_images WHERE id = $1",[e]);if(a.rowCount===0)throw new Error(`Imagen no encontrada: ${e}`);const c=a.rows[0].product_id;t.isPrimary===!0&&await r.query("UPDATE product_images SET is_primary = false WHERE product_id = $1",[c]);const i=[],o=[e];return t.variantId!==void 0&&(o.push(t.variantId),i.push(`variant_id = $${o.length}`)),t.sortOrder!==void 0&&(o.push(t.sortOrder),i.push(`sort_order = $${o.length}`)),t.isPrimary!==void 0&&(o.push(t.isPrimary),i.push(`is_primary = $${o.length}`)),t.altText!==void 0&&(o.push(t.altText),i.push(`alt_text = $${o.length}`)),i.length>0&&await r.query(`UPDATE product_images SET ${i.join(", ")} WHERE id = $1`,o),await S(r,c),(await r.query("SELECT * FROM product_images WHERE id = $1",[e])).rows[0]}async function j(r,e,t){for(let a=0;a<t.length;a++)await r.query("UPDATE product_images SET sort_order = $1 WHERE id = $2 AND product_id = $3",[a,t[a],e]);await S(r,e)}async function J(r,e,t){const a=await r.query("SELECT * FROM product_images WHERE id = $1 FOR UPDATE",[t]);if(a.rowCount===0)return{success:!1,deletedId:t,physicalDeleted:!1,orphanPrevented:!1,newPrimaryId:null};const u=a.rows[0],c=u.product_id,i=u.storage_key,o=u.url,n=u.is_primary;await r.query("DELETE FROM product_images WHERE id = $1",[t]);let d=null;if(n){const s=await r.query("SELECT id FROM product_images WHERE product_id = $1 ORDER BY sort_order ASC, created_at ASC LIMIT 1",[c]);s.rowCount&&s.rowCount>0&&(d=s.rows[0].id,await r.query("UPDATE product_images SET is_primary = true WHERE id = $1",[d]))}await S(r,c);const m=await r.query("SELECT 1 FROM product_images WHERE storage_key = $1 OR url = $2 LIMIT 1",[i,o]),R=await r.query("SELECT 1 FROM products WHERE images @> to_jsonb($1::text) OR images @> to_jsonb($2::text) LIMIT 1",[i,o]),g=await r.query(`SELECT 1 FROM app_settings 
     WHERE icon_url = $1 OR icon_url = $2 
        OR branding->>'logoUrl' = $1 OR branding->>'logoUrl' = $2 
     LIMIT 1`,[i,o]),N=(m.rowCount??0)>0||(R.rowCount??0)>0||(g.rowCount??0)>0;let E=!1,y=!1;if(N)y=!0,E=!1;else try{E=await e.deleteFile(o)}catch(s){console.warn(`[Storage] Advertencia: no se pudo eliminar archivo f\xEDsico ${o}:`,s),E=!1}return{success:!0,deletedId:t,physicalDeleted:E,orphanPrevented:y,newPrimaryId:d}}export{k as DuplicateSkuError,U as MAX_PRODUCT_IMAGES,B as addProductImage,H as adjustStock,D as archiveProduct,M as computeMatrixStockTotals,W as createProductWithVariants,J as deleteProductImageSafely,z as getProductImages,V as getProductWithVariants,j as reorderProductImages,S as syncLegacyProductImages,G as updateProductImage};
