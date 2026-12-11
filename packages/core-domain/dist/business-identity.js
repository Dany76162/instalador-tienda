import d from"qrcode";const j={businessName:"Distribuidora Mayorista",legalName:null,contactPhone:"+5491100000000",contactEmail:"contacto@mayorista.com",whatsappPhone:"+5491100000000",address:"Calle Mayorista 123",city:"Ciudad Aut\xF3noma de Buenos Aires",province:"Buenos Aires",currency:"ARS",primaryColor:"#2563eb",secondaryColor:"#1e40af",logoUrl:null,iconUrl:null,faviconUrl:null,businessTimezone:"America/Argentina/Buenos_Aires",businessSegments:["Mujer","Hombre"],minimumOrderAmount:0,assistantName:"Asistente Virtual",assistantWelcomeMessage:"\xA1Hola! Te damos la bienvenida a nuestro cat\xE1logo mayorista. Pod\xE9s consultar modelos, talles, colores, ofertas y disponibilidad en tiempo real, y armar tu pedido f\xE1cilmente. \xBFEn qu\xE9 podemos ayudarte hoy?",publicSlug:"catalogo-mayorista",publicBaseUrl:null};function B(e){if(!e||typeof e!="string")return"catalogo-mayorista";const r=e.toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");return!r||r.length===0?"catalogo-mayorista":r.slice(0,80)}function R(e){return!e||typeof e!="string"?{valid:!1,error:"El slug p\xFAblico es obligatorio"}:e.length<3?{valid:!1,error:"El slug debe tener al menos 3 caracteres"}:e.length>80?{valid:!1,error:"El slug no puede superar los 80 caracteres"}:/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e)?{valid:!0}:{valid:!1,error:"El slug solo puede contener letras min\xFAsculas, n\xFAmeros y guiones separados"}}function v(e){const r=(e.publicBaseUrl||"").trim(),t=B(e.publicSlug||"catalogo-mayorista");if(r){let a=r;return/^https?:\/\//i.test(a)||(a=`https://${a}`),a=a.replace(/\/+$/,""),{status:"CONFIGURED",url:`${a}/catalogo`,homeUrl:`${a}/`,source:"CUSTOM_DOMAIN"}}return{status:"COMMERCIAL_URL_NOT_CONFIGURED",url:null,homeUrl:null,source:"NONE",previewUrl:`/catalogo?slug=${t}`}}async function U(e,r={}){if(!e||typeof e!="string")throw new Error("URL de destino inv\xE1lida para generar c\xF3digo QR");return await d.toBuffer(e,{type:"png",width:r.size||600,margin:r.margin||2,errorCorrectionLevel:"M",color:{dark:"#000000",light:"#ffffff"}})}async function $(e,r={}){if(!e||typeof e!="string")throw new Error("URL de destino inv\xE1lida para generar c\xF3digo QR");return await d.toString(e,{type:"svg",margin:r.margin||2,errorCorrectionLevel:"M"})}function N(e,r,t){const a=e.replace(/[^0-9]/g,""),s=t||`\xA1Hola ${r}! Vi su cat\xE1logo comercial y quisiera consultar modelos y hacer un pedido.`;return`https://wa.me/${a}?text=${encodeURIComponent(s)}`}function u(e){return e.replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)")}function w(e){const{businessName:r,commercialUrl:t,whatsappPhone:a,address:s}=e,o=[];o.push("1.5 w 25 25 m 570 25 l 570 817 l 25 817 l 25 25 l S"),o.push("0.5 w 30 30 m 565 30 l 565 812 l 30 812 l 30 30 l S");const h=u(r.toUpperCase());o.push(`BT /F1 26 Tf 50 760 Td (${h}) Tj ET`),o.push("BT /F1 12 Tf 50 740 Td (VENTA Y DISTRIBUCION MAYORISTA) Tj ET"),o.push("2.0 w 50 725 m 545 725 l S"),o.push("BT /F1 22 Tf 50 685 Td (Compre mas rapido y directo) Tj ET"),o.push("BT /F1 12 Tf 50 660 Td (Escanea el codigo QR con tu celular para ver catalogo y precios.) Tj ET"),o.push("BT /F1 12 Tf 50 642 Td (Arma tu pedido mayorista en pocos pasos antes de pasar a retirar.) Tj ET"),o.push("0.8 w 145 285 m 450 285 l 450 590 l 145 590 l 145 285 l S");const T=d.create(t,{errorCorrectionLevel:"M"}),n=T.modules.size,m=230,i=m/(n+8),y=145+(305-m)/2,E=580,f=[];for(let l=0;l<n;l++)for(let c=0;c<n;c++)if(T.modules.data[l*n+c]){const S=y+(c+4)*i,A=E-(l+5)*i;f.push(`${S.toFixed(2)} ${A.toFixed(2)} ${i.toFixed(2)} ${i.toFixed(2)} re`)}o.push(`0 g ${f.join(" ")} f`),o.push("BT /F1 10 Tf 175 330 Td (ESCANEE AQUI CON LA CAMARA DE SU CELULAR) Tj ET"),o.push("BT /F1 9 Tf 210 312 Td (SIN NECESIDAD DE INSTALAR APPS) Tj ET");const b=u(t.replace(/^https?:\/\//i,""));o.push("0.8 w 50 250 m 545 250 l S"),o.push("BT /F1 11 Tf 50 230 Td (O ingrese desde su navegador a:) Tj ET"),o.push(`BT /F1 14 Tf 50 210 Td (${b}) Tj ET`),o.push("BT /F1 10 Tf 50 170 Td (* Consulta modelos, talles, curvas, colores y stock disponible en tiempo real.) Tj ET"),o.push("BT /F1 10 Tf 50 152 Td (* Accede a listas de precios por cantidad, packs cerrados y promociones.) Tj ET"),o.push("BT /F1 10 Tf 50 134 Td (* Nuestro asistente virtual te ayuda a preparar tu pedido rapidamente.) Tj ET"),o.push("0.5 w 50 115 m 545 115 l S"),a&&o.push(`BT /F1 10 Tf 50 95 Td (WhatsApp Comercial: ${u(a)}) Tj ET`),s&&o.push(`BT /F1 9 Tf 50 80 Td (Direccion: ${u(s)}) Tj ET`),o.push("BT /F1 7 Tf 50 50 Td (Material publicitario y comercial informativo. No valido como comprobante fiscal.) Tj ET");const g=o.join(`
`),p=Buffer.byteLength(g,"utf-8"),C=`%PDF-1.4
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
<< /Length ${p} >>
stream
${g}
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
0000000${(300+p).toString().padStart(3,"0")} 00000 n 
trailer
<< /Size 6 /Root 1 0 R >>
startxref
${380+p}
%%EOF`;return Buffer.from(C,"utf-8")}export{j as DEFAULT_BUSINESS_IDENTITY,w as generateCommercialPosterPdf,U as generateCommercialQrPng,$ as generateCommercialQrSvg,N as generateWhatsAppChatLink,B as normalizePublicSlug,v as resolveCommercialUrl,R as validatePublicSlug};
