import{x as M,X as R,a1 as z,a2 as I,u as s,A as W,d as q,_ as X,h as K,$ as T}from"./index-Gazf6gE6.js";/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */function U(t,e,i=[]){throw new Error("[lucide]: iconNode is required when icon name is used")}/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const V=t=>{let e="",i=!1;for(const n of t){if(n==="-"||n==="_"||n<=" "){i=e.length>0;continue}e.length===0?e+=n.toLowerCase():e+=i?n.toUpperCase():n,i=!1}return e};/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const Y=t=>{const e=V(t);return e.charAt(0).toUpperCase()+e.slice(1)};/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const w={xmlns:"http://www.w3.org/2000/svg",width:24,height:24,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":2,"stroke-linecap":"round","stroke-linejoin":"round"};/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const N=(...t)=>{const e=new Set;for(const i of t)if(typeof i=="string")for(const n of i.split(/\s+/))n&&e.add(n);return[...e].join(" ")};/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */function S(t){return t!=null}function G(t,e={}){var k,r;const i=e.attributeNames??{},n=o=>i[o]??o,c=t.size??t.width??w.width,f=t.size??t.height??w.height,p=((k=t.aliases)==null?void 0:k.filter(o=>typeof o=="string"&&o.trim()!=="").map(o=>`lucide-${o}`))??[],u=[...t.name?[`lucide-${t.name}`]:[],...p],d=((r=e.className)==null?void 0:r.split(" ").filter(Boolean))??[],m=e.includeDefaultClasses===!1?N(...d):N("lucide",...u,...d);let g=e.strokeWidth??w["stroke-width"];if(e.absoluteStrokeWidth){const o=Number(g)*Number(t.size??t.width??w.width)/Number(e.size??e.width??w.width);Number.isFinite(o)&&(g=o)}return["svg",{...Object.entries(w).reduce((o,[l,a])=>(o[n(l)]=a,o),{}),..."color"in e&&e.color&&{[n("stroke")]:e.color},..."size"in e&&S(e.size)&&{[n("width")]:e.size,[n("height")]:e.size},..."width"in e&&S(e.width)&&{[n("width")]:e.width},..."height"in e&&S(e.height)&&{[n("height")]:e.height},[n("stroke-width")]:g,...m&&{[n("class")]:m},[n("viewBox")]:`0 0 ${c} ${f}`,...e.hasA11yProp===!1?{[n("aria-hidden")]:"true"}:{},..."attributes"in e&&e.attributes},t.node.map(o=>{const[l,a,b]=o,h=e.nonScalingStroke?{[n("vector-effect")]:"non-scaling-stroke",...a}:a;return b?[l,h,b]:[l,h]})]}/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const J=t=>{if(t==null||typeof t!="object")return!1;for(const e in t)if(Object.prototype.hasOwnProperty.call(t,e)&&(e.startsWith("aria-")||e==="role"||e==="title")&&t[e]!=null)return!0;return!1};/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const Q=R({size:24,color:"currentColor",strokeWidth:2,absoluteStrokeWidth:!1,nonScalingStroke:!1,class:""}),Z=()=>M(Q);/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const L=t=>typeof t=="object"?t==null?void 0:t.value:t,O=({color:t,size:e,width:i,height:n,strokeWidth:c,absoluteStrokeWidth:f,nonScalingStroke:p,children:u,iconNode:d=[],icon:m={node:d,aliases:[],size:24},class:g="",className:_="",...k})=>{const{size:r=24,strokeWidth:o=2,absoluteStrokeWidth:l=!1,nonScalingStroke:a=!1,color:b="currentColor",class:h=""}=Z()??{},[x,v,C=[]]=G(m,{color:t??b,width:i??e??r,height:n??e??r,strokeWidth:c??o,absoluteStrokeWidth:f??l,nonScalingStroke:p??a,className:N(h,L(g),L(_)),hasA11yProp:J(k),attributes:k});return z(x,{...v},[...C.map(([F,H])=>z(F,H)),...I(u)])};/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */function y(t,e,i=[]){const n=typeof t=="string"?U(t,e,i):t,c=({children:f,...p})=>z(O,{...p,icon:n},f);return n.name&&(c.displayName=Y(n.name)),c}/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const A={name:"chevron-down",size:24,node:[["path",{d:"m6 9 6 6 6-6",key:"qrunsl"}]]};A.node;const D=y(A);/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const E={name:"columns-2",size:24,node:[["rect",{width:"18",height:"18",x:"3",y:"3",rx:"2",key:"afitv7"}],["path",{d:"M12 3v18",key:"108xh3"}]],aliases:["columns"]};E.node;const ee=y(E);/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const j={name:"list-filter",size:24,node:[["path",{d:"M2 5h20",key:"1fs1ex"}],["path",{d:"M6 12h12",key:"8npq4p"}],["path",{d:"M9 19h6",key:"456am0"}]]};j.node;const te=y(j);/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const P={name:"search",size:24,node:[["path",{d:"m21 21-4.34-4.34",key:"14j7rj"}],["circle",{cx:"11",cy:"11",r:"8",key:"4ej97u"}]]};P.node;const re=y(P);/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const B={name:"x",size:24,node:[["path",{d:"M18 6 6 18",key:"1bl5f8"}],["path",{d:"m6 6 12 12",key:"d8bk6v"}]]};B.node;const ne=y(B),$="ap-filter-panel-body";function le({open:t,onOpenChange:e,chips:i,onClearAll:n,controls:c,children:f,rememberFilters:p=!1,onRememberFiltersChange:u}){return s("section",{class:"ap-filter-panel"+(t?" ap-filter-panel--open":""),"aria-label":"Filters",children:[s("div",{class:"ap-filter-panel__bar",children:[s("button",{type:"button",class:"ap-filter-bar__filters-btn ap-filter-panel__toggle"+(i.length>0||t?" ap-filter-bar__filters-btn--active":""),"aria-expanded":t,"aria-controls":$,onClick:()=>e(!t),children:[s(te,{size:16,strokeWidth:2,"aria-hidden":!0}),"Filters",i.length>0?s("span",{class:"ap-filter-bar__filters-badge",children:i.length}):null,s(D,{size:16,strokeWidth:2,"aria-hidden":!0,class:"ap-filter-panel__chevron"})]}),s("div",{class:"ap-filter-panel__chips",children:[i.length===0?s("span",{class:"ap-filter-panel__empty",children:"No filters applied"}):i.map(d=>s("span",{class:"ap-filter-chip",children:[d.label,s("button",{type:"button",class:"ap-filter-chip__remove","aria-label":`Remove ${d.label}`,onClick:d.onRemove,children:s(ne,{size:14,strokeWidth:2})})]},d.id)),i.length>0?s("button",{type:"button",class:"ap-filter-bar__clear",onClick:n,children:"Clear all"}):null]}),s("div",{class:"ap-filter-panel__controls",children:c})]}),t&&f?s("div",{id:$,class:"ap-filters-inline",children:[f,u?s("div",{class:"ap-filters-inline__footer",children:s(ie,{checked:p,onChange:u})}):null]}):null]})}function ie({checked:t,onChange:e}){return s("label",{class:"ap-remember-filters",children:[s("input",{type:"checkbox",role:"switch","aria-checked":t,checked:t,onChange:i=>e(i.currentTarget.checked)}),s("span",{children:"Remember my filters"})]})}function ae(t,e,i){return t.filter(n=>!e.includes(n.key)||i.has(n.key))}function ce(t,e){const i=new Set(t);return i.has(e)?i.delete(e):i.add(e),i}function de({columns:t,toggleableKeys:e,visibleKeys:i,open:n,onOpenChange:c,onToggle:f,onReset:p}){const u=W(null),d=W(null),[m,g]=q(null);X(()=>{if(!n||!u.current){g(null);return}function r(){const o=u.current;if(!o)return;const l=o.getBoundingClientRect(),a=6,b=12,h=window.innerHeight-l.bottom-a-b,x=l.top-a-b,v=h<220&&x>h,C=Math.max(160,v?x:h);g(v?{bottom:`${window.innerHeight-l.top+a}px`,right:`${window.innerWidth-l.right}px`,maxHeight:`${C}px`}:{top:`${l.bottom+a}px`,right:`${window.innerWidth-l.right}px`,maxHeight:`${C}px`})}return r(),window.addEventListener("resize",r),window.addEventListener("scroll",r,!0),()=>{window.removeEventListener("resize",r),window.removeEventListener("scroll",r,!0)}},[n]),K(()=>{if(!n)return;function r(a){var b,h;return a?((b=u.current)==null?void 0:b.contains(a))===!0||((h=d.current)==null?void 0:h.contains(a))===!0:!1}const o=a=>{r(a.target)||c(!1)},l=a=>{a.key==="Escape"&&c(!1)};return document.addEventListener("pointerdown",o,!0),document.addEventListener("keydown",l),()=>{document.removeEventListener("pointerdown",o,!0),document.removeEventListener("keydown",l)}},[n,c]);const _=e.map(r=>t.find(o=>o.key===r)).filter(r=>r!==void 0),k=n&&m?s("div",{ref:d,class:"ap-columns-menu__panel ap-columns-menu__panel--portal",role:"menu",style:{position:"fixed",top:m.top,bottom:m.bottom,right:m.right,maxHeight:m.maxHeight},children:[_.map(r=>{const o=r.key,l=i.has(o);return s("label",{class:"ap-columns-menu__option",role:"menuitemcheckbox","aria-checked":l,children:[s("input",{type:"checkbox",checked:l,onChange:()=>f(o)}),s("span",{children:r.label})]},o)}),p?s(oe,{onReset:p}):null]}):null;return s("div",{class:"ap-columns-menu",children:[s("button",{ref:u,type:"button",class:"ap-toolbar-btn","aria-expanded":n,"aria-haspopup":"menu",onClick:()=>c(!n),children:[s(ee,{size:16,strokeWidth:2,"aria-hidden":!0}),"Columns",s(D,{size:16,strokeWidth:2,"aria-hidden":!0})]}),k?T(k,document.body):null]})}function oe({onReset:t}){return s("button",{type:"button",class:"ap-columns-menu__reset",onClick:t,children:"Reset columns"})}export{ee as C,le as F,te as L,ie as R,re as S,ne as X,D as a,oe as b,y as c,de as d,ae as f,ce as t};
