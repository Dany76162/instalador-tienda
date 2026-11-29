"use strict";(()=>{var e={};e.id=1278,e.ids=[1278],e.modules={20399:e=>{e.exports=require("next/dist/compiled/next-server/app-page.runtime.prod.js")},30517:e=>{e.exports=require("next/dist/compiled/next-server/app-route.runtime.prod.js")},68959:(e,t,n)=>{n.r(t),n.d(t,{originalPathname:()=>m,patchFetch:()=>b,requestAsyncStorage:()=>p,routeModule:()=>c,serverHooks:()=>f,staticGenerationAsyncStorage:()=>l});var r={};n.r(r),n.d(r,{GET:()=>u,dynamic:()=>d});var o=n(99834),i=n(21194),a=n(36265),s=n(41590);let d="force-dynamic";async function u(){let e="https://api-url-placeholder.mayoristas.invalid",t=!1,n="#2563eb",r="Chat";try{let[o,i]=await Promise.all([fetch(`${e}/api/webchat/config`,{cache:"no-store"}),fetch(`${e}/api/settings`,{cache:"no-store"})]);if(o.ok){let e=await o.json();t=!0===e.enabled,"string"==typeof e.businessName&&(r=e.businessName)}if(i.ok){let e=await i.json();"string"==typeof e.primary_color&&/^#[0-9a-fA-F]{6}$/.test(e.primary_color)&&(n=e.primary_color)}}catch{t=!1}let o={"Content-Type":"application/javascript; charset=utf-8","Cache-Control":"public, max-age=60","Access-Control-Allow-Origin":"*","Cross-Origin-Resource-Policy":"cross-origin"};if(!t)return new s.NextResponse("/* Chat desactivado en la configuraci\xf3n del negocio */",{headers:o});let i=`(function () {
  if (window.__mayoristasChatLoaded) return;
  window.__mayoristasChatLoaded = true;
  var current = document.currentScript;
  var base = current && current.src ? new URL(current.src).origin : ${JSON.stringify("")};
  if (!base) return;
  var COLOR = ${JSON.stringify(n)};
  var TITLE = ${JSON.stringify(`Chat con ${r}`)};
  var open = false;
  var frame = null;

  var button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', TITLE);
  button.setAttribute('aria-expanded', 'false');
  button.style.cssText = 'position:fixed;right:20px;bottom:20px;width:60px;height:60px;border-radius:50%;border:0;cursor:pointer;z-index:2147483646;box-shadow:0 6px 20px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;padding:0;background:' + COLOR;
  button.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>';

  function layout() {
    if (!frame) return;
    var small = window.innerWidth < 480;
    frame.style.cssText = 'position:fixed;border:0;z-index:2147483647;background:#fff;box-shadow:0 12px 40px rgba(0,0,0,.28);display:' + (open ? 'block' : 'none') + ';' +
      (small
        ? 'left:0;top:0;width:100%;height:100%;border-radius:0;'
        : 'right:20px;bottom:92px;width:380px;height:min(600px,calc(100vh - 120px));border-radius:16px;');
  }

  function setOpen(next) {
    open = next;
    if (open && !frame) {
      frame = document.createElement('iframe');
      frame.title = TITLE;
      frame.src = base + '/widget';
      frame.setAttribute('allow', 'clipboard-write');
      document.body.appendChild(frame);
    }
    layout();
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    button.style.display = open && window.innerWidth < 480 ? 'none' : 'flex';
  }

  button.addEventListener('click', function () { setOpen(!open); });
  window.addEventListener('resize', layout);
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && open) { setOpen(false); button.focus(); } });
  window.addEventListener('message', function (e) {
    if (e.origin === base && e.data === 'mayoristas-chat:close') { setOpen(false); button.focus(); }
  });

  function mount() { document.body.appendChild(button); }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();`;return new s.NextResponse(i,{headers:o})}let c=new o.AppRouteRouteModule({definition:{kind:i.x.APP_ROUTE,page:"/widget.js/route",pathname:"/widget.js",filename:"route",bundlePath:"app/widget.js/route"},resolvedPagePath:"/home/user/mayoristas-ai-core/apps/web/src/app/widget.js/route.ts",nextConfigOutput:"standalone",userland:r}),{requestAsyncStorage:p,staticGenerationAsyncStorage:l,serverHooks:f}=c,m="/widget.js/route";function b(){return(0,a.patchFetch)({serverHooks:f,staticGenerationAsyncStorage:l})}}};var t=require("../../webpack-runtime.js");t.C(e);var n=e=>t(t.s=e),r=t.X(0,[3251,8778],()=>n(68959));module.exports=r})();