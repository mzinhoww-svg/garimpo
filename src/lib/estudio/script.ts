/** O JavaScript das páginas do Estúdio: pedido, agenda e reserva que chegam prontos no WhatsApp. */
export const JS = `(function(){
var D=document,B=D.body.dataset,q=function(s,e){return (e||D).querySelector(s)},qq=function(s,e){return [].slice.call((e||D).querySelectorAll(s))};
function link(a,t){if(!a)return;a.href=B.zap?B.zap+"?text="+encodeURIComponent(t):(B.tel||"#")}
function marcado(f,n){var x=q('input[name="'+n+'"]:checked',f);return x?x.value:""}
/* no painel a página roda isolada, e o mapa do Google não abre */
var M=q("#onde iframe");if(M&&self.origin==="null"){q("#onde").classList.add("semmapa");M.remove()}
/* próximos 12 dias */
qq(".dias").forEach(function(d){var s=["dom","seg","ter","qua","qui","sex","sáb"],n=d.dataset.n;
for(var i=0;i<12;i++){var x=new Date();x.setHours(12,0,0,0);x.setDate(x.getDate()+i);
var l=D.createElement("label"),r=D.createElement("input"),p=D.createElement("span"),a=D.createElement("small"),b=D.createElement("b");
l.className="op";r.type="radio";r.name=n;r.value=(i===0?"hoje, ":i===1?"amanhã, ":s[x.getDay()]+", ")+("0"+x.getDate()).slice(-2)+"/"+("0"+(x.getMonth()+1)).slice(-2);
a.textContent=i===0?"hoje":s[x.getDay()];b.textContent=x.getDate();p.appendChild(a);p.appendChild(b);l.appendChild(r);l.appendChild(p);d.appendChild(l)}
var u=q("input",d.children[1]);if(u)u.checked=true});
/* reserva de mesa */
var R=q("#reserva form");if(R){var rs=function(){link(q("a.botao",R),"Oi! Quero reservar uma mesa: "+marcado(R,"rdia")+", "+marcado(R,"rhora").toLowerCase()+", "+marcado(R,"gente")+".")};R.addEventListener("change",rs);R.addEventListener("submit",function(e){e.preventDefault()});rs()}
/* agenda */
var A=q("#agenda");if(A){var bt=q(".painel a.botao",A),rm=q(".resumo",A),bar=q(".barra");
var ag=function(){var s=qq('input[name="servico"]:checked',A).map(function(i){return i.value}),d=marcado(A,"dia"),h=marcado(A,"hora"),nm=q('[name="quem"]',A).value.trim();
rm.textContent=s.length?s.join(", ")+". "+(d?d.charAt(0).toUpperCase()+d.slice(1)+", às "+h+".":""):"Escolha pelo menos um serviço.";
var t=B.msg+"\\n"+(s.length?s.map(function(x){return "- "+x}).join("\\n")+"\\n":"")+(d?"Dia: "+d+"\\nHorário: "+h:"")+(nm?(d?"\\n":"")+"Nome: "+nm:"");link(bt,t);link(q("a",bar),t);
q(".n",bar).textContent=s.length>1?s.length+" serviços"+(h?", "+h:""):s[0]?s[0]+(h?", "+h:""):"";bar.classList.toggle("tem",!!s.length&&perto&&!vendo)};
var vendo=false,perto=false;if("IntersectionObserver" in window){new IntersectionObserver(function(e){perto=e[0].isIntersecting;ag()},{rootMargin:"0px 0px -45% 0px"}).observe(A);new IntersectionObserver(function(e){vendo=e[0].isIntersecting;ag()}).observe(bt)}
A.addEventListener("change",ag);A.addEventListener("input",ag);A.addEventListener("submit",function(e){e.preventDefault()});ag()}
/* pedido */
var P=q("#pedido");if(P){var its=qq(".item"),bar2=q(".barra"),dl=q("dialog"),ul=q(".linhas"),ped={},livre=[],env=q("a.botao",dl);
var mais=function(n,d){ped[n]=Math.max(0,(ped[n]||0)+d);if(!ped[n])delete ped[n];pt()};
var conta=function(n,rot){var c=D.createElement("div");c.className="conta tem";[["−",-1,"Tirar "],["",0],["+",1,"Adicionar "]].forEach(function(x){if(!x[1]){var o=D.createElement("output");o.textContent=ped[n];c.appendChild(o);return}
var b=D.createElement("button");b.type="button";b.textContent=x[0];b.setAttribute("aria-label",x[2]+n);b.addEventListener("click",function(){mais(n,x[1]);var y=qq("button",ul).filter(function(k){return k.getAttribute("aria-label")===x[2]+n})[0];(y||q(".fechar")).focus()});c.appendChild(b)});return c};
var pt=function(){var ns=Object.keys(ped),t=ns.reduce(function(a,n){return a+ped[n]},0)+livre.length;
its.forEach(function(i){var n=ped[i.dataset.n]||0,c=q(".conta",i);c.classList.toggle("tem",n>0);q("output",c).textContent=n});
bar2.classList.toggle("tem",t>0);q(".q",bar2).textContent=t===1?"1 item":t+" itens";
ul.textContent="";ns.forEach(function(n){var li=D.createElement("li"),s=D.createElement("span");s.textContent=n;li.appendChild(s);li.appendChild(conta(n));ul.appendChild(li)});
livre.forEach(function(n,k){var li=D.createElement("li"),s=D.createElement("span"),b=D.createElement("button");s.textContent=n;b.type="button";b.textContent="Tirar";b.style.cssText="min-height:44px;text-decoration:underline";b.addEventListener("click",function(){livre.splice(k,1);pt()});li.appendChild(s);li.appendChild(b);ul.appendChild(li)});
var f=q("form",dl),m=marcado(f,"modo"),nm=q('[name="quem"]',f).value.trim(),ob=q('[name="obs"]',f).value.trim(),d=marcado(f,"dia");
link(env,B.msg+"\\n"+ns.map(function(n){return "- "+ped[n]+"x "+n}).concat(livre.map(function(n){return "- "+n})).join("\\n")+(m?"\\n"+m:"")+(d?"\\nPara: "+d:"")+(nm?"\\nNome: "+nm:"")+(ob?"\\nObservação: "+ob:""));
if(!t&&dl.open)dl.close()};
its.forEach(function(i){q(".mais",i).addEventListener("click",function(){mais(i.dataset.n,1)});q(".menos",i).addEventListener("click",function(){mais(i.dataset.n,-1);if(!ped[i.dataset.n])q(".mais",i).focus()})});
q("button",bar2).addEventListener("click",function(){dl.showModal()});q(".fechar",dl).addEventListener("click",function(){dl.close()});dl.addEventListener("click",function(e){if(e.target===dl)dl.close()});
dl.addEventListener("input",pt);dl.addEventListener("submit",function(e){e.preventDefault()});
var L=q(".livre");if(L)L.addEventListener("submit",function(e){e.preventDefault();var i=q("input",L),v=i.value.trim();if(v&&livre.indexOf(v)<0)livre.push(v);i.value="";pt();i.focus()});
var S=q(".busca input");if(S){var sa=function(x){return x.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase()};S.addEventListener("input",function(){var v=sa(S.value.trim()),al=false;qq(".grupo").forEach(function(g){var tem=false;qq(".item",g).forEach(function(i){var ok=sa(i.textContent+" "+g.dataset.g).indexOf(v)>=0;i.hidden=!ok;tem=tem||ok});g.hidden=!tem;al=al||tem});q(".vazio").hidden=al})}
var ab=qq(".abas a");if(ab.length&&"IntersectionObserver" in window){var ob2=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)ab.forEach(function(a){var s=a.getAttribute("href")==="#"+e.target.id;a.setAttribute("aria-current",s);if(s)a.parentNode.scrollTo({left:a.offsetLeft-24,behavior:"smooth"})})})},{rootMargin:"-140px 0px -65% 0px"});qq(".grupo").forEach(function(g){ob2.observe(g)})}
pt()}
})();`;
