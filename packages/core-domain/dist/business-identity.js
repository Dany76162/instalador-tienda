import c from"qrcode";const f={businessName:"Distribuidora Mayorista",legalName:null,contactPhone:"+5491100000000",contactEmail:"contacto@mayorista.com",whatsappPhone:"+5491100000000",address:"Calle Mayorista 123",city:"Ciudad Aut\xF3noma de Buenos Aires",province:"Buenos Aires",currency:"ARS",primaryColor:"#2563eb",secondaryColor:"#1e40af",logoUrl:null,iconUrl:null,faviconUrl:null,businessTimezone:"America/Argentina/Buenos_Aires",businessSegments:["Mujer","Hombre"],minimumOrderAmount:0,assistantName:"Asistente Virtual",assistantWelcomeMessage:"\xA1Hola! Te damos la bienvenida a nuestro cat\xE1logo mayorista. Pod\xE9s consultar modelos, talles, colores, ofertas y disponibilidad en tiempo real, y armar tu pedido f\xE1cilmente. \xBFEn qu\xE9 podemos ayudarte hoy?",publicSlug:"catalogo-mayorista",publicBaseUrl:null};function T(e){if(!e||typeof e!="string")return"catalogo-mayorista";const o=e.toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");return!o||o.length===0?"catalogo-mayorista":o.slice(0,80)}function g(e){return!e||typeof e!="string"?{valid:!1,error:"El slug p\xFAblico es obligatorio"}:e.length<3?{valid:!1,error:"El slug debe tener al menos 3 caracteres"}:e.length>80?{valid:!1,error:"El slug no puede superar los 80 caracteres"}:/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e)?{valid:!0}:{valid:!1,error:"El slug solo puede contener letras min\xFAsculas, n\xFAmeros y guiones separados"}}function h(e){const o=(e.publicBaseUrl||"").trim(),t=T(e.publicSlug||"catalogo-mayorista");if(o){let a=o;return/^https?:\/\//i.test(a)||(a=`https://${a}`),a=a.replace(/\/+$/,""),{status:"CONFIGURED",url:`${a}/catalogo`,source:"CUSTOM_DOMAIN"}}return{status:"COMMERCIAL_URL_NOT_CONFIGURED",url:null,source:"NONE",previewUrl:`/catalogo?slug=${t}`}}async function E(e,o={}){if(!e||typeof e!="string")throw new Error("URL de destino inv\xE1lida para generar c\xF3digo QR");return await c.toBuffer(e,{type:"png",width:o.size||600,margin:o.margin||2,errorCorrectionLevel:"M",color:{dark:"#000000",light:"#ffffff"}})}async function y(e,o={}){if(!e||typeof e!="string")throw new Error("URL de destino inv\xE1lida para generar c\xF3digo QR");return await c.toString(e,{type:"svg",margin:o.margin||2,errorCorrectionLevel:"M"})}function C(e,o,t){const a=e.replace(/[^0-9]/g,""),s=t||`\xA1Hola ${o}! Vi su cat\xE1logo comercial y quisiera consultar modelos y hacer un pedido.`;return`https://wa.me/${a}?text=${encodeURIComponent(s)}`}function n(e){return e.replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)")}function b(e){const{businessName:o,commercialUrl:t,whatsappPhone:a,address:s}=e,r=[];r.push("1.5 w 25 25 m 570 25 l 570 817 l 25 817 l 25 25 l S"),r.push("0.5 w 30 30 m 565 30 l 565 812 l 30 812 l 30 30 l S");const u=n(o.toUpperCase());r.push(`BT /F1 26 Tf 50 760 Td (${u}) Tj ET`),r.push("BT /F1 12 Tf 50 740 Td (VENTA Y DISTRIBUCION MAYORISTA) Tj ET"),r.push("2.0 w 50 725 m 545 725 l S"),r.push("BT /F1 22 Tf 50 685 Td (Compre mas rapido y directo) Tj ET"),r.push("BT /F1 12 Tf 50 660 Td (Escanea el codigo QR con tu celular para ver catalogo y precios.) Tj ET"),r.push("BT /F1 12 Tf 50 642 Td (Arma tu pedido mayorista en pocos pasos antes de pasar a retirar.) Tj ET"),r.push("0.8 w 145 285 m 450 285 l 450 590 l 145 590 l 145 285 l S"),r.push("BT /F1 14 Tf 200 565 Td ([ CODIGO QR DE ACCESO DIRECTO ]) Tj ET"),r.push("BT /F1 10 Tf 175 440 Td (ESCANEE AQUI CON LA CAMARA DE SU CELULAR) Tj ET"),r.push("BT /F1 9 Tf 210 420 Td (SIN NECESIDAD DE INSTALAR APPS) Tj ET");const p=n(t.replace(/^https?:\/\//i,""));r.push("0.8 w 50 250 m 545 250 l S"),r.push("BT /F1 11 Tf 50 230 Td (O ingrese desde su navegador a:) Tj ET"),r.push(`BT /F1 14 Tf 50 210 Td (${p}) Tj ET`),r.push("BT /F1 10 Tf 50 170 Td (* Consulta modelos, talles, curvas, colores y stock disponible en tiempo real.) Tj ET"),r.push("BT /F1 10 Tf 50 152 Td (* Accede a listas de precios por cantidad, packs cerrados y promociones.) Tj ET"),r.push("BT /F1 10 Tf 50 134 Td (* Nuestro asistente virtual te ayuda a preparar tu pedido rapidamente.) Tj ET"),r.push("0.5 w 50 115 m 545 115 l S"),a&&r.push(`BT /F1 10 Tf 50 95 Td (WhatsApp Comercial: ${n(a)}) Tj ET`),s&&r.push(`BT /F1 9 Tf 50 80 Td (Direccion: ${n(s)}) Tj ET`),r.push("BT /F1 7 Tf 50 50 Td (Material publicitario y comercial informativo. No valido como comprobante fiscal.) Tj ET");const l=r.join(`
`),i=Buffer.byteLength(l,"utf-8"),d=`%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
4 0 obj
<< /Length ${i} >>
stream
${l}
endstream
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000240 00000 n 
0000000${(300+i).toString().padStart(3,"0")} 00000 n 
trailer
<< /Size 6 /Root 1 0 R >>
startxref
${380+i}
%%EOF`;return Buffer.from(d,"utf-8")}export{f as DEFAULT_BUSINESS_IDENTITY,b as generateCommercialPosterPdf,E as generateCommercialQrPng,y as generateCommercialQrSvg,C as generateWhatsAppChatLink,T as normalizePublicSlug,h as resolveCommercialUrl,g as validatePublicSlug};
