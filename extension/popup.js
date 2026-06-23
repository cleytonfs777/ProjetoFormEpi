const $=(id)=>document.getElementById(id);
chrome.storage.sync.get(["apiUrl","secret"],(c)=>{
  $("apiUrl").value=c.apiUrl||""; $("secret").value=c.secret||"";
});
$("save").addEventListener("click",()=>{
  chrome.storage.sync.set({
    apiUrl:$("apiUrl").value.trim().replace(/\/$/,""),
    secret:$("secret").value,
  },()=>{ $("msg").textContent="Salvo!"; setTimeout(()=>$("msg").textContent="",1500); });
});
