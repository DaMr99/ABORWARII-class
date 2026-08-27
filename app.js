const {createClient}=window.supabase;
const supabase=createClient(window.SUPABASE_URL,window.SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));
const icon=c=>c==="football"?"⚽":c==="birthday"?"🎂":c==="event"?"📅":"📢";
function msg(el,t,e=false){if(el){el.textContent=t;el.className="msg"+(e?" err":"");el.style.display="block"}}
function annHTML(a,admin=false){return `<div class="announcement"><div class="icon">${icon(a.category)}</div><div style="flex:1"><div style="display:flex;justify-content:space-between;gap:10px"><b>${esc(a.title)}</b><span class="tag ${esc(a.category)}">${esc(a.category)}</span></div><div class="muted" style="margin-top:5px">${esc(a.description)}</div><small class="muted">${new Date(a.created_at).toLocaleDateString()}</small></div>${admin?`<button class="btn danger" onclick="deleteAnnouncement('${a.id}')">Delete</button>`:""}</div>`}
async function profile(){
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError) throw authError;
 if(!user) return null;
 const {data,error}=await supabase.from("profiles").select("*").eq("id",user.id).maybeSingle();
 if(error) throw error;
 return data;
}
async function anns(el,admin=false){const {data,error}=await supabase.from("announcements").select("*").order("created_at",{ascending:false});if(error)throw error;$(el).innerHTML=data.length?data.map(a=>annHTML(a,admin)).join(""):`<div class="empty">No announcements yet.</div>`}
async function boot(){
 try{ await supabase.auth.getSession(); }catch(e){ console.error(e); }
 if(!window.SUPABASE_URL || !window.SUPABASE_PUBLISHABLE_KEY || window.SUPABASE_URL.includes("YOUR-PROJECT")||window.SUPABASE_PUBLISHABLE_KEY.includes("YOUR_")){document.querySelectorAll(".msg").forEach(x=>msg(x,"Connect Supabase in supabase-config.js first.",true));return}
 if($("#homeAnnouncements"))anns("#homeAnnouncements");if($("#allAnnouncements"))anns("#allAnnouncements");
 const reg=$("#registerForm");if(reg)reg.onsubmit=async e=>{e.preventDefault();try{let f=Object.fromEntries(new FormData(reg));let {data,error}=await supabase.auth.signUp({email:f.email.trim().toLowerCase(),password:f.password,options:{data:{name:f.name,phone:f.phone||"",className:f.className||""}}});if(error)throw error;reg.reset();msg($("#registerMsg"),data.session?"Registration submitted. Wait for admin approval.":"Registration submitted. Confirm your email if required, then wait for admin approval.")}catch(x){msg($("#registerMsg"),x.message,true)}};
 const sl=$("#studentLogin");if(sl)sl.onsubmit=async e=>{e.preventDefault();try{let f=Object.fromEntries(new FormData(sl));let {error}=await supabase.auth.signInWithPassword({email:f.email,password:f.password});if(error)throw error;let p=await profile();if(!p||p.role!=="student"){await supabase.auth.signOut();throw Error("This is not a student account.")}if(p.status!=="approved"){await supabase.auth.signOut();throw Error(p.status==="pending"?"Your account is waiting for admin approval.":"Your account has been rejected.")}location.href="./student.html"}catch(x){msg($("#loginMsg"),x.message,true)}};
 const al=$("#adminLogin");if(al)al.onsubmit=async e=>{
  e.preventDefault();
  const button=al.querySelector("button");
  if(button) button.disabled=true;
  try{
    let f=Object.fromEntries(new FormData(al));
    let {data,error}=await supabase.auth.signInWithPassword({email:f.email.trim().toLowerCase(),password:f.password});
    if(error) throw error;
    if(!data.user) throw Error("Login did not create a session. Please try again.");
    let p=await profile();
    if(!p) throw Error("Your login worked, but your administrator profile was not found. Run the admin profile SQL again.");
    if(p.role!=="admin"){
      await supabase.auth.signOut();
      throw Error("This account is not marked as an administrator. In Supabase SQL Editor, set role='admin' and status='approved' for your email.");
    }
    if(p.status!=="approved"){
      await supabase.auth.signOut();
      throw Error("Your administrator account is not approved yet. Set status='approved' in the profiles table.");
    }
    msg($("#adminMsg"),"Login successful. Opening administrator dashboard...");
    window.location.replace("./admin.html");
  }catch(x){msg($("#adminMsg"),x.message||"Login failed.",true)}
  finally{if(button) button.disabled=false;}
};
 const cf=$("#contactForm");if(cf)cf.onsubmit=async e=>{e.preventDefault();try{let f=Object.fromEntries(new FormData(cf));let {error}=await supabase.from("messages").insert(f);if(error)throw error;cf.reset();msg($("#contactMsg"),"Message sent successfully.")}catch(x){msg($("#contactMsg"),x.message,true)}};
 const out=$("#logout");if(out)out.onclick=async()=>{await supabase.auth.signOut();location.href="./"};
 if($("#studentArea")){let p=await profile();if(!p||p.role!=="student"){location.href="./student-login.html";return}$("#studentName").textContent=p.name;await anns("#studentAnnouncements")}
 if($("#adminArea"))await loadAdmin();
}
async function loadAdmin(){
 let p;
 try{p=await profile();}catch(x){msg($("#adminMsg"),"Could not read your administrator profile: "+(x.message||x),true);return}
 if(!p){msg($("#adminMsg"),"No profile was found for the signed-in account. Check Supabase profiles.",true);return}
 if(p.role!=="admin" || p.status!=="approved"){
   await supabase.auth.signOut();
   window.location.replace("./admin-login.html");
   return;
 }
 const q=await Promise.all([
  supabase.from("profiles").select("*").eq("role","student").eq("status","pending"),
  supabase.from("profiles").select("*").eq("role","student"),
  supabase.from("announcements").select("*").order("created_at",{ascending:false}),
  supabase.from("messages").select("*").order("created_at",{ascending:false})
 ]);
 q.forEach(x=>{if(x.error)throw x.error});
 let [pending,students,as,ms]=q.map(x=>x.data);
 $("#pendingCount").textContent=pending.length;$("#studentCount").textContent=students.length;$("#announcementCount").textContent=as.length;
 $("#pending").innerHTML=pending.length?pending.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.class_name||"-")}</td><td><button class="btn primary" onclick="studentAction('${u.id}','approved')">Approve</button> <button class="btn danger" onclick="studentAction('${u.id}','rejected')">Reject</button></td></tr>`).join(""):`<tr><td colspan="4" class="empty">No pending approvals.</td></tr>`;
 $("#students").innerHTML=students.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.class_name||"-")}</td><td>${esc(u.status)}</td></tr>`).join("");
 $("#adminAnnouncements").innerHTML=as.map(a=>annHTML(a,true)).join("");
 if($("#messagesList"))$("#messagesList").innerHTML=ms.length?ms.map(m=>`<div class="announcement"><div class="icon">✉️</div><div><b>${esc(m.name)}</b> <small class="muted">${esc(m.email)}</small><div class="muted">${esc(m.message)}</div></div></div>`).join(""):`<div class="empty">No messages.</div>`;
 $("#announcementForm").onsubmit=async e=>{e.preventDefault();try{let f=Object.fromEntries(new FormData(e.target));let {data:{user}}=await supabase.auth.getUser();let {error}=await supabase.from("announcements").insert({title:f.title,description:f.description,category:f.category,created_by:user.id});if(error)throw error;e.target.reset();msg($("#adminMsg"),"Announcement published.");await loadAdmin()}catch(x){msg($("#adminMsg"),x.message,true)}};
}
async function studentAction(id,status){try{let {error}=await supabase.rpc("admin_set_student_status",{p_student_id:id,p_status:status});if(error)throw error;await loadAdmin()}catch(x){alert(x.message)}}
async function deleteAnnouncement(id){if(!confirm("Delete this announcement?"))return;let {error}=await supabase.from("announcements").delete().eq("id",id);if(error)alert(error.message);else await loadAdmin()}
document.addEventListener("DOMContentLoaded",boot);
