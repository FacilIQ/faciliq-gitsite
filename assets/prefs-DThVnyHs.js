import{x as E,X as M,aK as x,aL as R,u as n,A as L,d as H,_ as F,y as P,$ as j}from"./index-4FQ5QAA9.js";/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const z=(...e)=>e.filter((t,r,l)=>!!t&&t.trim()!==""&&l.indexOf(t)===r).join(" ").trim();/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const W=e=>e.replace(/([a-z0-9])([A-Z])/g,"$1-$2").toLowerCase();/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const B=e=>e.replace(/^([A-Z])|[\s-_]+(\w)/g,(t,r,l)=>l?l.toUpperCase():r.toLowerCase());/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const $=e=>{const t=B(e);return t.charAt(0).toUpperCase()+t.slice(1)};/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */var D={xmlns:"http://www.w3.org/2000/svg",width:24,height:24,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":"2","stroke-linecap":"round","stroke-linejoin":"round"};/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const I=M({size:24,color:"currentColor",strokeWidth:2,absoluteStrokeWidth:!1,class:""}),K=()=>E(I);/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const X=e=>{for(const t in e)if(t.startsWith("aria-")||t==="role"||t==="title")return!0;return!1};/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const q=({color:e,size:t,strokeWidth:r,absoluteStrokeWidth:l,children:c,iconNode:h,class:p="",...u})=>{const{size:d=24,strokeWidth:f=2,absoluteStrokeWidth:g=!1,color:y="currentColor",class:w=""}=K()??{},o=l??g?Number(r??f)*24/Number(t??d):r??f;return x("svg",{...D,width:t??d??24,height:t??d??24,stroke:e??y,"stroke-width":o,class:z("lucide",w,p),...!c&&!X(u)&&{"aria-hidden":"true"},...u},[...h.map(([s,i])=>x(s,i)),...R(c)])};/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const k=(e,t)=>{const r=({class:l="",className:c="",children:h,...p})=>x(q,{...p,iconNode:t,class:z(`lucide-${W($(e))}`,`lucide-${W(e)}`,l,c)},h);return r.displayName=$(e),r};/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const A=k("chevron-down",[["path",{d:"m6 9 6 6 6-6",key:"qrunsl"}]]);/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const T=k("columns-2",[["rect",{width:"18",height:"18",x:"3",y:"3",rx:"2",key:"afitv7"}],["path",{d:"M12 3v18",key:"108xh3"}]]);/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const U=k("list-filter",[["path",{d:"M2 5h20",key:"1fs1ex"}],["path",{d:"M6 12h12",key:"8npq4p"}],["path",{d:"M9 19h6",key:"456am0"}]]);/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const J=k("search",[["path",{d:"m21 21-4.34-4.34",key:"14j7rj"}],["circle",{cx:"11",cy:"11",r:"8",key:"4ej97u"}]]);/**
 * @license lucide-preact v1.31.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const V=k("x",[["path",{d:"M18 6 6 18",key:"1bl5f8"}],["path",{d:"m6 6 12 12",key:"d8bk6v"}]]),S="ap-filter-panel-body";function N({open:e,onOpenChange:t,chips:r,onClearAll:l,controls:c,children:h,rememberFilters:p=!1,onRememberFiltersChange:u}){return n("section",{class:"ap-filter-panel"+(e?" ap-filter-panel--open":""),"aria-label":"Filters",children:[n("div",{class:"ap-filter-panel__bar",children:[n("button",{type:"button",class:"ap-filter-bar__filters-btn ap-filter-panel__toggle"+(r.length>0||e?" ap-filter-bar__filters-btn--active":""),"aria-expanded":e,"aria-controls":S,onClick:()=>t(!e),children:[n(U,{size:16,strokeWidth:2,"aria-hidden":!0}),"Filters",r.length>0?n("span",{class:"ap-filter-bar__filters-badge",children:r.length}):null,n(A,{size:16,strokeWidth:2,"aria-hidden":!0,class:"ap-filter-panel__chevron"})]}),n("div",{class:"ap-filter-panel__chips",children:[r.length===0?n("span",{class:"ap-filter-panel__empty",children:"No filters applied"}):r.map(d=>n("span",{class:"ap-filter-chip",children:[d.label,n("button",{type:"button",class:"ap-filter-chip__remove","aria-label":`Remove ${d.label}`,onClick:d.onRemove,children:n(V,{size:14,strokeWidth:2})})]},d.id)),r.length>0?n("button",{type:"button",class:"ap-filter-bar__clear",onClick:l,children:"Clear all"}):null]}),n("div",{class:"ap-filter-panel__controls",children:c})]}),e&&h?n("div",{id:S,class:"ap-filters-inline",children:[h,u?n("div",{class:"ap-filters-inline__footer",children:n(Z,{checked:p,onChange:u})}):null]}):null]})}function Z({checked:e,onChange:t}){return n("label",{class:"ap-remember-filters",children:[n("input",{type:"checkbox",role:"switch","aria-checked":e,checked:e,onChange:r=>t(r.currentTarget.checked)}),n("span",{children:"Remember my filters"})]})}function Q(e,t,r){return e.filter(l=>!t.includes(l.key)||r.has(l.key))}function O(e,t){const r=new Set(e);return r.has(t)?r.delete(t):r.add(t),r}function ee({columns:e,toggleableKeys:t,visibleKeys:r,open:l,onOpenChange:c,onToggle:h,onReset:p}){const u=L(null),d=L(null),[f,g]=H(null);F(()=>{if(!l||!u.current){g(null);return}function o(){const s=u.current;if(!s)return;const i=s.getBoundingClientRect(),a=6,b=12,m=window.innerHeight-i.bottom-a-b,v=i.top-a-b,_=m<220&&v>m,C=Math.max(160,_?v:m);g(_?{bottom:`${window.innerHeight-i.top+a}px`,right:`${window.innerWidth-i.right}px`,maxHeight:`${C}px`}:{top:`${i.bottom+a}px`,right:`${window.innerWidth-i.right}px`,maxHeight:`${C}px`})}return o(),window.addEventListener("resize",o),window.addEventListener("scroll",o,!0),()=>{window.removeEventListener("resize",o),window.removeEventListener("scroll",o,!0)}},[l]),P(()=>{if(!l)return;function o(a){var b,m;return a?((b=u.current)==null?void 0:b.contains(a))===!0||((m=d.current)==null?void 0:m.contains(a))===!0:!1}const s=a=>{o(a.target)||c(!1)},i=a=>{a.key==="Escape"&&c(!1)};return document.addEventListener("pointerdown",s,!0),document.addEventListener("keydown",i),()=>{document.removeEventListener("pointerdown",s,!0),document.removeEventListener("keydown",i)}},[l,c]);const y=t.map(o=>e.find(s=>s.key===o)).filter(o=>o!==void 0),w=l&&f?n("div",{ref:d,class:"ap-columns-menu__panel ap-columns-menu__panel--portal",role:"menu",style:{position:"fixed",top:f.top,bottom:f.bottom,right:f.right,maxHeight:f.maxHeight},children:[y.map(o=>{const s=o.key,i=r.has(s);return n("label",{class:"ap-columns-menu__option",role:"menuitemcheckbox","aria-checked":i,children:[n("input",{type:"checkbox",checked:i,onChange:()=>h(s)}),n("span",{children:o.label})]},s)}),p?n(Y,{onReset:p}):null]}):null;return n("div",{class:"ap-columns-menu",children:[n("button",{ref:u,type:"button",class:"ap-toolbar-btn","aria-expanded":l,"aria-haspopup":"menu",onClick:()=>c(!l),children:[n(T,{size:16,strokeWidth:2,"aria-hidden":!0}),"Columns",n(A,{size:16,strokeWidth:2,"aria-hidden":!0})]}),w?j(w,document.body):null]})}function Y({onReset:e}){return n("button",{type:"button",class:"ap-columns-menu__reset",onClick:e,children:"Reset columns"})}export{A as C,N as F,U as L,Z as R,J as S,V as X,Y as a,T as b,k as c,ee as d,Q as f,O as t};
