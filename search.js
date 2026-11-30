(() => {
  'use strict';

  const greek = { 'α':'alpha', 'β':'beta', 'γ':'gamma', 'δ':'delta', 'λ':'lambda', 'μ':'mu', 'κ':'kappa' };
  const asciiLetter = /[a-z]/;
  const asciiWord = /[a-z0-9]/;
  const han = /\p{Script=Han}/u;
  const word = /[\p{L}\p{N}]/u;
  const fields = new WeakMap();
  const vocabulary = new WeakMap();
  const stop = new Set(('a an and are as at be by can commonly do does during for from how in include includes is it its made main mainly measured method methods of on only or other should some stands than that the their these this to used uses using usually what where which with ares means typical test tests assay assays sample samples following result results').split(' '));
  const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

  function fold(char) {
    let out = '';
    for (const c of char.normalize('NFKC').toLowerCase()) out += greek[c] || (word.test(c) ? c : ' ');
    return out;
  }
  function normalized(text) {
    return Array.from(String(text ?? ''), fold).join('').replace(/ +/g,' ').trim();
  }

  // Keep related but distinct concepts separate: a Ct is a qPCR measurement,
  // a detection limit is different from a quantitation limit, and ABO antigens
  // occur on red cells but do not mean the same thing as red cells.
  const concepts = [
    ['western blot','western blotting','westernblot','wb','immunoblot','immunoblotting','蛋白免疫印迹','蛋白质免疫印迹','蛋白质印迹','蛋白印迹','免疫印迹'],
    ['bca','bicinchoninic acid','二喹啉甲酸','二喹啉甲酸法'],
    ['elisa','enzyme linked immunosorbent assay','酶联免疫吸附测定','酶联免疫吸附试验','酶联免疫吸附实验','酶联免疫'],
    ['鲎试剂','鲎试验','鲎试剂法','amoebocyte lysate','amebocyte lysate','tal','lal'],
    ['endotoxin','endotoxins','内毒素'], ['pyrogen','pyrogens','热原','致热物质'],
    ['qPCR','real time PCR','real time quantitative PCR','quantitative PCR','quantitative polymerase chain reaction','实时定量PCR','实时荧光定量PCR','定量PCR'],
    ['Ct','Cq','cycle threshold','threshold cycle','quantification cycle','阈值循环数','阈值循环','循环阈值'],
    ['hook','hook effect','high dose hook effect','钩状效应','钩状','高剂量钩状效应'],
    ['LOD','limit of detection','detection limit','检出限','检测限','检出下限'],
    ['LOQ','limit of quantification','limit of quantitation','quantification limit','定量限'],
    ['LLOQ','lower limit of quantification','lower limit of quantitation','定量下限'],
    ['ABO','ABO blood group','ABO血型','ABO血型系统'],
    ['RBC','RBCs','red blood cell','red blood cells','red cell','red cells','erythrocyte','erythrocytes','红细胞'],
    ['CAR T','CART','CAR T cells','CAR T cell','嵌合抗原受体T细胞','嵌合抗原受体T细胞治疗'],
    ['wavelength','wavelengths','波长'], ['absorbance','吸光度','吸光值','光密度'],
    ['fluorescence','fluorescent','荧光'], ['chemiluminescence','chemiluminescent','化学发光'],
    ['transfer','blot transfer','protein transfer','转膜','转印'], ['blocking','封闭'],
    ['antibody','antibodies','抗体'], ['antigen','antigens','抗原'],
    ['sensitivity','灵敏度','敏感度'], ['labeled sensitivity','labelled sensitivity','标示灵敏度'],
    ['spike recovery','加标回收率','加标回收'], ['standard curve','标准曲线','标曲'],
    ['positive control','阳性对照'], ['negative control','阴性对照'],
    ['sandwich','夹心','夹心法'], ['competitive','竞争型','竞争法'],
    ['lateral flow','侧向层析','侧向流'], ['gel clot','凝胶法','凝胶终点法'],
    ['chromogenic','显色法','显色'], ['turbidimetric','浊度法','比浊法'],
    ['MVD','maximum valid dilution','最大有效稀释倍数'], ['BSA','bovine serum albumin','牛血清白蛋白'],
    ['HRP','horseradish peroxidase','辣根过氧化物酶'], ['TMB','四甲基联苯胺'],
    ['SDS PAGE','聚丙烯酰胺凝胶电泳'], ['PVDF','聚偏二氟乙烯'], ['nitrocellulose','硝酸纤维素'],
    ['T cell','T cells','T lymphocytes','T淋巴细胞','T细胞'], ['B cell','B cells','B lymphocytes','B淋巴细胞','B细胞'],
    ['IL 6','IL6','interleukin 6','白细胞介素6','白介素6'], ['beta glucan','beta glucans','betaglucan','beta葡聚糖','beta 葡聚糖'],
    ['IFN gamma','IFNgamma','interferon gamma','干扰素gamma','干扰素 gamma'],
    ['TNF alpha','TNFalpha','tumor necrosis factor alpha','肿瘤坏死因子alpha','肿瘤坏死因子 alpha']
  ].map(group => [...new Set(group.map(normalized))]);
  const aliases = new Map(concepts.flatMap(group => group.map(term => [term,group])));
  const ordered = [...aliases.keys()].sort((a,b) => b.length-a.length);
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh',{granularity:'word'}) : null;
  const topicEnglish = {
    'BCA 与蛋白定量':'BCA and protein quantification',
    '内毒素与热原':'endotoxins and pyrogens',
    '细胞免疫与治疗':'cellular immunity and cell therapy',
    '血型与试纸':'blood groups and rapid tests',
    '实验与质控':'lab methods and quality control'
  };

  function boundary(text, term, i) {
    const before = text[i-1] || '', after = text[i+term.length] || '';
    if (/^\d+$/.test(term)) return !/\d/.test(before) && !/\d/.test(after);
    return !(asciiLetter.test(term[0]) && asciiWord.test(before)) &&
      !(asciiWord.test(term.at(-1)) && asciiWord.test(after));
  }
  function positions(text, term, all = false) {
    const hits = [];
    for (let i = text.indexOf(term); i !== -1; i = text.indexOf(term,i+term.length)) {
      if (boundary(text,term,i)) {
        hits.push(i);
        if (!all) break;
      }
    }
    return hits;
  }
  function queryParts(query) {
    const whole = normalized(query);
    const parts = [];
    function add(raw) {
      if (!raw || stop.has(raw)) return;
      const alternatives = aliases.get(raw) || [raw];
      if (!parts.some(part => part.alternatives === alternatives || part.raw === raw)) parts.push({raw,alternatives});
    }
    let i = 0;
    while (i < whole.length) {
      if (whole[i] === ' ') { i++; continue; }
      const alias = ordered.find(t => whole.startsWith(t,i) && boundary(whole,t,i));
      if (alias) { add(alias); i += alias.length; continue; }
      // Split unlisted Chinese compounds into words, while preserving known
      // aliases embedded later in the same phrase (e.g. 检测波长).
      if (han.test(whole[i])) {
        let end = i+1;
        while (end < whole.length && han.test(whole[end]) && !ordered.some(t=>whole.startsWith(t,end))) end++;
        const span = whole.slice(i,end);
        if (segmenter) for (const unit of segmenter.segment(span)) add(unit.segment);
        else add(span);
        i = end;
      } else {
        const token = whole.slice(i).match(/^[a-z][a-z0-9]*|^\d+|^[^\s]/u)[0];
        add(token);
        i += token.length;
      }
    }
    if (!parts.length && whole) parts.push({raw:whole,alternatives:[whole]});
    return {whole,parts};
  }

  function record(q) {
    if (fields.has(q)) return fields.get(q);
    const right = [],other = [];
    for (const [i,en] of (q.options || []).entries()) {
      const group = (q.key || '').includes('ABCD'[i]) ? right : other;
      group.push(en,(q.opts || [])[i] || '');
    }
    const groups = [
      [13,[q.cue,...(q.spot?.clues||[]),...(q.spot?.clueCN||[])]], [12,[q.stem,q.zh]], [8,[q.memory,q.enHint,...(q.spot?.targets||[]).flatMap(t=>[t.word,t.cn])]],
      [7,right], [5,[q.why,q.enWhy]], [3,[q.issue,q.enIssue]],
      [2,[q.topic,topicEnglish[q.topic]]], [1,other]
    ].map(([weight,values])=>({weight,values:values.filter(Boolean).map(normalized)}));
    // "562 nm" names a wavelength in an absorbance readout, but nm also
    // measures particle size. Require optical context before adding this hint.
    const core=[q.stem,q.zh,...right,q.enWhy,q.why].join(' ');
    if (/\d\s*nm\b/i.test(core) && /absorbance|光度|光密度|荧光|fluorescen|波长/i.test(core))
      groups.push({weight:4,values:['wavelength','波长']});
    fields.set(q,groups);
    return groups;
  }
  function relevance(groups,part) {
    let best = 0;
    for (const {weight,values} of groups) {
      if (weight * 1.18 <= best) continue;
      for (const alias of part.alternatives) {
        if (values.some(v=>positions(v,alias).length)) best=Math.max(best,weight*(alias===part.raw?1.18:1));
      }
    }
    return best;
  }
  function parseNumber(query) {
    return String(query).normalize('NFKC').trim().match(/^(?:#\s*|q\s*[.#]?\s*|第\s*)(\d+)\s*(?:题)?$/i);
  }
  function match(items, query = '') {
    if (!String(query).trim()) return items.slice();
    const id = parseNumber(query);
    if (id) return items.filter(q=>q.n===Number(id[1]));
    const {whole,parts} = queryParts(query);
    if (!parts.length) return [];
    const numeric = /^\d+$/.test(whole) ? Number(whole) : -1;
    const ranked = [];
    for (const q of items) {
      if (q.n===numeric) { ranked.push({q,score:10000}); continue; }
      const groups=record(q);
      const scores=parts.map(part=>relevance(groups,part));
      if (scores.some(s=>s===0)) continue;
      const phrase = parts.length>1 && groups.slice(0,2).some(g=>g.values.some(v=>positions(v,whole).length));
      ranked.push({q,score:scores.reduce((a,b)=>a+b,0)+Math.min(...scores)+(phrase?10:0)});
    }
    return ranked.sort((a,b)=>b.score-a.score||a.q.n-b.q.n).map(row=>row.q);
  }

  function highlight(text, query = '') {
    const source=String(text ?? '');
    if (!String(query).trim() || parseNumber(query)) return escape(source);
    const {whole,parts} = queryParts(query);
    const terms = new Set([whole,...parts.flatMap(p=>p.alternatives)].filter(Boolean));
    if (!terms.size) return escape(source);
    let flat='',offset=0;
    const starts=[],ends=[];
    for (const character of source) {
      for (const c of fold(character)) {
        if (c===' ' && flat.endsWith(' ')) { ends[ends.length-1]=offset+character.length; continue; }
        flat+=c;
        for (let j=0;j<c.length;j++) { starts.push(offset); ends.push(offset+character.length); }
      }
      offset+=character.length;
    }
    const ranges=[];
    for (const term of terms)
      for (const i of positions(flat,term,true)) ranges.push([starts[i],ends[i+term.length-1]]);
    ranges.sort((a,b)=>a[0]-b[0]||b[1]-a[1]);
    const merged=[];
    for (const range of ranges) {
      const last=merged.at(-1);
      if (last && range[0]<last[1]) last[1]=Math.max(last[1],range[1]);
      else merged.push(range);
    }
    const result=[]; let pos=0;
    for (const [start,end] of merged) {
      result.push(escape(source.slice(pos,start)),'<mark>',escape(source.slice(start,end)),'</mark>');
      pos=end;
    }
    return result.join('')+escape(source.slice(pos));
  }

  function features(q) {
    if (vocabulary.has(q)) return vocabulary.get(q);
    const out=new Map();
    const add=(token,weight)=>out.set(token,Math.max(weight,out.get(token)||0));
    function collect(s,weight) {
      const value=normalized(s);
      const words=value.match(/[a-z]+[0-9]*|\d+/g)||[];
      for (const token of words)
        if (!stop.has(token) && (token.length>2 || aliases.has(token))) add(token,weight);
      for (const group of concepts)
        if (group.some(alias=>positions(value,alias).length)) add('@'+group[0],weight);
    }
    collect(q.cue,3); collect(q.stem,2); collect(q.zh,2);
    for (const l of q.key || '') collect((q.options||[])['ABCD'.indexOf(l)],1);
    vocabulary.set(q,out);
    return out;
  }
  function related(q,items) {
    const source=features(q);
    const pool=items.filter(candidate=>candidate.n!==q.n);
    if (!pool.length || !source.size) return [];
    const counts=new Map();
    for (const candidate of pool)
      for (const key of features(candidate).keys()) counts.set(key,1+(counts.get(key)||0));
    const ranked=[];
    for (const candidate of pool) {
      const other=features(candidate);
      let score=0, shared=0, specific=false;
      for (const [term,weight] of source) {
        if (!other.has(term)) continue;
        const frequency=counts.get(term);
        const rarity=Math.log(1+pool.length/(frequency+1));
        const contribution=rarity*Math.min(weight,other.get(term));
        score+=contribution;
        shared++;
        if (rarity>1.6 || (pool.length<8 && weight>=2 && other.get(term)>=2)) specific=true;
      }
      if (!specific || score<2 || (shared<2 && q.topic!==candidate.topic)) continue;
      if (q.topic && candidate.topic===q.topic) score*=1.18;
      ranked.push({q:candidate,score});
    }
    ranked.sort((a,b)=>b.score-a.score||a.q.n-b.q.n);
    const seen=new Set([normalized(q.stem)]);
    return ranked.filter(row=>{
      const stem=normalized(row.q.stem);
      if (row.score<ranked[0].score*0.27 || seen.has(stem)) return false;
      seen.add(stem);return true;
    }).slice(0,5).map(row=>row.q);
  }

  window.RecallSearch = {match,highlight,related};
})();
