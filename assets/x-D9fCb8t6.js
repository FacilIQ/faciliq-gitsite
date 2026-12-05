import{x as I,X as M,y as m,F as P}from"./index-lHm7mFgw.js";/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */function F(e,t,s=[]){throw new Error("[lucide]: iconNode is required when icon name is used")}/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const q=e=>{let t="",s=!1;for(const o of e){if(o==="-"||o==="_"||o<=" "){s=t.length>0;continue}t.length===0?t+=o.toLowerCase():t+=s?o.toUpperCase():o,s=!1}return t};/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const X=e=>{const t=q(e);return t.charAt(0).toUpperCase()+t.slice(1)};/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const l={xmlns:"http://www.w3.org/2000/svg",width:24,height:24,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":2,"stroke-linecap":"round","stroke-linejoin":"round"};/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const S=(...e)=>{const t=new Set;for(const s of e)if(typeof s=="string")for(const o of s.split(/\s+/))o&&t.add(o);return[...t].join(" ")};/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */function x(e){return e!=null}function U(e,t={}){var u,f;const s=t.attributeNames??{},o=n=>s[n]??n,i=e.size??e.width??l.width,a=e.size??e.height??l.height,d=((u=e.aliases)==null?void 0:u.filter(n=>typeof n=="string"&&n.trim()!=="").map(n=>`lucide-${n}`))??[],C=[...e.name?[`lucide-${e.name}`]:[],...d],w=((f=t.className)==null?void 0:f.split(" ").filter(Boolean))??[],g=t.includeDefaultClasses===!1?S(...w):S("lucide",...C,...w);let h=t.strokeWidth??l["stroke-width"];if(t.absoluteStrokeWidth){const n=Number(h)*Number(e.size??e.width??l.width)/Number(t.size??t.width??l.width);Number.isFinite(n)&&(h=n)}return["svg",{...Object.entries(l).reduce((n,[c,r])=>(n[o(c)]=r,n),{}),..."color"in t&&t.color&&{[o("stroke")]:t.color},..."size"in t&&x(t.size)&&{[o("width")]:t.size,[o("height")]:t.size},..."width"in t&&x(t.width)&&{[o("width")]:t.width},..."height"in t&&x(t.height)&&{[o("height")]:t.height},[o("stroke-width")]:h,...g&&{[o("class")]:g},[o("viewBox")]:`0 0 ${i} ${a}`,...t.hasA11yProp===!1?{[o("aria-hidden")]:"true"}:{},..."attributes"in t&&t.attributes},e.node.map(n=>{const[c,r,b]=n,y=t.nonScalingStroke?{[o("vector-effect")]:"non-scaling-stroke",...r}:r;return b?[c,y,b]:[c,y]})]}/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const E=e=>{if(e==null||typeof e!="object")return!1;for(const t in e)if(Object.prototype.hasOwnProperty.call(e,t)&&(t.startsWith("aria-")||t==="role"||t==="title")&&e[t]!=null)return!0;return!1};/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const H=M({size:24,color:"currentColor",strokeWidth:2,absoluteStrokeWidth:!1,nonScalingStroke:!1,class:""}),O=()=>I(H);/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const z=e=>typeof e=="object"?e==null?void 0:e.value:e,G=({color:e,size:t,width:s,height:o,strokeWidth:i,absoluteStrokeWidth:a,nonScalingStroke:d,children:C,iconNode:w=[],icon:g={node:w,aliases:[],size:24},class:h="",className:N="",...u})=>{const{size:f=24,strokeWidth:n=2,absoluteStrokeWidth:c=!1,nonScalingStroke:r=!1,color:b="currentColor",class:y=""}=O()??{},[A,$,D=[]]=U(g,{color:e??b,width:s??t??f,height:o??t??f,strokeWidth:i??n,absoluteStrokeWidth:a??c,nonScalingStroke:d??r,className:S(y,z(h),z(N)),hasA11yProp:E(u),attributes:u});return m(A,{...$},[...D.map(([L,B])=>m(L,B)),...P(C)])};/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */function k(e,t,s=[]){const o=typeof e=="string"?F(e,t,s):e,i=({children:a,...d})=>m(G,{...d,icon:o},a);return o.name&&(i.displayName=X(o.name)),i}/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const W={name:"chevron-down",size:24,node:[["path",{d:"m6 9 6 6 6-6",key:"qrunsl"}]]};W.node;const K=k(W);/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const _={name:"columns-2",size:24,node:[["rect",{width:"18",height:"18",x:"3",y:"3",rx:"2",key:"afitv7"}],["path",{d:"M12 3v18",key:"108xh3"}]],aliases:["columns"]};_.node;const Q=k(_);/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const j={name:"list-filter",size:24,node:[["path",{d:"M2 5h20",key:"1fs1ex"}],["path",{d:"M6 12h12",key:"8npq4p"}],["path",{d:"M9 19h6",key:"456am0"}]]};j.node;const R=k(j);/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const p={name:"search",size:24,node:[["path",{d:"m21 21-4.34-4.34",key:"14j7rj"}],["circle",{cx:"11",cy:"11",r:"8",key:"4ej97u"}]]};p.node;const T=k(p);/**
 * @license lucide-preact v1.87.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const v={name:"x",size:24,node:[["path",{d:"M18 6 6 18",key:"1bl5f8"}],["path",{d:"m6 6 12 12",key:"d8bk6v"}]]};v.node;const V=k(v);export{Q as C,R as L,T as S,V as X,K as a,k as c};
