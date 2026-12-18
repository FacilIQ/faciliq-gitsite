import{ao as T,ap as z,aq as P,ar as R}from"./index-BZUfwZL3.js";function j(e){const a=e.picked.some(d=>d.indexOf("contractor:")===0),s=!e.approve&&e.hasPicker&&!a,o=e.share&&e.hasPicker&&e.picked.length===0;return{ready:e.signed&&(e.approve||!!e.note.trim())&&!o&&!s,needContractor:s&&e.pickerLoaded}}const q=`
.caCards { display: flex; flex-direction: column; gap: 14px; width: 100%; }
.caCard { box-sizing: border-box; width: 100%; border: 1px solid #C1C0BD; border-radius: 10px; background: #fff; padding: 16px 20px; box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04); transition: opacity 0.35s ease, transform 0.35s ease; }
.caCard.caLeaving { opacity: 0; transform: translateY(-6px); }
/* the row highlights on hover and a click anywhere on it opens the vendor's info page. */
.caCard.caClickable { cursor: pointer; transition: opacity 0.35s ease, transform 0.35s ease, background-color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease; }
.caCard.caClickable:hover { background: #E3F6FF; border-color: #59ADFA; box-shadow: 0 0 0 1px #59ADFA; }
.caCardRow { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; }
.caName { font-size: 16px; font-weight: 700; color: #1B2F4E; }
.caMeta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 4px; font-size: 13px; color: #4a5b6c; }
.caMeta .caDot { color: #a0acb8; }
.caKind { display: inline-block; padding: 1px 8px; border: 1px solid #C9E4FD; border-radius: 999px; background: #EFF6FE; color: #0664BA; font-size: 12px; font-weight: 600; }
.caAdminTag { display: inline-block; padding: 1px 8px; border: 1px solid #C9E4FD; border-radius: 999px; background: #EFF6FE; color: #0664BA; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
.caSide { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.caPacket { display: inline-flex; align-items: center; gap: 6px; padding: 7px 13px; border: 1px solid #C9E4FD; border-radius: 6px; background: #EFF6FE; color: #0664BA; font-size: 14px; font-weight: 600; text-decoration: none; white-space: nowrap; }
.caPacket:hover, .caPacket:focus { background: #C9E4FD; color: #033D72; text-decoration: none; }
.caPacket svg { width: 16px; height: 16px; }
.caBtn { min-width: 104px; padding: 8px 18px; border: 0; border-radius: 6px; color: #fff; font: inherit; font-size: 14px; font-weight: 600; background-image: none; box-shadow: none; text-shadow: none; cursor: pointer; }
.caApprove { background: #16A34A; }
.caReject { background: #DC2626; }
.caApprove:hover:not(:disabled) { background: #15803D; }
.caReject:hover:not(:disabled) { background: #B91C1C; }
.caBtn:disabled { background: #C1C0BD; cursor: not-allowed; }
.caBtnGhost { min-width: 0; background: #fff; color: #1B2F4E; border: 1px solid #C1C0BD; }
.caDone { font-size: 14px; font-weight: 600; color: #22C55E; }
.caDone.caRejected { color: #EF4444; }
.caEmpty { box-sizing: border-box; width: 100%; padding: 14px 16px; border: 1px dashed #C1C0BD; border-radius: 10px; background: #fff; color: #4a5b6c; font-size: 13px; }
.caOverlay { position: fixed; inset: 0; z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(15, 23, 42, 0.45); }
.caDialog { box-sizing: border-box; width: 100%; max-width: 480px; border-radius: 10px; background: #fff; box-shadow: 0 12px 40px rgba(15, 23, 42, 0.3); font-size: 14px; color: #1B2F4E; }
.caDialogHead { padding: 16px 20px 0; font-size: 17px; font-weight: 700; }
.caDialogSub { padding: 4px 20px 0; font-size: 13px; color: #4a5b6c; }
.caDialogBody { padding: 14px 20px 4px; }
.caNotesLabel { display: block; margin: 0 0 4px; font-size: 12px; font-weight: 600; color: #4a5b6c; }
.caNotesLabel span { font-weight: normal; }
.caNotes { display: block; width: 100%; box-sizing: border-box; min-height: 72px; padding: 8px 10px; border: 1px solid #C1C0BD; border-radius: 6px; font: inherit; font-size: 13px; resize: vertical; }
.caSign { display: inline-flex; align-items: center; gap: 8px; margin: 12px 0 0; font-size: 13px; font-weight: 600; color: #1B2F4E; cursor: pointer; }
.caSign input { margin: 0; width: 16px; height: 16px; }
.caError { margin-top: 8px; font-size: 13px; color: #DC2626; }
.caWarn { margin-top: 8px; padding: 8px 10px; font-size: 13px; color: #C2410C; background: #FFF7ED; border-radius: 6px; }
.caError:empty { display: none; }
.caNoteDest { margin: 10px 0 0; }
.caNoteGroup { padding: 12px; border: 1px solid #E4E8ED; border-radius: 8px; background: #F2F4F7; }
.caShareNeed { margin: 6px 0 0; font-size: 12px; color: #DC2626; }
.caShareNeed[hidden] { display: none; }
.caNoteDefault { margin: 8px 0 0; font-size: 12px; color: #4a5b6c; }
.caNoteDest[hidden] { display: none; }
.caSendVendor { display: flex; align-items: center; gap: 8px; margin: 0; padding: 8px 12px; border: 1px solid #C1C0BD; border-radius: 6px; background: #fff; font-size: 13px; font-weight: 600; color: #4a5b6c; cursor: pointer; }
.caSendVendor svg { width: 16px; height: 16px; flex: none; color: #4a5b6c; }
.caSendVendor .caShareLabel { flex: none; }
.caShareTags { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; flex: none; min-width: 0; }
.caShareSearch { flex: 1; min-width: 100px; border: 0; outline: none; padding: 2px 0; font: inherit; font-size: 13px; font-weight: normal; background: transparent; }
.caShareLabel { cursor: pointer; }
.caTag { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; line-height: 18px; }
.caTagOrg { background: #EFF6FE; color: #0664BA; border: 1px solid #C9E4FD; }
.caTagContractor { background: #FFF7ED; color: #9A3412; border: 1px solid #FED7AA; }
.caTag button { border: 0; background: none; padding: 0; margin: 0; font: inherit; font-size: 13px; line-height: 1; color: inherit; cursor: pointer; }
.caSendVendor input[type=checkbox] { margin: 0 0 0 auto; width: 16px; height: 16px; flex: none; }
.caSendVendor:has(input:disabled) { cursor: default; }
.caNoteDestHint { margin: 4px 0 0 24px; font-size: 12px; color: #4a5b6c; }
.caPickerSlot { margin-top: 10px; }
.caPickerSlot[hidden] { display: none; }
.caDialogFoot { display: flex; justify-content: flex-end; gap: 8px; padding: 14px 20px 18px; }
`,M='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';function H(){if(document.getElementById("contractorApprovalCardStyles"))return;const e=document.createElement("style");e.id="contractorApprovalCardStyles",e.textContent=q,document.head.appendChild(e)}function r(e){return String(e??"").replace(/[&<>"']/g,a=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[a])}function O(e,a){const o=[`<span class="caKind">${r(e.kindLabel)}</span>`,`Step ${e.step} of ${e.steps}`,`Approving as ${r(e.unitHeadName)}`,...e.asAdmin?['<span class="caAdminTag">Admin</span>']:[]].join('<span class="caDot">•</span>'),l=a.onRecord?"Your approval":r(e.contractorName),d=a.onRecord?"":`<a class="caPacket" href="${r(e.packetUrl)}" target="_blank">${M}Review packet</a>`;return`
  <div class="caCard${a.onRecord?"":" caClickable"}" data-sigid="${r(e.sigId)}" data-contractorid="${r(e.contractorId||"")}"${a.onRecord?"":` data-href="${r(e.packetUrl)}"`} data-name="${r(a.onRecord?"":e.contractorName)}">
    <div class="caCardRow">
      <div><div class="caName">${l}</div><div class="caMeta">${o}</div></div>
      <div class="caSide">
        ${d}
        <button type="button" class="caBtn caApprove contractorDecide" data-approve="true">Approve</button>
        <button type="button" class="caBtn caReject contractorDecide" data-approve="false">Reject</button>
      </div>
    </div>
  </div>`}function I(e){return e.querySelectorAll(".caCard").length}function W(e,a,s,o){const l=a?"approve":"reject",d=e.dataset.name||"",n=document.createElement("div");n.className="caOverlay",n.innerHTML=`
  <div class="caDialog" role="dialog" aria-modal="true" aria-labelledby="caDialogTitle">
    <div class="caDialogHead" id="caDialogTitle">${a?"Approve":"Reject"}${d?" "+r(d):" this contractor"}</div>
    <div class="caDialogSub">${a?"Approving passes the packet to the next step, or activates the contractor at the last one.":"Your note goes to the contractor so they can fix it and resubmit."}</div>
    <div class="caDialogBody">
      <div class="caNoteGroup">
      <label class="caNotesLabel" for="caNotesInput">Note <span>${a?"(optional)":"(required)"}</span></label>
      <textarea id="caNotesInput" class="caNotes contractorDecisionNotes" rows="3"></textarea>
      <div class="caNoteDest"${e.dataset.contractorid?"":" hidden"}>
        <div class="caSendVendor"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg><label class="caShareLabel" for="caShareBox">Share to</label><span class="caShareTags"></span><input type="search" class="caShareSearch" placeholder="Search people" aria-label="Search people"><input type="checkbox" id="caShareBox" class="caSendVendorBox" aria-label="Share to"${a?"":" checked disabled"}></div>
        <div class="caPickerSlot"${a?" hidden":""}></div>
        <div class="caShareNeed" hidden>Pick at least one contractor contact.</div>
      </div>${!a&&!e.dataset.contractorid?`<div class="caNoteDefault">Your note goes to the contractor's primary contact, or every contact when none is set.</div>`:""}
      </div>
      <label class="caSign"><input type="checkbox" class="caSignBox"> Sign${o.signerName?` as ${r(o.signerName)}`:""}</label>
      ${a&&o.approveWarning?`<div class="caWarn" role="note">${r(o.approveWarning)}</div>`:""}
      <div class="caError"></div>
    </div>
    <div class="caDialogFoot">
      <button type="button" class="caBtn caBtnGhost caCancel">Cancel</button>
      <button type="button" class="caBtn ${a?"caApprove":"caReject"} caConfirm" disabled>Sign and ${l}</button>
    </div>
  </div>`,document.body.appendChild(n);const b=n.querySelector(".caNotes"),C=n.querySelector(".caSignBox"),y=n.querySelector(".caConfirm"),k=n.querySelector(".caError");let i=null;const c=n.querySelector(".caSendVendorBox"),E=n.querySelector(".caShareNeed");let D=!1;const f=n.querySelector(".caShareTags"),L=()=>{if(!f)return;if(c&&!c.checked){f.innerHTML="";return}const t=i?Array.from(i.el.querySelectorAll("input[data-name]:checked")):[];f.innerHTML=t.map(p=>{const g=(p.value||"").indexOf("contractor:")===0?"Contractor":"Org",u=p.disabled?"":`<button type="button" class="caTagRemove" data-value="${r(p.value)}" aria-label="Remove ${r(p.dataset.name||"")}">&times;</button>`;return`<span class="caTag caTag${g}">${r(p.dataset.name||"")}${u}</span>`}).join("")},h=n.querySelector(".caShareSearch");h==null||h.addEventListener("keydown",t=>t.stopPropagation()),h==null||h.addEventListener("input",()=>{c&&!c.checked&&(c.checked=!0,c.dispatchEvent(new Event("change"))),i==null||i.filter(h.value)}),f==null||f.addEventListener("click",t=>{const p=t.target.closest(".caTagRemove");if(!p||!i)return;t.preventDefault(),t.stopPropagation();const g=Array.from(i.el.querySelectorAll("input[data-name]")).find(u=>u.value===p.dataset.value);g&&!g.disabled&&(g.checked=!1),x()});let m=!1;const x=()=>{L();const t=j({approve:a,signed:C.checked,note:b.value,share:!!(c!=null&&c.checked),picked:i&&!m?i.selected():[],hasPicker:!!i&&!m,pickerLoaded:D});E&&(E.hidden=!t.needContractor),y.disabled=!t.ready},w=()=>n.remove();b.addEventListener("input",x),b.addEventListener("keydown",t=>t.stopPropagation()),C.addEventListener("change",x);const S=e.dataset.contractorid||"",v=n.querySelector(".caPickerSlot"),$=()=>{i||!S||!v||(P(),i=R({contractorId:S,audience:"vendor",onChange:x,lockPrimary:!a,hideSearch:!0}),v.appendChild(i.el),i.load().then(()=>{D=!0,x()}).catch(t=>{m=!0,k.textContent=(t instanceof Error?t.message:String(t))+(a?"":" The note will go to the contractor's primary contact, or every contact."),x()}))};c==null||c.addEventListener("change",()=>{v&&(v.hidden=!c.checked,x(),c.checked&&$())}),!a&&S&&$(),n.querySelector(".caCancel").addEventListener("click",w);let F=!1;n.addEventListener("mousedown",t=>{F=t.target===n}),n.addEventListener("click",t=>{F&&t.target===n&&w()}),y.addEventListener("click",async()=>{k.textContent="",y.disabled=!0;try{const t=a?!!(c!=null&&c.checked):!0,p=new URLSearchParams({action:"decide",signature_id:e.dataset.sigid||"",approve:a?"true":"false",signed:"true",notes:b.value.trim(),audience:t?"vendor":"internal",recipients:JSON.stringify(t&&i&&!m?i.selected():[])}),g=await fetch(z,{method:"POST",body:p,credentials:"same-origin"}),u=await g.json().catch(()=>({}));if(!g.ok||!u.ok)throw new Error(u.error||u.message||`failed (${g.status})`);const A=String(u.warning||"");if(w(),e.innerHTML=`<div class="caDone${a?"":" caRejected"}">${a?"Approved":"Rejected"} and signed${d?": "+r(d):""}.</div>${A?`<div class="caError">${r(A)}</div>`:""}`,e.classList.remove("caClickable"),delete e.dataset.href,o.onRecord){window.setTimeout(()=>location.reload(),900);return}window.setTimeout(()=>{e.classList.add("caLeaving"),window.setTimeout(()=>{var B;e.remove();const N=I(s);!N&&o.emptyText&&(s.innerHTML=`<div id="noPendingContractorApprovals" class="caEmpty">${r(o.emptyText)}</div>`),(B=o.onDecided)==null||B.call(o,e.dataset.sigid||"",N)},380)},1500)}catch(t){k.textContent=t instanceof Error?t.message:String(t),x()}}),b.focus()}function G(e,a,s){if(H(),!a.length){e.innerHTML=s.emptyText?`<div id="noPendingContractorApprovals" class="caEmpty">${r(s.emptyText)}</div>`:"";return}e.innerHTML=`<div class="caCards">${a.map(o=>O(o,s)).join("")}</div>`,e.querySelectorAll(".caCard").forEach(o=>{o.querySelectorAll(".contractorDecide").forEach(l=>l.addEventListener("click",d=>{d.preventDefault(),W(o,l.dataset.approve==="true",e,s)})),o.dataset.href&&o.addEventListener("click",l=>{const d=o.dataset.href;!d||l.target.closest("a, button, input, label, textarea, select")||(l.ctrlKey||l.metaKey?window.open(d,"_blank"):window.location.href=T(d))})})}function K(e){const a=document.getElementById(e);if(!a)return null;try{return JSON.parse(a.textContent||"")}catch{return null}}export{G as mountContractorApprovalCards,K as readCardData};
