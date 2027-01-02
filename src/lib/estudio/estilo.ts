/** O CSS das páginas do Estúdio. As cores, fontes e cantos vêm do tema, em variáveis. */
export const CSS = `
*{box-sizing:border-box;margin:0}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{font:400 1.0625rem/1.5 var(--corpo);color:var(--texto);background:var(--fundo);overflow-x:hidden}
img{display:block;width:100%;height:100%;object-fit:cover}
button,input,textarea{font:inherit;color:inherit}
button{cursor:pointer;border:0;background:none;padding:0}
a{color:inherit}
ul{list-style:none;padding:0}
h1,h2,h3.t{font-family:var(--titulo);font-weight:var(--peso);text-wrap:balance}
h2{font-size:calc(clamp(2.125rem,4.6vw,3.5rem)*var(--t));line-height:1.04}
p{text-wrap:pretty}
svg{display:block;flex:none}
:focus-visible{outline:3px solid var(--acao);outline-offset:3px}
.forte :focus-visible{outline-color:var(--no-forte)}
::selection{background:var(--acao);color:var(--na-acao)}
[hidden]{display:none!important}
.dentro{max-width:1288px;margin:0 auto;padding:0 24px}
.botao{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:54px;padding:0 26px;border-radius:var(--rb);font-weight:700;text-decoration:none;text-align:center;background:var(--acao);color:var(--na-acao);transition:transform .18s ease-out,opacity .18s ease-out}
.botao:hover{opacity:.9}.botao:active{transform:scale(.98)}
.forte .botao{background:var(--realce);color:var(--no-realce)}
.botao.vazado,.forte .botao.vazado{background:none;color:inherit;box-shadow:inset 0 0 0 2px currentColor}

/* topo */
.topo{position:sticky;top:0;z-index:20;background:var(--fundo)}
.topo .dentro{display:flex;align-items:center;gap:32px;min-height:72px}
.marca{display:flex;align-items:center;gap:12px;font-family:var(--titulo);font-weight:var(--peso);font-size:calc(1.25rem*var(--t));line-height:1.05;text-decoration:none;min-width:0;min-height:44px}
.marca b{font-weight:inherit;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.selo{width:46px;height:46px;flex:none;display:grid;place-items:center;overflow:hidden;background:var(--forte);color:var(--no-forte);font-size:calc(1.125rem*var(--t));line-height:1}
.selo.redondo{border-radius:50%}.selo.arco{border-radius:23px 23px 4px 4px}.selo.quadrado{border-radius:min(var(--r),10px)}
.topo nav{display:none;gap:4px;margin-left:auto}
.topo nav a{display:flex;align-items:center;min-height:44px;padding:0 14px;text-decoration:none;border-radius:var(--rb);transition:background .18s}
.topo nav a:hover{background:var(--superficie)}
.topo .botao{min-height:46px;padding:0 18px;margin-left:auto;white-space:nowrap}
@media(min-width:900px){.topo nav{display:flex}.topo .botao{margin-left:0}}

/* capa */
h1{font-size:var(--h1m);line-height:var(--eh);overflow-wrap:break-word}
.frase{font-size:1.25rem;line-height:1.4;max-width:30ch;margin-top:18px}
.acoes{display:flex;flex-wrap:wrap;gap:12px;margin-top:28px}
.nota{display:flex;align-items:center;gap:12px;margin-top:28px;text-decoration:none;min-height:44px}
.nota strong{font-family:var(--titulo);font-weight:var(--peso);font-size:calc(2rem*var(--t));line-height:1}
.nota span{line-height:1.3}
.nota .estrelas,.estrelas{position:relative;display:flex;gap:2px;width:98px;color:var(--acao)}
.estrelas>svg{opacity:.28}
.estrelas>span{position:absolute;inset:0 auto 0 0;display:flex;gap:2px;overflow:hidden}
.forte .estrelas{color:var(--realce)}
@media(max-width:560px){.acoes .botao{flex:1 1 auto;padding:0 18px}}
.capa img{animation:surge .4s ease-out both}
@keyframes surge{from{opacity:0}}
.cheia{position:relative}
.cheia .foto{height:52svh;min-height:300px}
.cheia .texto{background:var(--forte);color:var(--no-forte);padding:36px 24px 40px;margin:-28px 0 0;position:relative;border-radius:var(--r) var(--r) 0 0}
.dividida{background:var(--forte);color:var(--no-forte)}
.dividida .foto{height:46svh;min-height:280px}
.dividida .texto{padding:36px 24px 44px}
.dividida .menor{display:none}
.mosaico{padding:36px 0 0}
.mosaico .texto{padding:0 24px}
.mosaico .fotos{display:grid;grid-template-columns:1.35fr 1fr;grid-template-rows:200px 150px;gap:8px;margin-top:36px}
.mosaico .fotos div{overflow:hidden}
.mosaico .fotos div:first-child{grid-row:span 2}
.mosaico .fotos div:nth-child(4){display:none}
@media(min-width:900px){
h1{font-size:var(--h1)}
.frase{font-size:1.375rem}
.cheia .foto{height:min(calc(100svh - 72px),800px)}
.cheia .texto{position:absolute;left:max(24px,calc(50vw - 620px));bottom:0;margin:0;width:min(620px,56vw);padding:48px 48px 52px}
.dividida{display:grid;grid-template-columns:1.08fr 1fr;min-height:min(calc(100svh - 72px),780px)}
.dividida .texto{order:-1;align-self:center;padding:64px 64px 64px max(24px,calc(50vw - 620px))}
.dividida .foto{height:auto;position:relative}
.dividida .foto>img{position:absolute;inset:0}
.dividida .menor{display:block;position:absolute;left:-88px;bottom:56px;width:232px;height:280px;border:10px solid var(--forte);border-radius:calc(var(--r) + 10px);overflow:hidden;background:var(--forte)}
.dividida .menor img{border-radius:var(--r)}
.mosaico{padding-top:56px}
.mosaico .texto{max-width:1288px;margin:0 auto;display:grid;grid-template-columns:1.7fr 1fr;gap:24px 64px;align-items:end}
.mosaico .frase{margin-top:0}
.mosaico .fotos{grid-template-columns:2.2fr 1.2fr 1.6fr 1.2fr;grid-template-rows:none;gap:12px;margin-top:56px;align-items:end;height:460px}
.mosaico .fotos div{height:78%}
.mosaico .fotos div:first-child{grid-row:auto;height:100%;border-radius:0 var(--r) 0 0}
.mosaico .fotos div:nth-child(2){height:62%}
.mosaico .fotos div:nth-child(3){height:88%}
.mosaico .fotos div:nth-child(4){display:block;height:70%}
.mosaico .fotos div{border-radius:var(--r) var(--r) 0 0}
}

/* itens */
.secao{padding:80px 0;scroll-margin-top:72px}
.aviso{color:var(--suave);margin-top:14px;max-width:58ch}
.abas{position:sticky;top:72px;z-index:10;background:var(--fundo);margin-top:28px}
.abas .dentro{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding-top:12px;padding-bottom:12px}
.abas .dentro::-webkit-scrollbar{display:none}
.abas a{flex:none;display:flex;align-items:center;min-height:46px;padding:0 18px;border-radius:var(--rb);background:var(--superficie);text-decoration:none;transition:background .18s,color .18s}
.abas a[aria-current=true]{background:var(--texto);color:var(--fundo);font-weight:700}
.busca{position:relative;max-width:560px;margin-top:28px}
.busca svg{position:absolute;left:18px;top:17px;color:var(--suave)}
.busca input{padding-left:52px}
.grupo{padding-top:36px;scroll-margin-top:132px}
.grupo h3.t{font-size:calc(1.75rem*var(--t));line-height:1.1;margin-bottom:20px}
.itens{display:grid;gap:12px}
.item{position:relative;display:grid;grid-template-columns:1fr 116px;gap:16px;align-items:stretch;background:var(--superficie);border-radius:var(--r);overflow:hidden;min-height:116px}
.item.semfoto{grid-template-columns:1fr 56px}
.item .img{order:2;overflow:hidden;position:relative;min-height:116px}
.item .img img{position:absolute;inset:0;transition:transform .25s ease-out}
.item .dados{padding:16px 0 16px 18px;align-self:center}
.item strong{display:block;font-size:1.125rem;line-height:1.25}
.item p{color:var(--suave);margin-top:4px;line-height:1.35}
.item .preco{display:block;margin-top:8px;font-weight:700;font-variant-numeric:tabular-nums}
.conta{position:absolute;z-index:1;right:10px;bottom:10px;display:flex;align-items:center;background:var(--acao);color:var(--na-acao);border-radius:24px;overflow:hidden}
.conta button{width:46px;height:46px;display:grid;place-items:center;border-radius:24px}
.conta button:focus-visible{outline-offset:-5px;outline-color:var(--na-acao)}
.conta output{min-width:20px;text-align:center;font-weight:700;font-variant-numeric:tabular-nums}
.conta:not(.tem) output,.conta:not(.tem) .menos{display:none}
.vazio{margin-top:28px;color:var(--suave)}
.itens .item:first-child:not(.semfoto){grid-template-columns:1fr}
.itens .item:first-child .img{order:0;min-height:220px}
.itens .item:first-child:not(.semfoto) .dados{padding:0 76px 18px 18px;align-self:start}
@media(min-width:700px){
.itens{grid-template-columns:repeat(4,1fr);gap:20px}
.item,.itens .item:first-child:not(.semfoto){grid-template-columns:1fr;grid-template-rows:260px 1fr;gap:0}
.item:first-child:not(.semfoto){grid-column:span 2}
.item .img,.itens .item:first-child .img{order:0;min-height:0}
.item .dados,.itens .item:first-child:not(.semfoto) .dados{padding:18px 72px 22px 20px;align-self:start}
.item.semfoto{grid-template-rows:1fr;grid-column:span 2}
.item:hover .img img{transform:scale(1.03)}
}
@media(min-width:700px) and (max-width:1000px){.itens{grid-template-columns:repeat(2,1fr)}}
.livre{display:grid;gap:12px;margin-top:40px;max-width:560px}
.livre>div{display:flex;gap:8px}

/* campos */
.rotulo,legend{display:block;font-weight:700;margin-bottom:10px;padding:0}
.campo{width:100%;min-height:54px;padding:14px 18px;border:1px solid var(--suave);border-radius:var(--rb);background:var(--fundo)}
textarea.campo{min-height:88px;resize:vertical;border-radius:min(var(--r),14px)}
fieldset{border:0;padding:0;min-width:0}
.dias,.horas,.modos{display:flex;gap:8px}
.dias{overflow-x:auto;scrollbar-width:none;margin:0 -24px;padding:4px 24px;scroll-snap-type:x proximity}
.dias::-webkit-scrollbar{display:none}
.horas,.modos{flex-wrap:wrap}
.op{position:relative;flex:none;cursor:pointer}
.op input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0;cursor:pointer}
.op span{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:48px;min-width:52px;padding:0 16px;border-radius:min(var(--r),14px);background:var(--op,var(--superficie));transition:background .18s,color .18s;font-variant-numeric:tabular-nums;line-height:1.15}
.dias .op{scroll-snap-align:start}
.dias .op span{min-width:66px;min-height:82px;padding:0 8px;gap:4px}
.dias b{font-family:var(--titulo);font-weight:var(--peso);font-size:calc(1.625rem*var(--t));line-height:1}
.op:hover span{box-shadow:inset 0 0 0 2px var(--suave)}
.op input:checked+span{background:var(--acao);color:var(--na-acao);box-shadow:none}
.op input:focus-visible+span{outline:3px solid var(--texto);outline-offset:2px}
.passos{display:grid;gap:28px}

/* agenda */
.agenda{display:grid;gap:40px;margin-top:36px}
.servicos{display:grid;gap:12px}
.servico{position:relative;display:grid;grid-template-columns:104px 1fr 40px;align-items:center;gap:16px;background:var(--superficie);border-radius:var(--r);overflow:hidden;min-height:104px;cursor:pointer}
.servico .img{height:100%;min-height:104px;position:relative;overflow:hidden}
.servico .img img{position:absolute;inset:0;transition:transform .25s ease-out}
.servico strong{display:block;font-size:1.125rem;line-height:1.25}
.servico small{display:block;font-size:1rem;color:var(--suave);line-height:1.35;margin-top:2px}
.servico .preco{display:block;font-weight:700;margin-top:4px}
.servico input{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0;cursor:pointer}
.servico .ok{width:28px;height:28px;border-radius:50%;box-shadow:inset 0 0 0 2px var(--suave);display:grid;place-items:center;color:transparent;transition:background .18s}
.servico:has(:checked) .ok{background:var(--acao);color:var(--na-acao);box-shadow:none}
.servico:has(:checked){box-shadow:inset 0 0 0 3px var(--acao)}
.servico:has(:checked) .img{clip-path:inset(3px 0 3px 3px)}
.servico:has(:focus-visible){outline:3px solid var(--texto);outline-offset:3px}
.painel{background:var(--superficie);--op:var(--fundo);border-radius:var(--r);padding:28px 24px}
.painel .botao{width:100%}
.resumo{line-height:1.4;min-height:3em}
@media(min-width:560px){.servicos{grid-template-columns:1fr 1fr;gap:16px}.servico{grid-template-columns:1fr auto;grid-template-rows:190px auto;gap:0;padding-bottom:16px}.servico .img{grid-column:1/-1}.servico .t2{padding:16px 0 0 18px}.servico .ok{margin:16px 16px 0 8px;align-self:start}.servico:has(:checked) .img{clip-path:inset(3px 3px 0 3px)}}
.servico.sf{grid-template-columns:1fr 40px;grid-template-rows:auto;min-height:76px;padding:12px 0 12px 18px;align-self:start;align-items:center}.servico.sf .t2{padding:0}.servico.sf .ok{margin:0}
@media(min-width:1000px){.agenda{grid-template-columns:1.35fr 1fr;align-items:start;gap:48px}.painel{position:sticky;top:96px;padding:32px}.servico:hover .img img{transform:scale(1.03)}.painel .dias{margin:0 -32px;padding:4px 32px}}

/* notas do Google */
.avaliacao{background:var(--forte);color:var(--no-forte)}
.avaliacao .dentro{display:grid;gap:20px;padding-top:64px;padding-bottom:64px}
.avaliacao .numero{font-family:var(--titulo);font-weight:var(--peso);font-size:calc(clamp(7rem,20vw,13rem)*var(--t));line-height:.8;font-variant-numeric:lining-nums}
.avaliacao p{font-size:1.25rem;max-width:34ch}
@media(min-width:800px){.avaliacao .dentro{grid-template-columns:auto 1fr auto;gap:56px;align-items:center}}

/* ambiente */
.ambiente .cab{display:grid;gap:16px}
.galeria{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:36px}
.galeria div{overflow:hidden;height:210px;border-radius:min(var(--r),16px)}
.galeria div:first-child,.galeria div:last-child{grid-column:1/-1;height:280px}
@media(min-width:800px){.ambiente .cab{grid-template-columns:1.2fr 1fr;gap:64px;align-items:end}.galeria{grid-template-columns:repeat(12,1fr);grid-template-rows:300px 260px;gap:16px}.galeria div,.galeria div:first-child,.galeria div:last-child{height:auto;border-radius:var(--r)}.galeria div:first-child{grid-column:span 7;grid-row:span 2}.galeria div:nth-child(2){grid-column:span 5}.galeria div:nth-child(3){grid-column:span 2}.galeria div:last-child{grid-column:span 3}}

/* reserva */
.reserva{background:var(--superficie);--op:var(--fundo)}
.reserva .dentro{display:grid;gap:36px}
.reserva .img{display:none}
@media(min-width:1000px){.reserva .dentro{grid-template-columns:1fr 1.25fr;gap:72px;align-items:stretch}.reserva .img{display:block;border-radius:var(--r);overflow:hidden;min-height:560px;position:relative}.reserva .img img{position:absolute;inset:0}}

/* onde */
.onde{position:relative}
.onde .vista{height:300px}
.onde .cartao{background:var(--forte);color:var(--no-forte);padding:40px 24px}
.onde dl{display:grid;gap:18px;margin-top:24px}
.onde dt{font-weight:700}
.onde dd{margin:0}
.onde dd a{display:inline-flex;align-items:center;min-height:44px}
.onde iframe{display:block;width:100%;height:360px;border:0;background:var(--superficie)}
@media(min-width:900px){.onde{display:grid;grid-template-columns:1fr 1fr 1fr;min-height:560px}.onde.semvista{grid-template-columns:1fr 1.6fr}.onde .vista,.onde iframe{height:100%}.onde .cartao{order:-1;padding:56px 48px 56px max(24px,calc(50vw - 620px));align-self:stretch}}
@media(min-width:900px){.onde.semmapa{grid-template-columns:1fr 1.6fr}.onde.semmapa.semvista{grid-template-columns:1fr}}
@media(min-width:900px) and (max-width:1180px){.onde:not(.semmapa){grid-template-columns:1fr 1fr}.onde:not(.semmapa) .vista{display:none}}

footer{padding:36px 0 44px;color:var(--suave)}
footer .dentro{display:grid;gap:8px}
footer a{min-height:44px;display:inline-flex;align-items:center}

/* pedido */
.barra{position:fixed;left:0;right:0;bottom:0;z-index:30;padding:12px 16px calc(12px + env(safe-area-inset-bottom));display:flex;justify-content:center;pointer-events:none;transform:translateY(16px);opacity:0;visibility:hidden;transition:transform .25s ease-out,opacity .25s ease-out,visibility .25s}
body:has(.barra.tem){padding-bottom:84px}
.barra.tem{transform:none;opacity:1;visibility:visible}
.barra .botao{pointer-events:auto;width:100%;max-width:520px;justify-content:space-between;min-height:60px;box-shadow:0 0 0 4px var(--fundo)}
.barra .n{display:flex;align-items:center;gap:10px}
dialog{border:0;padding:0;margin:auto 0 0;width:100%;max-width:none;max-height:90svh;background:var(--fundo);color:var(--texto);border-radius:var(--r) var(--r) 0 0;--op:var(--superficie)}
dialog::backdrop{background:rgba(8,12,15,.6)}
dialog[open]{animation:sobe .25s ease-out}
@keyframes sobe{from{transform:translateY(16px);opacity:0}}
dialog form{display:grid;gap:26px;padding:24px 24px 28px}
.dcab{display:flex;align-items:center;justify-content:space-between;gap:16px}
.dcab h2{font-size:calc(2rem*var(--t))}
.fechar{width:46px;height:46px;border-radius:50%;background:var(--superficie);display:grid;place-items:center}
.linhas li{display:flex;align-items:center;gap:14px;min-height:64px}
.linhas li>span{flex:1;line-height:1.3}
.linhas .conta{position:static}
@media(min-width:700px){dialog{margin:0 0 0 auto;width:460px;height:100svh;max-height:none;border-radius:0}dialog form{padding:32px}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}html{scroll-behavior:auto}}
`;
