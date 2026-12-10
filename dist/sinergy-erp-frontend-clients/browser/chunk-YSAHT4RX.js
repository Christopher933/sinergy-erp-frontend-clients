import{a as u}from"./chunk-UFEG5LWP.js";import{H as a}from"./chunk-5XSF54BO.js";import{aa as o,ea as l,r as s}from"./chunk-GHDJSJYH.js";var c=class e{constructor(t){this.http=t}http;baseUrl=`${u.api}/tenant/gps-tracking`;getPositions(t){let r={};return t&&(r.truck_id=t),this.http.get(`${this.baseUrl}/positions`,{params:r}).pipe(s(i=>({ok:!!i?.ok,configured:i?.configured!==!1,message:i?.message??null,units:Array.isArray(i?.units)?i.units:[]})))}importTrucks(t,r=!0){return this.http.post(`${this.baseUrl}/import-trucks`,{billing_branch_id:t,link_existing:r}).pipe(s(i=>{let n=i?.data??i;return{provider:n?.provider||"GPS",total:Number(n?.total??0),created:Number(n?.created??0),assigned:Number(n?.assigned??0),linked:Number(n?.linked??0),skipped:Number(n?.skipped??0)}}))}getUnits(){return this.http.get(`${this.baseUrl}/units`).pipe(s(t=>({ok:!!t?.ok,configured:t?.configured!==!1,message:t?.message??null,units:Array.isArray(t?.units)?t.units:[]})))}static \u0275fac=function(r){return new(r||e)(l(a))};static \u0275prov=o({token:e,factory:e.\u0275fac,providedIn:"root"})};function b(e="#2563eb",t=!1){let i=`<svg xmlns="http://www.w3.org/2000/svg" width="72" height="40" viewBox="0 0 72 40">
    <ellipse cx="36" cy="35" rx="22" ry="3.2" fill="rgba(15,23,42,0.28)"/>
    <g${t?' transform="translate(72,0) scale(-1,1)"':""}>
      <rect x="6" y="10" width="38" height="18" rx="3" fill="${e}"/>
      <rect x="10" y="13" width="10" height="6" rx="1" fill="rgba(255,255,255,0.22)"/>
      <path d="M44 16h10.5c1.4 0 2.6.7 3.3 1.8L62 24v4H44V16z" fill="${e}"/>
      <path d="M48 17.5h8.2l3.2 5H48v-5z" fill="#dbeafe"/>
      <circle cx="18" cy="29" r="4.2" fill="#0f172a"/>
      <circle cx="18" cy="29" r="1.7" fill="#e2e8f0"/>
      <circle cx="52" cy="29" r="4.2" fill="#0f172a"/>
      <circle cx="52" cy="29" r="1.7" fill="#e2e8f0"/>
    </g>
  </svg>`;return`data:image/svg+xml;charset=UTF-8,${encodeURIComponent(i)}`}function h(e){return e==null||!Number.isFinite(Number(e))?!1:(Number(e)%360+360)%360>180}function k(e,t){if(e!=null&&e>1)return"#2563eb";let r=String(t??"").toLowerCase();return r.includes("on")||r.includes("encend")||r==="1"||r==="true"?"#f59e0b":"#64748b"}export{c as a,b,h as c,k as d};
