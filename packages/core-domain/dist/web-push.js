import p from"web-push";let c=!1;function C(){const s=(process.env.VAPID_PUBLIC_KEY||"").trim(),t=(process.env.VAPID_PRIVATE_KEY||"").trim();return!!(s&&t)}function h(){const s=(process.env.VAPID_PUBLIC_KEY||"").trim(),t=(process.env.VAPID_PRIVATE_KEY||"").trim(),e=(process.env.VAPID_SUBJECT||"mailto:soporte@mayoristas.local").trim();if(!s||!t)return c=!1,!1;if(c)return!0;try{return p.setVapidDetails(e,s,t),c=!0,!0}catch(i){return console.warn("Advertencia al configurar VAPID Web Push:",i instanceof Error?i.message:"Error de configuraci\xF3n"),!1}}function g(){return(process.env.VAPID_PUBLIC_KEY||"").trim()||null}async function N(s,t){const e=await s.query(`INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, status, updated_at)
     VALUES ($1, $2, $3, $4, $5, 'ACTIVE', NOW())
     ON CONFLICT (tenant_id, endpoint)
     DO UPDATE SET 
       user_id = COALESCE(EXCLUDED.user_id, push_subscriptions.user_id),
       p256dh = EXCLUDED.p256dh,
       auth = EXCLUDED.auth,
       user_agent = COALESCE(EXCLUDED.user_agent, push_subscriptions.user_agent),
       status = 'ACTIVE',
       updated_at = NOW()
     RETURNING id, (xmax = 0) AS is_new`,[t.userId||null,t.endpoint,t.p256dh,t.auth,t.userAgent||null]);return{id:e.rows[0].id,isNew:!!e.rows[0].is_new}}async function T(s,t){return((await s.query("UPDATE push_subscriptions SET status = 'REVOKED', updated_at = NOW() WHERE endpoint = $1",[t])).rowCount??0)>0}async function D(s,t,e={}){const i=e.sendNotificationFn||p.sendNotification;if(!e.sendNotificationFn&&!h())return{sentCount:0,failedCount:0,skipped:!0,reason:"VAPID_NOT_CONFIGURED"};if(t.messageId&&(await s.query(`INSERT INTO push_notifications_log (message_id, status, sent_count, attempt_count, created_at, updated_at)
       VALUES ($1, 'PROCESSING', 0, 1, NOW(), NOW())
       ON CONFLICT (tenant_id, message_id) DO UPDATE
         SET status = 'PROCESSING',
             attempt_count = push_notifications_log.attempt_count + 1,
             updated_at = NOW()
         WHERE push_notifications_log.status = 'FAILED'
            OR (push_notifications_log.status = 'PROCESSING' AND push_notifications_log.updated_at < NOW() - INTERVAL '30 seconds')
       RETURNING id`,[t.messageId])).rowCount===0)return{sentCount:0,failedCount:0,skipped:!0,reason:"DUPLICATE_MESSAGE"};const r=await s.query(`SELECT id, endpoint, p256dh, auth 
     FROM push_subscriptions 
     WHERE status = 'ACTIVE' 
     ORDER BY created_at DESC 
     LIMIT 50`);if(r.rowCount===0)return t.messageId&&await s.query(`UPDATE push_notifications_log 
         SET status = 'SENT', sent_count = 0, updated_at = NOW() 
         WHERE message_id = $1`,[t.messageId]).catch(()=>{}),{sentCount:0,failedCount:0,skipped:!1};const _=JSON.stringify({title:t.title,body:t.body,icon:t.icon||"/api/icon",badge:t.badge||"/api/icon",url:t.url||"/app/whatsapp",data:{url:t.url||"/app/whatsapp",messageId:t.messageId,...t.data||{}}});let u=0,a=0,o=null;for(const n of r.rows){const f={endpoint:n.endpoint,keys:{p256dh:n.p256dh,auth:n.auth}};try{await i(f,_,{TTL:3600,urgency:"high"}),u++}catch(d){a++,o=d?.message||"Error de env\xEDo Push";const E=d?.statusCode||d?.status;(E===404||E===410)&&await s.query("UPDATE push_subscriptions SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1",[n.id]).catch(()=>{})}}return t.messageId&&(u>0||(r.rowCount??0)>0&&a===0?await s.query(`UPDATE push_notifications_log 
         SET status = 'SENT', sent_count = $1, last_error = NULL, updated_at = NOW() 
         WHERE message_id = $2`,[u,t.messageId]).catch(()=>{}):await s.query(`UPDATE push_notifications_log 
         SET status = 'FAILED', sent_count = 0, last_error = $1, updated_at = NOW() 
         WHERE message_id = $2`,[o?o.slice(0,500):"Push delivery failed",t.messageId]).catch(()=>{})),{sentCount:u,failedCount:a,skipped:!1}}export{D as dispatchWebPushNotification,g as getVapidPublicKey,C as isWebPushConfigured,T as removePushSubscription,N as savePushSubscription};
