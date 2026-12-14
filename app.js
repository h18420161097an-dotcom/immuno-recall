'use strict';
const bank = window.RECALL_BANK;
const byId = new Map(bank.map(q => [q.n,q]));
const app = document.getElementById('app');
const topics = {
  'ELISA':['ELISA','#7c95a4'], 'Western blot':['Western blot','#b38ca7'],
  'BCA 与蛋白定量':['BCA & protein assays','#a38cc2'], '内毒素与热原':['Endotoxins & pyrogens','#bc996b'],
  'qPCR':['qPCR','#78a58e'], '细胞免疫与治疗':['Cellular immunity & therapy','#849cbd'],
  '血型与试纸':['Blood groups & rapid tests','#c38d84'], '实验与质控':['Lab methods & QC','#98a279']
};
const iconPaths = {
  book:'<path d="M3 5c4-1 7 0 9 2 2-2 5-3 9-2v13c-4-1-7 0-9 2-2-2-5-3-9-2z"/><path d="M12 7v13"/>',
  cards:'<rect x="6" y="7" width="14" height="13" rx="2"/><path d="M16 4H5a2 2 0 0 0-2 2v10m7-5h6m-6 4h4"/>',
  list:'<path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/>',
  bolt:'<path d="m13 2-9 12h7l-1 8 10-13h-7z"/>',
  share:'<circle cx="18" cy="5" r="3"/><circle cx="5" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8 11 7-4M8 13l7 4"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>', back:'<path d="M20 12H5m6-6-6 6 6 6"/>',
  flag:'<path d="M5 21V4c5-4 8 4 14 0v11c-6 4-9-4-14 0"/>',
  check:'<path d="m4 12 5 5L20 6"/>', close:'<path d="m6 6 12 12m0-12L6 18"/>',
  filter:'<path d="M3 6h18M6 12h12m-9 6h6"/>', search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 8a7 7 0 0 1 12-2l2 3M4 15l2 3a7 7 0 0 0 12-2"/>',
  eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'
};
const ic = name => '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+iconPaths[name]+'</svg>';
const safe = v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const letters='ABCD';
const kStore='immuno-recall-v1';
let saved={},savedText=null;
try{savedText=localStorage.getItem(kStore);saved=JSON.parse(savedText)||{}}catch{}
const validIds = arr => Array.isArray(arr)?[...new Set(arr.filter(n=>byId.has(n)))]:[];
let chinese=saved.chinese!==false;
let guided=saved.guided!==false;
let weak=new Set(validIds(saved.weak));
let mastered=new Set(validIds(saved.mastered));
const validRun=r=>r&&Array.isArray(r.ids)&&r.ids.length&&r.ids.every(n=>byId.has(n))&&r.answers&&typeof r.answers==='object'&&Number.isInteger(r.pos)&&r.pos>=0&&r.pos<r.ids.length;
// Preserve the original mixed-test keys, including saved exams from earlier versions.
const drafts=new Map(), reports=new Map();
const types=['all','single','multiple'];
const isMultiple=n=>n>265; // Course ordering: 1–265 single-answer, 266–320 multiple-answer.
const matchesType=(q,type)=>type==='all'||isMultiple(q.n)===(type==='multiple');
const typeLabel=type=>type==='single'?L('单选题','Single answer'):type==='multiple'?L('多选题','Multiple answers'):L('全部题型','All types');
const typeOption=type=>type==='single'?L('只考单选','Single answer'):type==='multiple'?L('只考多选','Multi-select'):typeLabel('all');
const testHash=type=>type==='all'?'#test':'#test/'+type;
const linkedType=()=>types.find(type=>testHash(type)===location.hash);
let testType=linkedType()||'all';
function testKey(r){
  const base=[r.retry?'retry'+(Number.isSafeInteger(r.round)?r.round:''):'test',r.kind,r.scope||'',r.topic||''].join(':');
  return !r.type||r.type==='all'?base:base+':'+r.type;
}
const topicNames=Object.keys(topics);
const poolFor=(t,type)=>bank.filter(q=>(!t||q.topic===t)&&matchesType(q,type));
const normalPool=(t,type)=>poolFor(t,type).filter(q=>!q.issue);
const quickLimit=20;
function restoreTests(items,store){
  for(const item of items){
    if(!validRun(item))continue;
    const r={...item,type:item.type??'all'};
    if(!types.includes(r.type)||r.ids.some(n=>!matchesType(byId.get(n),r.type)))continue;
    if(r.topic&&!topicNames.includes(r.topic))continue;
    if(r.kind==='mixed')r.kind='quick'; // The original cross-topic test.
    if(r.kind==='retry'){r.kind='selection';r.retry=true}
    if(!['quick','full','selection'].includes(r.kind))continue;
    if(r.kind!=='selection'||!['all','normal','flagged','weak','mastered'].includes(r.scope))r.scope='';
    store.set(testKey(r),r);
  }
}
function loadTests(data){
  drafts.clear();reports.clear();
  restoreTests([...(Array.isArray(data.drafts)?data.drafts:[]),data.run],drafts);
  restoreTests([...(Array.isArray(data.reports)?data.reports:[]),data.last],reports);
}
loadTests(saved);
let run=null,last=null;
let page='study',scope='all',topic='',query='',filterOpen=false,listPage=0,revealed=false,picked='',flashStatus='',shareText='';
let current=byId.has(saved.current)?saved.current:1;
let comparing=false;
const comparison=new Set();
const deep=Number(new URLSearchParams(location.search).get('q')); if(byId.has(deep))current=deep;
const L=(cn,en)=>chinese?cn:en;
const topicLabel=t=>chinese?t:topics[t][0];
const topicCnt=t=>bank.filter(q=>q.topic===t).length;
const label={
  all:()=>L('全部题目','All questions'),normal:()=>L('常规题','Standard'),flagged:()=>L('存疑题','Flagged'),
  weak:()=>L('待巩固','To review'),mastered:()=>L('已掌握','Mastered')
};
// A separately opened single- or multi-answer link can change another set.
// Refresh those records before handling input, keeping this tab's visible test.
function syncOtherTabs(){
  try{
    const raw=localStorage.getItem(kStore);
    if(!raw||raw===savedText)return false;
    const data=JSON.parse(raw);
    if(!data||typeof data!=='object')return false;
    loadTests(data);
    if(run)drafts.set(testKey(run),run);
    if(last)last=reports.get(testKey(last))||last;
    weak=new Set(validIds(data.weak));mastered=new Set(validIds(data.mastered));
    savedText=raw;
    return true;
  }catch{return false}
}
function save(){
  try{
    const raw=JSON.stringify({
      chinese,guided,weak:[...weak],mastered:[...mastered],current,run,last,
      drafts:[...drafts.values()].filter(r=>r!==run),
      reports:[...reports.values()].filter(r=>r!==last)
    });
    localStorage.setItem(kStore,raw);
    savedText=raw;
  }catch{}
}
function inScope(q,s){return s==='all'||(s==='normal'&&!q.issue)||(s==='flagged'&&!!q.issue)||(s==='weak'&&weak.has(q.n))||(s==='mastered'&&mastered.has(q.n))}
function filtered(){return bank.filter(q=>inScope(q,scope)&&(!topic||q.topic===topic))}
function resetCard(){picked='';revealed=false;flashStatus=''}
function ensureCard(){const list=filtered();if(list.length&&!list.some(q=>q.n===current)){current=list[0].n;resetCard()}return list}
function focusArea(){requestAnimationFrame(()=>document.getElementById('workspace')?.scrollIntoView({block:'start'}))}
function jump(n,resetFilter=false){if(!byId.has(n))return;if(resetFilter||!filtered().some(q=>q.n===n)){scope='all';topic=''}current=n;page='study';resetCard();filterOpen=false;save();render();focusArea()}
function notice(message){const el=document.getElementById('toast');el.textContent=message;el.classList.add('show');clearTimeout(notice.timer);notice.timer=setTimeout(()=>el.classList.remove('show'),2250)}
function header(){
  const nav=(p,icon,txt)=>'<button class="navlink '+(page===p?'active':'')+'" data-action="nav" data-to="'+p+'" '+(page===p?'aria-current="page"':'')+'>'+ic(icon)+txt+'</button>';
  return '<header class="top"><div class="wrap topin"><button class="brand" data-action="home"><span class="brandicon">'+ic('cards')+'</span><span><strong>'+L('免疫速记','Immuno Recall')+'</strong><small>'+L('IMMUNO RECALL','STUDY NOTEBOOK')+'</small></span></button><nav class="navs" aria-label="'+L('主导航','Main navigation')+'">'+nav('study','cards',L('速记卡','Study cards'))+nav('bank','search',L('题库搜索','Search bank'))+nav('test','bolt',L('掌握度检测','Self-test'))+'</nav><div class="tools"><button role="switch" class="switch" data-action="language" aria-checked="'+chinese+'"><i></i>'+L('中文对照','Chinese translation')+'</button><button class="iconbtn" data-action="share" aria-label="'+L('分享复习网址','Share study link')+'" title="'+L('分享复习网址','Share study link')+'">'+ic('share')+'</button></div></div></header>';
}
function hero(){
  let wells='';for(let row=0;row<5;row++){for(let col=0;col<8;col++){wells+='<i style="--t:'+(0.1+col*0.108+row*.009).toFixed(2)+'"></i>'}}
  return '<section class="hero"><div class="herocopy"><div class="eyebrow">IMMUNOLOGY / 320 QUESTIONS</div><h1>'+L('免疫学复习手册','Immunology study guide')+'</h1><p>'+L('看题干里的英文词，到选项里找对应的词。学完一个专题就测一次，最后再混合检测。','Match words in the question to the options. Test one topic at a time, then try them all together.')+'</p><div class="heroactions"><button class="primary" data-action="testLaunch">'+ic('bolt')+L('按专题检测','Test by topic')+'</button><button class="subtle" data-action="nav" data-to="bank">'+L('搜相似题','Find similar questions')+ic('arrow')+'</button></div></div><button class="heroart" data-action="jump" data-n="94" aria-label="'+L('复习第94题：BCA 吸光波长','Study question 94: BCA absorbance wavelength')+'"><span class="artcaption">BCA + WAVELENGTH</span><span class="wellplate" aria-hidden="true">'+wells+'</span><span class="artbottom"><span class="measure">562 nm</span><span class="plate-label" style="display:block">'+L('看这道认词示例','See example question')+'</span></span><span class="artarrow">↗</span></button></section>';
}
function sidebar(){
  const scopes=Object.keys(label).map(s=>'<button class="scope '+(s===scope?'active':'')+'" data-action="scope" data-val="'+s+'" aria-pressed="'+(s===scope)+'">'+ic(({all:'list',normal:'book',flagged:'flag',weak:'refresh',mastered:'check'})[s])+label[s]()+'<span class="mono">'+bank.filter(q=>inScope(q,s)).length+'</span></button>').join('');
  const topicRows=Object.entries(topics).map(([t,v])=>'<button class="topic '+(topic===t?'active':'')+'" aria-pressed="'+(topic===t)+'" data-action="topic" data-val="'+safe(t)+'"><i class="dot" style="--dot:'+v[1]+'"></i>'+safe(topicLabel(t))+'<span class="mono">'+topicCnt(t)+'</span></button>').join('');
  return '<aside class="side '+(filterOpen?'open':'')+'" id="filters"><div class="sidebox"><div class="sidehead">'+L('复习范围','Collections')+'</div><div class="scopes">'+scopes+'</div></div><div class="grouphead">'+L('按专题复习','Study by topic')+(topic?'<button class="mini" data-action="topic" data-val="">'+L('清除','Clear')+'</button>':'')+'</div><div class="topics">'+topicRows+'</div></aside>';
}
const pad=n=>String(n).padStart(3,'0');
function meta(q){return '<div class="meta"><span class="qnum">Q. '+pad(q.n)+'</span><span class="tag"><i class="dot" style="--dot:'+topics[q.topic][1]+'"></i>'+safe(topicLabel(q.topic))+'</span><span class="tag purple">'+(isMultiple(q.n)?L('多选','Multiple answers'):L('单选','Single answer'))+'</span>'+(q.issue?'<span class="tag warn">'+L('存疑题','Flagged wording')+'</span>':'')+'</div>'}
function markPhrases(text,phrases){
  const ranges=phrases.map(word=>({start:text.indexOf(word),length:word.length}))
    .filter(r=>r.start>=0).sort((a,b)=>a.start-b.start||b.length-a.length);
  let html='',end=0;
  for(const r of ranges){
    if(r.start<end)continue;
    html+=safe(text.slice(end,r.start))+'<mark>'+safe(text.slice(r.start,r.start+r.length))+'</mark>';
    end=r.start+r.length;
  }
  return html+safe(text.slice(end));
}
function wordGuide(q){
  const {clues,clueCN,targets,tip,enTip}=q.spot;
  const term=(word,cn)=>'<span class="spot-term" lang="en">'+safe(word)+'</span>'+(chinese?'<span class="spot-gloss" lang="zh-CN">'+safe(cn)+'</span>':'');
  const prompt=clues.map((word,i)=>'<li>'+term(word,clueCN[i])+'</li>').join('');
  const answers=targets.map(t=>'<li><span class="spot-letter">'+t.l+'</span><span>'+term(t.word,t.cn)+'</span></li>').join('');
  const targetTitle=targets.length>1?L('这几项都选','Choose all of these'):L('选含这个词的选项','Choose the option containing');
  return '<div class="wordguide"><div class="spot-pair"><div class="spot-left"><h4>'+L('题干看到','When you see')+'</h4><ul>'+prompt+'</ul></div>'+
    '<span class="spot-arrow" aria-hidden="true">→</span><div class="spot-right"><h4>'+targetTitle+'</h4><ul>'+answers+'</ul></div></div>'+
    '<p class="spot-tip">'+safe(chinese?tip:enTip)+'</p></div>';
}
function studySwitch(){
  const tab=(val,text)=>'<button data-action="studyMode" data-val="'+val+'" aria-pressed="'+(guided===(val==='guide'))+'">'+text+'</button>';
  return '<div class="study-switch" role="group" aria-label="'+L('学习方式','Study mode')+'">'+tab('guide',L('看词选答案','Word guide'))+tab('practice',L('遮住答案练','Try it first'))+'</div>';
}
function body(q,selected,showKey=false,quiz=false){
  const reviewing=!quiz&&(guided||showKey);
  const options=q.options.map((o,i)=>{
    const l=letters[i],yes=selected.includes(l),target=reviewing?q.spot.targets.find(t=>t.l===l):null;
    const right=Boolean(target),wrong=reviewing&&yes&&!right;
    const en=target?markPhrases(o,[target.word]):safe(o);
    return '<button class="choice '+(right?'right':wrong?'wrong':yes?'picked':'')+'" data-action="choice" data-val="'+l+'" aria-pressed="'+yes+'" '+(reviewing?'disabled':'')+'><span class="letter">'+l+'</span><span class="cbody"><span lang="en">'+en+'</span>'+(chinese?'<span class="ct" lang="zh-CN">'+safe(q.opts[i])+'</span>':'')+'</span>'+(right||wrong||yes?'<span class="indicator">'+ic(wrong?'close':'check')+'</span>':'')+'</button>';
  }).join('');
  return '<div class="cardbody">'+(!quiz?studySwitch():'')+meta(q)+'<h3 class="stem" lang="en">'+(reviewing?markPhrases(q.stem,q.spot.clues):safe(q.stem))+'</h3>'+
    (chinese?'<p class="zhstem" lang="zh-CN">'+safe(q.zh)+'</p>':'')+(reviewing?wordGuide(q):'')+
    '<div class="choices">'+options+'</div>'+(reviewing?'<div class="hintline"><button class="cuefind" data-action="searchCue">'+ic('search')+L('找同考点的题','Find similar questions')+'</button></div>':'')+'</div>';
}
const fmtKey=q=>q.key.split('').map(l=>l+' · '+q.options[letters.indexOf(l)]).join(' / ');
function explanation(q){
  return '<div class="feedback"><div class="ansflag">'+(flashStatus?safe(flashStatus)+' · ':'')+L('平台答案','Course key')+' '+q.key+'</div><div class="mnbox"><h3>'+L('记忆口诀','Memory hook')+'</h3><p lang="en">'+safe(q.enHint)+'</p>'+(chinese?'<p lang="zh-CN">'+safe(q.memory)+'</p>':'')+'</div><div class="why"><h3>'+L('为什么这样选','Why it fits')+'</h3><p lang="en">'+safe(q.enWhy)+'</p>'+(chinese?'<p class="translation" lang="zh-CN">'+safe(q.why)+'</p>':'')+'</div>'+(q.issue?'<div class="issue"><h3>'+L('题库口径与疑点','Course-key caveat')+'</h3><p>'+safe(q.enIssue)+(chinese?'</p><p class="translation">'+safe(q.issue):'')+'</p></div>':'')+'</div>';
}
function relatedRows(q){
  const related=window.RecallSearch.related(q,bank).filter(v=>v.n!==q.n).slice(0,3);
  if(!related.length)return '';
  return '<details class="related"><summary>'+L('同类题一起记','Related questions')+' · '+related.length+'</summary>'+related.map(v=>'<button class="indexrow" data-action="jump" data-n="'+v.n+'"><span class="index-num">#'+pad(v.n)+'</span><span lang="en">'+safe(v.stem)+'</span><span>↗</span></button>').join('')+'</details>';
}
function study(list){
  if(!list.length)return empty();
  const q=byId.get(current),idx=list.findIndex(v=>v.n===current);
  const flag=(id,on,icon,txt)=>'<button data-action="'+id+'" class="mini '+(on?'on':'')+'" aria-pressed="'+on+'">'+ic(icon)+txt+'</button>';
  return '<article class="card">'+body(q,picked,revealed)+(revealed?explanation(q)+relatedRows(q):'')+'<div class="cardfoot"><div class="actions">'+flag('weak',weak.has(q.n),'flag',L('待巩固','To review'))+flag('master',mastered.has(q.n),'check',L('已掌握','Mastered'))+'</div><button data-action="reveal" class="reveal">'+ic('eye')+(revealed?(guided?L('收起口诀与解析','Hide explanation'):L('收起答案','Hide answer')):guided?L('看原口诀与解析','Original hook & explanation'):picked?L('核对答案','Check answer'):L('看答案与认词提示','Show key & word guide'))+'</button></div></article><div class="cardnav"><button class="plain" data-action="prev" '+(!idx?'disabled':'')+'>'+ic('back')+L('上一题','Previous')+'</button><span class="pageno mono">'+(idx+1)+' / '+list.length+'</span><button class="plain" data-action="next" '+(idx===list.length-1?'disabled':'')+'>'+L('下一题','Next')+ic('arrow')+'</button></div>';
}
function empty(){return '<div class="surface empty">'+L('此范围暂时没有题目。可切换专题或返回全部题目。','No questions in this selection. Pick another topic or view all questions.')+'<div><button class="subtle" data-action="clear">'+L('全部题目','View all')+'</button></div></div>'}
function matching(list){return window.RecallSearch.match(list,query)}
function pickedText(q,lang){
  return q.key.split('').map(l=>l+' · '+(lang==='zh'?q.opts:q.options)[letters.indexOf(l)]).join(' / ');
}
function compareRows(){
  const cards=[...comparison].map(n=>{
    const q=byId.get(n),mark=s=>window.RecallSearch.highlight(s,query);
    return '<article class="compcard">'+meta(q)+'<h3 lang="en">'+mark(q.stem)+'</h3>'+(chinese?'<p class="translation">'+mark(q.zh)+'</p>':'')+
      wordGuide(q)+
      '<section><h4>'+L('平台选什么','Course key')+'</h4><p lang="en">'+safe(pickedText(q,'en'))+'</p>'+(chinese?'<p class="translation">'+safe(pickedText(q,'zh'))+'</p>':'')+'</section>'+
      '<section><h4>'+L('怎么记','Memory hook')+'</h4><p lang="en">'+safe(q.enHint)+'</p>'+(chinese?'<p class="translation">'+safe(q.memory)+'</p>':'')+'</section>'+
      '<details class="compwhy"><summary>'+L('看解析','Read explanation')+'</summary><p>'+safe(q.enWhy)+'</p>'+(chinese?'<p>'+safe(q.why)+'</p>':'')+(q.issue?'<p>'+safe(chinese?q.issue:q.enIssue)+'</p>':'')+'</details></article>';
  }).join('');
  return '<div class="compgrid">'+cards+'</div>';
}
function compareBar(){
  const selected=[...comparison].map(n=>'<button class="numchip" data-action="selectCompare" data-n="'+n+'" aria-label="'+L('移除第','Remove question ')+n+'">#'+pad(n)+' ×</button>').join('');
  return '<div class="comparebar"><div><b>'+L('同类题对照','Compare questions')+'</b><p>'+L('从结果中选 2–4 道，对照关键词、答案和口诀。','Select 2–4 results to compare their cues, keys and memory hooks.')+'</p></div><div class="actions">'+selected+'<button class="mini comparego" data-action="compare" '+(comparison.size<2?'disabled':'')+'>'+(comparing?L('收起对照','Close comparison'):L('查看对照','Compare'))+(comparison.size?' · '+comparison.size:'')+'</button></div></div>'+(comparing&&comparison.size>=2?compareRows():'');
}
function rowResults(list){
  const items=matching(list),size=15, pages=Math.max(1,Math.ceil(items.length/size));listPage=Math.max(0,Math.min(listPage,pages-1));
  const mark=s=>window.RecallSearch.highlight(s,query);
  const rows=items.slice(listPage*size,(listPage+1)*size).map(q=>'<div class="resultline"><button class="indexrow" data-action="jump" data-n="'+q.n+'"><span class="index-num">#'+pad(q.n)+'</span><span><b lang="en">'+mark(q.stem)+'</b><small>'+mark(chinese?q.zh:topicLabel(q.topic))+(q.issue?' · '+L('存疑','Flagged'):'')+'</small></span><span aria-hidden="true">↗</span></button><button class="comparepick '+(comparison.has(q.n)?'on':'')+'" aria-pressed="'+comparison.has(q.n)+'" data-action="selectCompare" data-n="'+q.n+'" aria-label="'+L('对照第','Compare question ')+q.n+'">'+(comparison.has(q.n)?'✓':'+')+' '+L('对照','Compare')+'</button></div>').join('');
  return compareBar()+'<div class="progresslabel" role="status">'+items.length+' '+L('道题','questions')+'</div><div class="listrows">'+(rows||'<p class="empty">'+L('没有找到匹配的题。','No matching questions.')+'</p>')+'</div><div class="cardnav"><button class="mini" data-action="listprev" '+(!listPage?'disabled':'')+'>'+ic('back')+L('上一页','Previous')+'</button><span class="pageno mono">'+(listPage+1)+' / '+pages+'</span><button class="mini" data-action="listnext" '+(listPage+1>=pages?'disabled':'')+'>'+L('下一页','Next')+ic('arrow')+'</button></div>';
}
function indexView(list){return '<div class="surface"><label class="searchbox">'+ic('search')+'<input id="search" type="search" aria-label="'+L('搜索题库','Search question bank')+'" value="'+safe(query)+'" placeholder="'+L('例如 WB、钩状效应、562 nm 或 #235','Try WB, hook effect, 562 nm or #235')+'"></label><div id="matches">'+rowResults(list)+'</div></div>'}
function work(){
  const list=ensureCard(), name=page==='study'?L('关键词速记卡','Keyword recall cards'):L('题库搜索','Search the question bank');
  const sub=[label[scope](),topic?topicLabel(topic):null,list.length+' '+L('题','questions')].filter(Boolean).join(' · ');
  return '<div class="layout" id="workspace"><button class="mobilefilter" data-action="filters" aria-expanded="'+filterOpen+'" aria-controls="filters">'+ic('filter')+L('筛选范围与专题','Collections & topics')+'</button>'+sidebar()+'<section class="content"><div class="viewhead"><div><h2>'+name+'</h2><p>'+safe(sub)+'</p></div>'+'<div class="setrow">'+((scope!=='all'||topic)&&list.length?selectionControls(list):'')+(page==='study'&&list.length>1?'<button class="sel" data-action="random">'+ic('refresh')+L('随机一题','Random card')+'</button>':'')+'</div></div>'+(page==='study'?study(list):indexView(list))+'</section></div>';
}
function shuffle(a){const v=[...a];for(let i=v.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[v[i],v[j]]=[v[j],v[i]]}return v}
function drawTest(pool=bank.filter(q=>!q.issue)){
  const size=Math.min(quickLimit,pool.length),take=[];
  const groups=shuffle(Object.keys(topics)).map(t=>shuffle(pool.filter(q=>q.topic===t))).filter(g=>g.length);
  const multiTarget=Math.min(Math.round(size/5),pool.filter(q=>isMultiple(q.n)).length);
  // Cover each topic before filling the remaining places. Prefer a mix of item types.
  let multi=0;
  while(take.length<size){
    for(const g of groups){
      if(!g.length||take.length===size)continue;
      const wantMulti=multi<multiTarget;
      let at=g.findIndex(q=>isMultiple(q.n)===wantMulti);
      if(at<0)at=0;
      const [q]=g.splice(at,1);
      take.push(q.n);
      if(isMultiple(q.n))multi++;
    }
  }
  return shuffle(take);
}
const countDone=r=>r.ids.filter(n=>r.answers[n]).length;
const misses=r=>r.ids.filter(n=>r.answers[n]!==byId.get(n).key);
const scoreLabel=r=>(r.ids.length-misses(r).length)+' / '+r.ids.length;
// Keep 319/320 distinct from a perfect score.
const percent=(ok,total)=>Math.round(1000*ok/total)/10+'%';
const testTopic=t=>t==='Western blot'?'Western blot (WB)':t?topicLabel(t):L('全部专题','All topics');
const lengthLabel=r=>r.kind==='full'?L('全测','Full test'):r.kind==='quick'?L('抽测','Quick test'):L('筛选练习','Custom set');
function testTitle(r){
  const name=r.kind==='selection'?[r.topic?testTopic(r.topic):'',r.scope?label[r.scope]():L('筛选练习','Custom set')].filter(Boolean).join(' · '):testTopic(r.topic);
  return [name,r.type==='all'?'':typeLabel(r.type),r.kind==='selection'?'':lengthLabel(r),r.retry?L('错题重练','Retry missed'):''].filter(Boolean).join(' · ');
}
function selectionSpec(list){
  if(scope==='normal'||(topic&&scope==='all'))return {kind:'quick',topic,type:testType};
  return {kind:'selection',topic,scope,type:testType,poolIds:list.filter(q=>matchesType(q,testType)).map(q=>q.n)};
}
function selectionControls(list){
  const spec=selectionSpec(list),draft=drafts.get(testKey(spec));
  const size=Math.min(quickLimit,spec.kind==='quick'?normalPool(topic,testType).length:spec.poolIds.length);
  const caption=draft?L('继续检测','Resume')+' '+countDone(draft)+'/'+draft.ids.length:
    size?(spec.kind==='quick'?L('抽测常规题','Quick test'):L('测这组题','Test this set'))+' · '+size:L('无对应题目','No matches');
  const options=types.map(t=>'<option value="'+t+'"'+(testType===t?' selected':'')+'>'+typeOption(t)+'</option>').join('');
  return '<div class="selection-controls"><label class="select-type"><select id="selection-type" aria-label="'+L('检测题型','Test question type')+'">'+options+'</select></label>'+
    '<button class="sel" data-action="testSelection"'+(!size&&!draft?' disabled':'')+'>'+ic('bolt')+caption+'</button></div>';
}
function setTestView(view='hub',key='',replace=false){
  page='test';filterOpen=false;shareText='';
  run=view==='exam'?drafts.get(key)||null:null;
  last=view==='report'?reports.get(key)||null:null;
  testType=run?.type||last?.type||testType;
  try{
    const method=replace||(view==='hub'&&linkedType())?'replaceState':'pushState';
    history[method]({view,key},'',testHash(testType));
  }catch{}
  save();render();window.scrollTo(0,0);
}
function restoreView(){
  syncOtherTabs();
  const state=history.state;
  const filter=linkedType();
  page=filter?'test':'study';
  if(filter)testType=filter;
  run=page==='test'&&state?.view==='exam'?drafts.get(state.key)||null:null;
  last=page==='test'&&state?.view==='report'?reports.get(state.key)||null:null;
  if(run&&run.type!==testType)run=null;
  if(last&&last.type!==testType)last=null;
  shareText='';render();
}
function startSet(spec,redoIds=null){
  const {topic='',kind,scope='',poolIds,type='all'}=spec;
  const key=testKey(spec);
  if(!drafts.has(key)){
    let ids;
    if(redoIds)ids=shuffle(redoIds);
    else if(kind==='full')ids=shuffle(poolFor(topic,type).map(q=>q.n));
    else if(kind==='quick')ids=drawTest(normalPool(topic,type));
    else ids=drawTest(validIds(poolIds||spec.ids).map(n=>byId.get(n)).filter(q=>matchesType(q,type)));
    if(!ids.length)return;
    drafts.set(key,{topic,kind,scope,type,poolIds,ids,answers:{},pos:0,retry:!!spec.retry,round:spec.retry?spec.round:Date.now()});
  }
  setTestView('exam',key);
}
function setButton(t,kind,count){
  const spec={topic:t,kind,type:testType},draft=drafts.get(testKey(spec));
  const title=kind==='quick'?L('抽测 '+count+' 题','Quick · '+count):L('全测 '+count+' 题','Full · '+count);
  const resume=kind==='quick'?L('继续抽测','Resume quick'):L('继续全测','Resume full');
  const progress=draft?countDone(draft)+'/'+draft.ids.length:'';
  const caption=draft?resume+'<span>'+progress+'</span>':title;
  const accessible=testTopic(t)+' · '+typeLabel(testType)+' · '+title+(draft?' · '+resume+' '+progress:'');
  return '<button class="set-start '+kind+(draft?' has-draft':'')+'" data-action="startSet" data-kind="'+kind+'" data-val="'+safe(t)+'" aria-label="'+safe(accessible)+'">'+caption+'</button>';
}
function historyLink(r){
  const key=testKey(r),name=(r.kind==='selection'?testTitle(r):lengthLabel(r)+(r.retry?L('错题',' · retry'):''));
  return '<button class="history-link" data-action="openReport" data-val="'+safe(key)+'">'+safe(name)+' '+scoreLabel(r)+' · '+L('看报告','Report')+'</button>';
}
function typePicker(){
  const cells=types.map(t=>{
    const count=poolFor('',t).length;
    return '<button type="button" data-action="testType" data-val="'+t+'" aria-pressed="'+(t===testType)+'">'+typeOption(t)+'<span class="type-count">'+count+'</span></button>';
  });
  return '<div class="type-picker" role="group" aria-label="'+L('检测题型','Test question type')+'">'+cells.join('')+'</div>';
}
function topicCard(t,i){
  const pool=poolFor(t,testType),all=pool.length,standard=pool.filter(q=>!q.issue).length;
  const suffix=testType==='all'?'':' · '+typeLabel(testType);
  const title=t?testTopic(t):L('全部专题一起测','All topics together')+suffix;
  const head=t?'<span class="topic-index mono" style="--accent:'+topics[t][1]+'">'+String(i+1).padStart(2,'0')+'</span>':'<span class="mix-icon">'+ic('bolt')+'</span>';
  if(!all){
    const message=testType==='multiple'?L('本专题没有多选题','No multi-select questions'):L('本专题没有单选题','No single-answer questions');
    return '<article class="test-set no-type" data-topic="'+safe(t)+'"><div class="set-info"><h2>'+head+safe(title)+'</h2><p>'+message+'</p></div></article>';
  }
  const topicCount=t?0:new Set(pool.map(q=>q.topic)).size;
  const counts=(t?'':L(topicCount+' 个专题 · ',topicCount+' topics · '))+L(standard+' 道常规题 · '+(all-standard)+' 道存疑题',standard+' standard · '+(all-standard)+' flagged');
  const results=[];
  for(const kind of ['quick','full']){
    const original=reports.get(testKey({topic:t,kind,type:testType}));
    if(original)results.push(historyLink(original));
    for(const [retryKey,retry] of drafts){
      if(!retry.retry||retry.type!==testType||retry.kind!==kind||retry.topic!==t)continue;
      const older=original&&original.round!==retry.round;
      const caption=older?L(' · 继续上轮错题 ',' · Earlier retry '):L(' · 继续错题 ',' · Resume retry ');
      results.push('<button class="history-link" data-action="resume" data-val="'+safe(retryKey)+'">'+lengthLabel(retry)+caption+countDone(retry)+'/'+retry.ids.length+'</button>');
    }
  }
  return '<article class="test-set'+(t?'':' mixed-set')+'" data-topic="'+safe(t)+'">'+
    '<div class="set-info"><h2>'+head+safe(title)+'</h2><p>'+counts+'</p></div>'+
    '<div class="set-buttons">'+setButton(t,'quick',Math.min(quickLimit,standard))+setButton(t,'full',all)+'</div>'+
    (results.length?'<div class="set-history">'+results.join('')+'</div>':'')+'</article>';
}
function testHub(){
  const other=[];
  for(const [key,r] of drafts)if(r.kind==='selection'&&r.type===testType){
    other.push('<button class="history-link" data-action="resume" data-val="'+safe(key)+'">'+safe(testTitle(r))+' · '+L('继续 ','Resume ')+countDone(r)+'/'+r.ids.length+'</button>');
  }
  for(const r of reports.values())if(r.kind==='selection'&&r.type===testType)other.push(historyLink(r));
  return '<main id="workspace" class="wrap test-hub">'+
    '<div class="hub-intro"><div class="eyebrow">SELF-TEST</div><h1>'+L('按专题检测','Test by topic')+'</h1>'+
    '<p>'+L('抽测只出常规题，最多 20 题。全测包含标注的存疑题。两种检测都按平台答案计分。','Quick tests use up to 20 standard questions. Full tests include flagged questions. Both use the course answer key.')+'</p></div>'+
    typePicker()+
    (other.length?'<details class="custom-sets"><summary>'+L('筛选练习与记录','Custom sets and results')+' · '+other.length+'</summary><div class="set-history">'+other.join('')+'</div></details>':'')+
    '<div class="test-grid">'+topicNames.map(topicCard).join('')+topicCard('',topicNames.length)+'</div>'+
    '<p class="hub-note">'+ic('check')+L('每种题型和专题都单独保存进度，可随时切换、继续作答。','Progress is saved separately for each question type and topic.')+'</p></main>';
}
function testHeading(r,caption){
  return '<div class="viewhead test-heading"><div><div class="eyebrow">'+caption+'</div><h1>'+safe(testTitle(r))+'</h1></div>'+
    '<button class="plain" data-action="testHub">'+ic('list')+L('返回选专题','Choose a topic')+'</button></div>';
}
function answerGrid(){
  return run.ids.map((n,i)=>{
    const done=!!run.answers[n],label=L('第 '+(i+1)+' 题','Question '+(i+1))+' · '+(done?L('已答','Answered'):L('未答','Unanswered'));
    return '<button class="grid-position'+(done?' filled':'')+'" data-action="goQuestion" data-n="'+i+'" aria-label="'+label+'"'+(i===run.pos?' aria-current="step"':'')+'>'+(i+1)+'</button>';
  }).join('');
}
function testPage(){
  if(!run)return last?report():testHub();
  const q=byId.get(run.ids[run.pos]),done=countDone(run),total=run.ids.length;
  const finished=done===total,atEnd=run.pos===total-1;
  return '<main id="workspace" class="wrap screen exam">'+testHeading(run,'SELF-TEST')+
    '<details class="answer-sheet"><summary><b>'+L('答题卡','Answer sheet')+'</b><span>'+L('已答 ','Answered ')+done+' / '+total+'</span></summary>'+
    '<div class="sheet-toolbar"><span>'+L('点题号跳转，绿色表示已答。','Select a number to jump. Green means answered.')+'</span>'+
    (!finished?'<button class="mini" data-action="firstBlank">'+L('跳到首道未答题','First unanswered')+'</button>':'')+'</div>'+
    '<div class="answer-grid"></div></details>'+
    '<div class="testmeter"><i style="width:'+done/total*100+'%"></i></div>'+
    '<article class="card">'+body(q,run.answers[q.n]||'',false,true)+
    '<div class="cardfoot"><button class="plain" data-action="testprev" '+(run.pos===0?'disabled':'')+'>'+L('上一题','Previous')+'</button>'+
    '<span class="pageno mono">'+(run.pos+1)+' / '+total+'</span>'+
    (!atEnd?'<button class="primary" data-action="testnext">'+L('下一题','Next')+'</button>':'')+
    (atEnd||finished?'<button class="primary submit-set" data-action="finish">'+L('交卷看报告','Submit')+'</button>':'')+
    '</div></article></main>';
}
function goQuestion(pos){
  if(!run||!Number.isInteger(pos)||pos<0||pos>=run.ids.length)return;
  run.pos=pos;save();render();window.scrollTo(0,0);
}
function report(){
  const ids=last.ids,miss=misses(last),correct=ids.length-miss.length;
  const stats=topicNames.map(t=>{
    const pool=ids.filter(n=>byId.get(n).topic===t);
    return {t,count:pool.length,ok:pool.filter(n=>last.answers[n]===byId.get(n).key).length};
  }).filter(s=>s.count).sort((a,b)=>a.ok/a.count-b.ok/b.count);
  const breakdown=['single','multiple'].map(type=>{
    const questions=ids.filter(n=>matchesType(byId.get(n),type));
    const ok=questions.filter(n=>last.answers[n]===byId.get(n).key).length;
    return {type,ok,total:questions.length};
  }).filter(s=>s.total);
  const byType=breakdown.length<2?'':'<div class="result-types">'+breakdown.map(s=>
    '<div><span>'+typeLabel(s.type)+'</span><b>'+s.ok+' / '+s.total+'</b><strong>'+percent(s.ok,s.total)+'</strong></div>'
  ).join('')+'</div>';
  const grading=breakdown.some(s=>s.type==='multiple')
    ?L('按平台答案计分，多选题需要全部选对。','Scored with the course key. Multi-select answers must match exactly.')
    :L('按平台答案计分，每题只选一项。','Scored with the course key. Choose one answer per question.');
  const summaries=miss.map(n=>{
    const q=byId.get(n);
    const caveat=q.issue?'<div class="issue"><h3>'+L('存疑题 · 题库口径','Flagged question · Course key')+'</h3><p>'+safe(q.enIssue)+(chinese?'</p><p>'+safe(q.issue):'')+'</p></div>':'';
    return '<details class="reportrow"><summary>Q. '+pad(n)+' · '+safe(q.stem)+(q.issue?' <span class="tag warn">'+L('存疑题','Flagged')+'</span>':'')+'</summary>'+
      (chinese?'<p>'+safe(q.zh)+'</p>':'')+'<p>'+L('你的答案','Your choice')+' '+safe(last.answers[n])+' · '+L('平台答案','Course key')+' '+safe(fmtKey(q))+'</p>'+
      wordGuide(q)+'<p><b>'+safe(q.enHint)+'</b>'+(chinese?' · '+safe(q.memory):'')+'</p><p>'+safe(q.enWhy)+(chinese?'<br>'+safe(q.why):'')+'</p>'+caveat+'</details>';
  }).join('');
  const original={...last,retry:false};
  const again=drafts.has(testKey(original))?L('继续检测','Resume test'):last.kind==='selection'?L('再测这组题','Retake this set'):last.topic?L('再测本专题','Retake topic'):L('再测全部专题','Retake all topics');
  const retrying=drafts.has(testKey({...last,retry:true}));
  return '<main id="workspace" class="wrap screen report">'+testHeading(last,'RECALL REPORT')+
    '<div class="surface"><div class="scorebox"><strong>'+percent(correct,ids.length)+'</strong><div><b>'+correct+' / '+ids.length+' '+L('题答对','correct')+'</b>'+
    '<p>'+grading+'</p></div></div>'+byType+
    '<div class="actions"><button class="primary" data-action="newtest">'+ic('bolt')+again+'</button>'+
    (miss.length?'<button class="plain" data-action="retry">'+ic('refresh')+(retrying?L('继续练错题','Resume retry'):L('只重练错题','Retry missed'))+'</button>':'')+
    '</div><h3 class="subheading">'+L('专题表现','By topic')+'</h3>'+
    stats.map(s=>'<div class="topicresult"><span>'+safe(testTopic(s.t))+'</span><b class="mono">'+s.ok+' / '+s.count+'</b><b class="rate mono">'+percent(s.ok,s.count)+'</b></div>').join('')+
    '<h3 class="subheading">'+L('错题回看','Missed questions')+' · '+miss.length+'</h3>'+
    (summaries||'<p>'+L('本次所有题目均已答对。','You answered every question correctly.')+'</p>')+'</div></main>';
}
function render(){
  if(page!=='test'){
    run=null;last=null;
    if(linkedType())try{history.replaceState(null,'',location.pathname+location.search)}catch{}
  }
  document.documentElement.lang=chinese?'zh-CN':'en';document.title=L('免疫速记 · 免疫学复习手册','Immuno Recall · Immunology study guide');
  app.innerHTML=header()+(page==='test'?testPage():'<main class="wrap">'+hero()+work()+'</main>')+'<footer class="footer"><div class="wrap footin"><b>IMMUNO RECALL</b><span>'+L('学习记录仅保存在本设备','Study progress is saved on this device')+'</span></div></footer>'+(shareText?'<div class="wrap surface"><label>'+L('复制网址即可分享','Copy this link to share')+' <input id="shareurl" readonly value="'+safe(shareText)+'"></label></div>':'');
}
function choose(prev,l,n){if(!isMultiple(n))return l;const set=new Set(prev);if(set.has(l))set.delete(l);else set.add(l);return [...set].sort().join('')}
function complete(){
  const missing=run.ids.findIndex(n=>!run.answers[n]);
  if(missing!==-1){
    goQuestion(missing);
    notice(L('还有未作答的题，已跳到第一道。','Moved to the first unanswered question.'));
    return;
  }
  const key=testKey(run);
  if(run.retry){
    // Keep the most recent retry report separate from the original grade.
    for(const [previous,r] of reports){
      if(r.retry&&r.kind===run.kind&&r.type===run.type&&r.topic===run.topic&&r.scope===run.scope)reports.delete(previous);
    }
  }
  drafts.delete(key);reports.set(key,run);
  for(const n of misses(run)){weak.add(n);mastered.delete(n)}
  setTestView('report',key,true);
}
async function share(){
  const url=new URL(location.href);url.search='';url.hash=page==='test'?testHash(testType):'';if(!/^https?:$/.test(url.protocol))return notice(L('把这份 HTML 文件作为附件转发，对方用浏览器打开即可。','Send this HTML file as an attachment. The recipient can open it in a browser.'));
  try{await navigator.clipboard.writeText(url.href);notice(L('复习网址已复制','Study link copied'))}catch{shareText=url.href;render();const input=document.getElementById('shareurl');input.focus();input.select()}
}
app.addEventListener('input',e=>{if(e.target.id==='search'){query=e.target.value;listPage=0;document.getElementById('matches').innerHTML=rowResults(filtered())}});
app.addEventListener('change',e=>{
  if(e.target.id!=='selection-type'||!types.includes(e.target.value))return;
  testType=e.target.value;render();
  document.getElementById('selection-type')?.focus({preventScroll:true});
});
// A closed sheet does not need 320 extra buttons on every answer.
app.addEventListener('toggle',e=>{
  const sheet=e.target;
  if(!run||!sheet.isConnected||!sheet.open||!sheet.matches('.answer-sheet'))return;
  const grid=sheet.querySelector('.answer-grid');
  grid.innerHTML=answerGrid();
  const active=grid.querySelector('[aria-current]');
  if(active)grid.scrollTop=active.offsetTop-(grid.clientHeight-active.clientHeight)/2;
},true);
app.addEventListener('click',e=>{
  const b=e.target.closest('button[data-action]');if(!b||b.disabled)return;
  syncOtherTabs();
  const a=b.dataset.action,v=b.dataset.val,n=Number(b.dataset.n),list=filtered();
  if(a==='share'){share();return}
  if(a==='studyMode'){guided=v==='guide';resetCard();save();render();return}
  if(a==='language'){chinese=!chinese;flashStatus='';save();render();return}
  if(a==='home'){page='study';filterOpen=false;render();window.scrollTo(0,0);return}
  if(a==='testHub'||a==='testLaunch'||(a==='nav'&&b.dataset.to==='test')){setTestView();return}
  if(a==='nav'){page=b.dataset.to;filterOpen=false;render();if(page==='bank')focusArea();else window.scrollTo(0,0);return}
  if(a==='testType'){
    if(!types.includes(v)||v===testType)return;
    testType=v;setTestView('hub','',true);
    app.querySelector('[data-action="testType"][aria-pressed="true"]')?.focus({preventScroll:true});
    return;
  }
  if(a==='startSet'){startSet({topic:v,kind:b.dataset.kind,type:testType});return}
  if(a==='testSelection'){startSet(selectionSpec(list));return}
  if(a==='resume'){setTestView('exam',v);return}
  if(a==='openReport'){setTestView('report',v);return}
  if(a==='newtest'){startSet({...last,retry:false});return}
  if(a==='retry'){startSet({...last,retry:true},misses(last));return}
  if(a==='goQuestion'){goQuestion(n);return}
  if(a==='firstBlank'){goQuestion(run.ids.findIndex(id=>!run.answers[id]));return}
  if(a==='choice'){if(page==='test'&&run){const id=run.ids[run.pos];run.answers[id]=choose(run.answers[id]||'',v,id);save()}else if(page==='study'&&!guided&&!revealed){picked=choose(picked,v,current)}render();return}
  if(a==='testprev'||a==='testnext'){goQuestion(run.pos+(a==='testprev'?-1:1));return}
  if(a==='finish'){complete();return}
  if(a==='jump'){jump(n);return}
  if(a==='searchCue'){query=byId.get(current).cue;page='bank';topic='';scope='all';listPage=0;render();focusArea();return}
  if(a==='selectCompare'){
    if(comparison.has(n))comparison.delete(n);
    else if(comparison.size<4)comparison.add(n);
    else{notice(L('最多选 4 道题，可以先移除一题。','Compare up to four. Remove a question first.'));return}
    if(comparison.size<2)comparing=false;
    document.getElementById('matches').innerHTML=rowResults(filtered());return;
  }
  if(a==='compare'){comparing=!comparing;document.getElementById('matches').innerHTML=rowResults(filtered());if(comparing)document.querySelector('.comparebar')?.scrollIntoView({block:'start'});return}
  if(a==='filters'){filterOpen=!filterOpen;render();return}
  if(a==='scope'||a==='topic'||a==='clear'){if(a==='scope')scope=v;if(a==='topic')topic=topic===v?'':v;if(a==='clear'){scope='all';topic='';query=''}listPage=0;resetCard();filterOpen=false;ensureCard();save();render();return}
  if(a==='reveal'){revealed=!revealed;flashStatus='';if(revealed&&picked){const ok=picked===byId.get(current).key;flashStatus=ok?L('答对了','Correct'):L('再巩固','Review this');if(!ok){weak.add(current);mastered.delete(current);if(scope==='mastered')scope='weak';save()}}render();return}
  if(a==='weak'||a==='master'){const target=a==='weak'?weak:mastered,other=a==='weak'?mastered:weak;if(target.has(current))target.delete(current);else{target.add(current);other.delete(current)}save();render();return}
  if(a==='prev'||a==='next'){const i=list.findIndex(q=>q.n===current)+(a==='next'?1:-1);if(list[i])jump(list[i].n);return}
  if(a==='random'){const pool=list.filter(q=>q.n!==current);if(pool.length)jump(pool[Math.floor(Math.random()*pool.length)].n);return}
  if(a==='listnext'||a==='listprev'){listPage+=a==='listnext'?1:-1;render();focusArea()}
});
window.addEventListener('popstate',restoreView);
window.addEventListener('storage',e=>{
  if(e.key===kStore&&syncOtherTabs()&&page==='test'&&!run&&!last)render();
});
restoreView();
