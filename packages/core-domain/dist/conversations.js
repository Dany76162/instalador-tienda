function p(t){if(!t||typeof t!="string")return!1;const n=t.trim();if(!n)return!1;const e=n.toLowerCase();return!(e==="comprador whatsapp"||e==="cliente whatsapp"||e==="cliente instagram"||e==="cliente facebook"||e==="cliente tiktok"||e==="visitante web"||e==="invitado"||e==="contacto nuevo"||e==="usuario")}const c="ig:";function g(t){return`${c}${t}`}function u(t){return typeof t=="string"&&/^ig:\d{5,32}$/.test(t)}function _(t){return u(t)?t.slice(c.length):null}const E="fb:";function N(t){return`${E}${t}`}function d(t){return typeof t=="string"&&/^fb:\d{5,32}$/.test(t)}function f(t){return d(t)?t.slice(E.length):null}function S(t){const n=_(t);if(n)return{channel:"INSTAGRAM",userId:n};const e=f(t);return e?{channel:"MESSENGER",userId:e}:typeof t=="string"&&/^tk:[0-9a-f]{24}$/.test(t)?{channel:"TIKTOK",userId:t}:null}function C(t){return typeof t=="string"&&t.startsWith("web:")?"WEB":d(t)?"MESSENGER":typeof t=="string"&&/^tk:[0-9a-f]{24}$/.test(t)?"TIKTOK":u(t)?"INSTAGRAM":"WHATSAPP"}async function I(t,n,e){const r=(await t.query(`INSERT INTO customers (phone_number, full_name)
     VALUES ($1, $2)
     ON CONFLICT (tenant_id, phone_number)
     DO UPDATE SET full_name = CASE
       -- Un nombre agendado por el negocio nunca se pisa con el nombre gen\xE9rico del canal
       WHEN customers.full_name IS NULL
         OR lower(btrim(customers.full_name)) IN ('', 'comprador whatsapp', 'cliente whatsapp', 'cliente instagram', 'cliente facebook', 'cliente tiktok', 'visitante web', 'invitado', 'contacto nuevo', 'usuario')
       THEN COALESCE(EXCLUDED.full_name, customers.full_name)
       ELSE customers.full_name
     END
     RETURNING id, full_name`,[n,e||"Comprador WhatsApp"])).rows[0].id,s=await t.query(`WITH prev AS (
       SELECT id, last_activity_at FROM conversations WHERE external_chat_id = $2
     )
     INSERT INTO conversations (customer_id, external_chat_id, channel, status)
     VALUES ($1, $2, $3, 'AI_ACTIVE')
     ON CONFLICT (tenant_id, external_chat_id)
     DO UPDATE SET last_activity_at = NOW()
     RETURNING id, status, (xmax = 0) AS is_new,
       (SELECT last_activity_at FROM prev) AS previous_activity_at`,[r,n,C(n)]);return{conversationId:s.rows[0].id,customerId:r,status:s.rows[0].status,isNew:!!s.rows[0].is_new,previousActivityAt:s.rows[0].previous_activity_at||null}}async function y(t,n,e,o,r,s,l=0,m=0,i){try{const a=await t.query(`INSERT INTO conversation_messages (
        conversation_id, sender, text, external_message_id, tool_calls, tokens_input, tokens_output, media_urls
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (tenant_id, external_message_id) DO NOTHING
      RETURNING id`,[n,e,o,r||null,s?JSON.stringify(s):null,l,m,i&&i.length>0?JSON.stringify(i):null]);return a.rowCount===0?{messageId:"",isDuplicate:!0}:{messageId:a.rows[0].id,isDuplicate:!1}}catch(a){if(a.code==="23505")return{messageId:"",isDuplicate:!0};throw a}}function T(t){if(t==null)return null;if(typeof t!="string")throw new Error("El nombre de cliente debe ser un texto v\xE1lido");const n=t.trim();if(n==="")return null;if(n.length>150)throw new Error("El nombre de cliente no puede superar los 150 caracteres");if(/[\x00-\x08\x0E-\x1F]/.test(n))throw new Error("El nombre de cliente contiene caracteres no permitidos");return n}async function O(t,n,e){const o=await t.query("SELECT customer_id FROM conversations WHERE id = $1",[n]);if(o.rowCount===0)throw new Error("Conversaci\xF3n no encontrada");const r=o.rows[0].customer_id,s=T(e);return await t.query("UPDATE customers SET full_name = $1 WHERE id = $2",[s,r]),{customerId:r,customerName:s,isSavedContact:p(s)}}async function R(t,n,e=8){return(await t.query(`SELECT sender, text 
     FROM conversation_messages 
     WHERE conversation_id = $1 
     ORDER BY created_at DESC 
     LIMIT $2`,[n,e])).rows.reverse().map(s=>({role:s.sender==="CUSTOMER"?"user":"assistant",content:s.text}))}async function x(t,n,e){return((await t.query(`UPDATE conversations 
     SET status = $1, updated_at = NOW() 
     WHERE id = $2`,[e,n])).rowCount??0)>0}async function w(t,n){return(await t.query("SELECT cart_metadata FROM conversations WHERE id = $1",[n])).rows[0]?.cart_metadata||{}}async function A(t,n,e){const r={...await w(t,n),...e};return await t.query("UPDATE conversations SET cart_metadata = $1, updated_at = NOW() WHERE id = $2",[JSON.stringify(r),n]),r}async function $(t){const e=(await t.query(`
    SELECT 
      COALESCE(SUM(tokens_input), 0)::INT as tokens_input,
      COALESCE(SUM(tokens_output), 0)::INT as tokens_output,
      COUNT(id)::INT as total_messages
    FROM conversation_messages
    WHERE sender = 'AI';
  `)).rows[0],o=e.tokens_input||0,r=e.tokens_output||0;return{totalTokens:o+r,tokensInput:o,tokensOutput:r,totalMessagesWithAi:e.total_messages||0}}export{C as channelOfContact,$ as getAiUsageSummary,R as getConversationContext,w as getConversationMetadata,I as getOrCreateConversation,g as instagramContactKey,_ as instagramIdFromContactKey,p as isConfirmedContactName,u as isInstagramContactKey,d as isMessengerContactKey,N as messengerContactKey,f as messengerIdFromContactKey,S as metaDirectContact,y as saveMessage,A as updateConversationMetadata,x as updateConversationStatus,O as updateCustomerName,T as validateCustomerName};
