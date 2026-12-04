/* 纯离线渲染。所有科学数字与 SVG 坐标均由 Python 预先算好，浏览器不做任何计算或拟合。
   界面文字为中英双语：T(中文, English) 在渲染时按当前语言取值。 */
(() => {
  "use strict";
  const D = window.HSA_DATA;
  const main = document.getElementById("main");
  const params = new URLSearchParams(location.search);
  let lang = params.get("lang") === "en" || (params.get("lang") !== "zh" && document.documentElement.dataset.lang === "en") ? "en" : "zh";
  const T = (zh, en) => lang === "en" ? en : zh;
  if (!D || D.schema !== "hsa-viewer-2") {
    main.innerHTML = T('<div class="error"><h1>数据快照不可用</h1><p>请确认 data/bundle.js 与本页放在同一目录；可用 scripts/build_ui_bundle.py 重新生成后再打开。</p></div>',
      '<div class="error"><h1>Data unavailable</h1><p>Keep data/bundle.js next to this page, or rebuild it with scripts/build_ui_bundle.py, then reopen.</p></div>');
    return;
  }
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  const nice = value => String(value || T("未记录","Not recorded")).replaceAll("_", " ");
  const CJK = /[\u4e00-\u9fff]/;
  /* 数据中少量固定的中文结构标签（稿件标题、小节标题、分组定义等）的英文对照；按前缀匹配。 */
  const DATA_EN = [
    ["氢溢流知识图谱中的材料关联与机制证据可追溯分析", "Material Associations and Mechanism Evidence Traceability in a Hydrogen Spillover Knowledge Graph"],
    ["氢溢流文献证据记录的逐条复核", "Item-by-item re-audit of hydrogen-spillover evidence records: which field-level conclusions survive extraction errors and omissions"],
    ["以结论为导向的复核总体", "Conclusion-oriented audit populations: 591 items, 82% confirmed, errors concentrated in level and attribution"],
    ["以结论为导向的召回", "Conclusion-oriented recall: omissions concentrate in work-function–barrier pairs"],
    ["结论一：", "Conclusion 1: reassigning surrogate acceptors changes individual papers' evidence levels, not the corpus-level mechanism"],
    ["K2 不变", "K2 unchanged: same-name material pairs remain mostly single-paper"],
    ["结论二：", "Conclusion 2: the cross-paper ΔΦ–barrier correlation depends on two pairs and is not reported as a conclusion; within-paper concordance 5/5"],
    ["结论三：", "Conclusion 3: material rankings have no cross-paper replication basis under either metric; only within-paper gains over references hold"],
    ["作者判动力学 + 跨界面", "Author: kinetic + cross-interface + non-hydrogenated/non-defective WF model (incl. UPS) + not cited — suggested main view"],
    ["作者判动力学但为综述转载", "Author: kinetic, but value reprinted by a review — audit record only, not correlated"],
    ["作者判动力学，但势垒为相内", "Author: kinetic, but intra-phase path or hydrogenated/defective WF model — parallel subgroup, n < 5 reports n only"],
    ["作者判热力学台阶", "Author: thermodynamic step / definition unverified / method mismatch — excluded from K3"],
    ["all_dG_step", "all_dG_step (thermodynamic steps; compare V4_thermodynamic_steps_alone)"],
    ["author_kinetic_dft_only", "author_kinetic_dft_only (compare V4_author_kinetic_dft_only)"],
    ["author_kinetic_own_values", "author_kinetic_own_values (compare V4_author_kinetic_own_values)"],
    ["n<5，不报", "n < 5, ρ not reported"],
    ["同意降级", "Agree with demotion"],
    ["不应配对", "Should not be paired"],
    ["数值正确", "Values correct"]
  ];
  const X = s => { if (lang !== "en" || !s || !CJK.test(s)) return s; const hit = DATA_EN.find(([k]) => String(s).startsWith(k)); return hit ? hit[1] : s; };
  /* 自由文本备注不做机器翻译：英文界面显示中文原文并加标记。返回 HTML。 */
  const N = text => lang === "en" && CJK.test(text || "") ? `<span lang="zh">${esc(text)}</span> <span class="badge neutral">Chinese original</span>` : esc(text);
  const paperMap = new Map(D.papers.map(p => [p.id, p]));
  const recordMap = new Map(D.records.map(r => [r.id, r]));
  const names = () => ({overview:T("总览","Overview"),papers:T("文献库","Papers"),paper:T("文献库","Papers"),evidence:T("证据浏览","Evidence"),audit:T("证据审计","Audit"),descriptors:T("描述符分析","Descriptors"),validation:T("验证","Validation"),manuscript:T("稿件核对","Manuscript check")});
  let route = "overview", page = 0, auditTab = "surrogate", msTab = "index", msPopulation = "";
  const pageSize = 18;
  let filters = {q:"",kind:"",provenance:"",level:"",family:"",direction:"",quantity:"",donor:"",review:""};
  const badge = (text, tone="") => `<span class="badge ${tone}">${esc(text)}</span>`;
  const reviewTone = verdict => verdict === "confirmed" ? "" : verdict === "field_error_minor" ? "warn" : verdict ? "bad" : "neutral";
  const reviewBadge = r => r.reviewVerdict ? badge(T("二审 ","2nd read: ") + r.reviewLabel, reviewTone(r.reviewVerdict)) : "";
  const kindLabel = v => lang === "en" ? ({claim:"Claim",measurement:"Measurement"})[v] || nice(v) : ({claim:"主张",measurement:"测量"})[v] || nice(v);
  const provLabel = v => lang === "en" ? v : ({"Own work":"本文工作","Cited work":"引用他人","Not recorded":"未记录"})[v] || v;
  const roleLabel = v => lang === "en" ? ({"primary":"Primary study","primary study":"Primary study","review":"Review"})[v] || nice(v) : ({"primary":"研究论文","primary study":"研究论文","review":"综述"})[v] || nice(v);
  const yes = () => T("是","Yes"), no = () => T("否","No");
  const paperLink = id => `<a class="ref" href="#paper/${encodeURIComponent(id)}">${esc(id)}</a>`;
  const recButton = (r, label) => `<button type="button" class="row-button" data-record="${esc(r.id)}">${esc(label || r.id)}</button>`;
  const noQuote = () => `<p class="muted">${D.meta.mode === "public" ? T("原文引文未公开，可按页码查阅原文。","Source quotation withheld; see the paper at the cited page.") : "—"}</p>`;
  const quote = r => r.quote ? `<blockquote class="quote">${esc(r.quote)}</blockquote>` : noQuote();
  const dash = () => `<span class="muted">—</span>`;
  const omitted = () => `<span class="muted">${T("从略","withheld")}</span>`;
  function head(eyebrow, title, subtitle) {
    return `<div class="wrap"><div class="page-head"><p class="eyebrow">${esc(eyebrow)}</p><h2 class="sec-title">${esc(title)}</h2><p class="sec-sub">${esc(subtitle)}</p></div>`;
  }
  function doiLink(p) {
    return /^10\.\d{4,9}\/\S+$/i.test(p.doi || "")
      ? `<a class="doi" href="https://doi.org/${encodeURIComponent(p.doi)}" target="_blank" rel="noopener noreferrer">${esc(p.doi)} ↗</a>`
      : T("未记录 DOI","DOI not recorded");
  }
  const fmtMinus = s => String(s ?? "").replace(/(^|[\s\[,(])-(\d)/g, "$1−$2");
  const pctWidth = v => `${Math.max(0, Math.min(100, Number(v) * 100)).toFixed(1)}%`;

  /* ---------- 总览 ---------- */
  function levels() {
    return `<div class="legend"><span><i class="key"></i>${T("宣告等级","Declared")}</span><span><i class="key audited"></i>${T("代理校正后","Surrogate-corrected")}</span></div>` +
      `<div class="lvl-chart">` +
      [...D.levels].reverse().map(r => {
        const dropped = Number(r.surrogate_corrected) < Number(r.declared);
        const hi = r.level === "L4" || r.level === "L3";
        return `<div class="lvl-row"><span class="lvl-tag${hi?" hi":""}">${esc(r.level)}</span><div class="lvl-bars"><div class="bar-bg"><div class="bar-fill decl" style="width:${esc(r.declaredWidth)}"></div></div><div class="bar-bg"><div class="bar-fill corr" style="width:${esc(r.correctedWidth)}"></div></div></div><span class="lvl-num">${esc(r.declared)} → <b class="${dropped?"drop":""}">${esc(r.surrogate_corrected)}</b></span></div>`;
      }).join("") + `</div>`;
  }
  function overview() {
    const s = D.summary, m = D.manuscript, rel = D.descriptors.relations[0], meas = D.validation.original.find(r => r.kind === "measurement");
    const r = recordMap.get(D.spotlight), p = paperMap.get(r.paper);
    const probe = r.evidence && r.evidence[0] ? `${nice(r.evidence[0].probe)}${r.evidence[0].indicator ? ` (${r.evidence[0].indicator})` : ""}` : "—";
    const cards = [
      ["papers",T("01 · 文献库","01 · Papers"),s.papersLabel,T("篇文献的书目、体系与记录","papers with bibliography, systems and records")],
      ["evidence",T("02 · 证据浏览","02 · Evidence"),s.claimsLabel,T("条主张，附测量、页码与引文","claims, with measurements, pages and quotes")],
      ["audit",T("03 · 证据审计","03 · Audit"),s.surrogatesLabel,T("条代理探测器证据项被标记","surrogate-detector evidence items flagged")],
      ["descriptors",T("04 · 描述符","04 · Descriptors"),"ρ = "+rel.rhoLabel,T("|ΔΦ| 与迁移势垒的幅值关联","magnitude association of |ΔΦ| with migration barrier")],
      ["validation",T("05 · 验证","05 · Validation"),meas.precisionPct,T("测量严格精确率，召回率并列展示","strict measurement precision, shown beside recall")],
      ["manuscript",T("06 · 稿件核对","06 · Manuscript check"),m.present+" / "+m.checks,T("个稿件核心数字全部找到出处","headline numbers located in the manuscript")]
    ];
    main.innerHTML = `<div class="dash-wrap"><div class="dash-screen">
      <div class="kpi-row">
        <div class="kpi-card"><div class="kpi-top"><span class="kpi-val">${esc(s.papersLabel)}</span><span class="mini-pill blue">${T("四层图谱","4-layer KG")}</span></div><span class="kpi-label">${T("文献语料","Papers")}</span><div class="kpi-sub"><span>${esc(D.records.length.toLocaleString("en-US"))} ${T("条记录","records")}</span></div></div>
        <div class="kpi-card"><div class="kpi-top"><span class="kpi-val">${esc(s.claimsLabel)}</span></div><span class="kpi-label">${T("机制主张","Claims")}</span><div class="kpi-sub"><span class="mini-pill blue">${esc(s.ownClaimsLabel)} ${T("自有","own")}</span><span class="mini-pill">${esc(s.citedClaimsLabel)} ${T("引用","cited")}</span></div></div>
        <div class="kpi-card"><div class="kpi-top"><span class="kpi-val">${esc(s.measurementsLabel)}</span></div><span class="kpi-label">${T("定量测量","Measurements")}</span><div class="kpi-sub"><span class="mini-pill">${esc(s.evidenceLabel)} ${T("条证据","evidence")}</span></div></div>
        <div class="kpi-card"><div class="kpi-top"><span class="kpi-val teal">${esc(s.anchorsLabel)}</span><span class="mini-pill teal">${esc(s.failedAnchorsLabel)} ${T("失败","failed")}</span></div><span class="kpi-label">${T("页码锚点","Text anchors")}</span><div class="kpi-sub"><span>${T("100% 定位原文","100% page-anchored")}</span></div></div>
      </div>
      <div class="dash-grid ov">
        <section class="dcard">
          <div class="dcard-head"><h3>${T("证据等级分布 (L4–L0)","Evidence Levels (L4–L0)")}</h3><span class="chip blue">${esc(s.ownClaimsLabel)} ${T("条自有主张","own claims")}</span></div>
          ${levels()}
          <div class="audit-strip">
            <a class="audit-mini warn" href="#audit"><b>${esc(s.surrogatesLabel)}</b><span>${T("代理探测器项","Surrogate items")}</span></a>
            <a class="audit-mini warn" href="#audit"><b>${esc(s.levelDrops)}</b><span>${T("主张等级下调","Level drops")}</span></a>
            <a class="audit-mini" href="#audit"><b>${esc(D.audit.singletonShare)}</b><span>${T("单篇材料对","Single-paper pairs")}</span></a>
          </div>
        </section>
        <section class="dcard">
          <div class="dcard-head"><h3>${T("单条主张溯源闭环","Record-to-Source Traceability")}</h3><span class="chip teal">${T("示例记录","Spotlight")}</span></div>
          <div class="flow-bar">
            <span class="flow-node"><i class="flow-dot"></i>${T("文献","Paper")}</span><span class="flow-arrow">→</span>
            <span class="flow-node"><i class="flow-dot"></i>${T("体系","System")}</span><span class="flow-arrow">→</span>
            <span class="flow-node"><i class="flow-dot"></i>${T("主张","Claim")}</span><span class="flow-arrow">→</span>
            <span class="flow-node"><i class="flow-dot teal"></i>${T("页码锚点","Page anchor")}</span>
          </div>
          <div class="spot-box">
            <div class="spot-title-row"><h4 class="spot-sys">${esc(r.system)}</h4><span class="chip blue">${paperLink(r.paper)} · ${esc(r.item)} · ${esc(r.pageLabel)}</span></div>
            <div class="spot-pair"><span>${esc(r.donor)}</span><span class="arr">→</span><span>${esc(r.acceptor)}</span></div>
            <div class="tag-row">${badge(provLabel(r.provenanceLabel))}${badge(T("宣告 ","Declared ")+r.declared,"neutral")}${badge(T("审计 ","Audited ")+r.corrected,r.levelDrop?"warn":"ok")}${badge(String(p.year),"neutral")}</div>
            <dl class="spot-kv"><dt>${T("表征探针","Probe")}</dt><dd>${esc(probe)}</dd><dt>${T("迁移方向","Direction")}</dt><dd>${esc(nice(r.direction))}</dd></dl>
            <div class="spot-notice">${r.quote ? esc(r.quote) : T("公开快照保留页码锚点，完整引句见本地研究版。","Public build retains page anchors; quotes in local research build.")}</div>
          </div>
          <div class="spot-actions">
            <a class="btn-sm primary" href="#evidence">${T("浏览全部证据 →","Browse evidence →")}</a>
            <button class="btn-sm ghost" data-record="${esc(r.id)}" type="button">${T("展开原始记录","Open full record")}</button>
          </div>
        </section>
      </div>
      </div>
      <section class="below-fold">
        <h2 class="sec-title">${T("六个功能视图","Six views")}</h2>
        <div class="cards three">${cards.map(([h,tag,big,sub])=>`<a class="card link" href="#${h}"><span class="card-tag">${esc(tag)}</span><span class="big">${esc(big)}</span><span>${esc(sub)}</span><span class="card-link">${T("打开 →","Open →")}</span></a>`).join("")}</div>
      </section>
    </div>`;
  }
  /* ---------- 通用 ---------- */
  function options(values, selected, all) {
    return `<option value="">${esc(all)}</option>` + values.map(v => `<option value="${esc(v)}"${v===selected?" selected":""}>${esc(nice(v))}</option>`).join("");
  }
  function select(label, id, values, selected, all) {
    return `<div class="filter"><label for="${id}">${esc(label)}</label><select id="${id}">${options(values,selected,all)}</select></div>`;
  }
  function searchInput(value, placeholder) {
    placeholder = placeholder || T("搜索记录、材料、引文…","Search records, materials, quotes…");
    return `<div class="filter wide"><label for="filter-q">${T("搜索","Search")}</label><input id="filter-q" type="search" value="${esc(value)}" placeholder="${esc(placeholder)}"></div>`;
  }
  function paginate(rows, renderRows, headers, host) {
    const visible = rows.slice(page * pageSize, (page + 1) * pageSize);
    document.getElementById(host).innerHTML = `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${visible.length ? visible.map(renderRows).join("") : `<tr><td colspan="${headers.length}" class="empty">${T("没有匹配的记录，请调整筛选。","No matching records. Try another filter.")}</td></tr>`}</tbody></table></div>
      <div class="pager"><span aria-live="polite">${T(`共 ${rows.length} 条 · 本页 ${visible.length} 条`,`${rows.length} records · ${visible.length} on this page`)}</span><div class="pager-controls"><button type="button" class="small" id="prev-page"${page===0?" disabled":""}>${T("上一页","Previous")}</button><span>${T(`第 ${page + 1} 页`,`Page ${page + 1}`)}</span><button type="button" class="small" id="next-page"${(page+1)*pageSize>=rows.length?" disabled":""}>${T("下一页","Next")}</button></div></div>`;
    document.getElementById("prev-page").onclick = () => { page--; refresh(); };
    document.getElementById("next-page").onclick = () => { page++; refresh(); };
  }
  const recordHeaders = () => [T("记录","Record"),T("体系","System"),T("类型 / 来源","Type / provenance"),T("方向 / 数值","Direction / value"),T("宣告 / 审计","Declared / audited")];
  function recordRow(r) {
    const grade = r.kind==="claim" ? `${badge(r.declared,"neutral")} → ${badge(r.corrected,r.levelDrop?"warn":"")}${r.levelChangedV4?` → ${badge("v4 "+r.levelV4,"warn")}`:""}` : T("不评级","Not graded");
    return `<tr><td>${recButton(r)}<div class="muted">${esc(r.pageLabel)}</div></td><td>${esc(r.system)}<div class="muted">${esc(r.donor)} → ${esc(r.acceptor)}</div></td><td>${badge(kindLabel(r.kind),"neutral")}<div class="muted">${esc(provLabel(r.provenanceLabel))}</div></td><td>${r.kind==="claim"?esc(nice(r.direction)):esc(nice(r.quantity))}<div class="muted">${esc(r.value)}</div></td><td>${grade}${r.reviewVerdict?`<div class="muted">${reviewBadge(r)}</div>`:""}</td></tr>`;
  }
  function bindSearch() {
    const input=document.getElementById("filter-q");
    input.oninput=()=>{filters.q=input.value;page=0;refresh();const replacement=document.getElementById("filter-q");replacement.focus();};
  }
  /* ---------- 文献 ---------- */
  function library() {
    main.innerHTML = head(T("来源文献","Source collection"),T("文献库","Papers"),T("书目记录链接到已验证的提取结果，不提供 PDF。","Bibliographic records link to verified extractions; no PDFs are provided.")) +
      `<div class="sec tight"><div class="toolbar">${searchInput(filters.q,T("搜索题名、DOI、材料或编号…","Search title, DOI, material or ID…"))}</div><div id="paper-results"></div></div></div>`;
    const q = filters.q.toLowerCase();
    const rows = D.papers.filter(p => !q || [p.id,p.title,p.doi,p.journal,...p.systems.map(s=>s.label+" "+s.donor+" "+s.acceptor)].join(" ").toLowerCase().includes(q));
    paginate(rows,p=>`<tr><td class="nowrap">${paperLink(p.id)}<div class="muted">${esc(p.year)}</div></td><td class="paper-title"><a class="ref" href="#paper/${encodeURIComponent(p.id)}">${esc(p.title)}</a><div class="muted">${esc(p.journal)}</div></td><td>${esc(roleLabel(p.role))}</td><td>${esc(p.claimCount)}</td><td>${esc(p.measurementCount)}</td></tr>`,[T("编号","ID"),T("题名 / 期刊","Title / journal"),T("类型","Type"),T("主张","Claims"),T("测量","Measurements")],"paper-results");
    bindSearch();
  }
  function paperView(id) {
    const p = paperMap.get(id);
    if (!p) { main.innerHTML = head(T("未找到","Not found"),T("文献不存在","Paper not found"),T("请从文献库中选择。","Choose a paper from the library.")) + `<div class="sec tight"><a class="btn btn-ghost" href="#papers">${T("返回文献库","Back to papers")}</a></div></div>`; return; }
    main.innerHTML = `<div class="wrap"><div class="page-head"><a class="back" href="#papers">← ${T("文献库","Papers")}</a><p class="eyebrow">${esc(p.id)}</p><h2 class="sec-title">${esc(p.title)}</h2>
      <div class="meta-row"><span>${doiLink(p)}</span><span>${esc(p.journal)} · ${esc(p.year)}</span><span>${esc(roleLabel(p.role))}</span><span>${T(`${esc(p.claimCount)} 条主张 · ${esc(p.measurementCount)} 条测量`,`${esc(p.claimCount)} claims · ${esc(p.measurementCount)} measurements`)}</span></div></div>
      <div class="sec tight"><div class="system-list">${p.systems.map(s=>`<div class="system-pill">${esc(s.id)} · ${esc(s.label)}<span>${esc(s.donor)} → ${esc(s.acceptor)}</span></div>`).join("")}</div>
      <p class="lead">${T("以下为锚定提取记录与规则审计标记；打开任意行查看原文出处。","Anchored extraction records with rule-based audit flags. Open any row to see its source.")}</p><div id="paper-records"></div></div></div>`;
    paginate(D.records.filter(r=>r.paper===id),recordRow,recordHeaders(),"paper-records");
  }
  /* ---------- 证据 ---------- */
  function unique(key) { return [...new Set(D.records.map(r=>r[key]).filter(Boolean))].sort(); }
  function evidenceView() {
    main.innerHTML = head(T("逐条核对","Item by item"),T("证据浏览","Evidence"),T("筛选主张与测量；打开任意一行查看页码、引文与证据探针。","Filter claims and measurements. Open any row for its page, quote and evidence probes."))+
      `<div class="sec tight"><div class="toolbar">${searchInput(filters.q)}${select(T("记录类型","Record type"),"filter-kind",["claim","measurement"],filters.kind,T("全部类型","All types"))}${select(T("来源","Provenance"),"filter-provenance",["this_paper","cited_work","not_recorded"],filters.provenance,T("全部来源","All provenance"))}${select(T("审计等级","Audited level"),"filter-level",["L0","L1","L2","L3","L4"],filters.level,T("全部等级","All levels"))}</div>
      <div class="toolbar">${select(T("供体","Donor"),"filter-donor",unique("donor"),filters.donor,T("全部供体","All donors"))}${select(T("受体家族","Acceptor family"),"filter-family",unique("family"),filters.family,T("全部受体","All acceptors"))}${select(T("方向","Direction"),"filter-direction",unique("direction"),filters.direction,T("全部方向","All directions"))}${select(T("物理量","Quantity"),"filter-quantity",unique("quantity"),filters.quantity,T("全部物理量","All quantities"))}${select(T("二审 (v4)","Second read (v4)"),"filter-review",["confirmed","field_error_minor","field_error_major","not_reviewed"],filters.review,T("全部记录","All records"))}<button id="reset-filters" class="small" type="button">${T("重置","Reset")}</button></div><div id="evidence-results"></div></div></div>`;
    const q=filters.q.toLowerCase();
    const rows=D.records.filter(r=>(!q || [r.id,r.system,r.donor,r.acceptor,r.quantity,r.quote||"",paperMap.get(r.paper).title].join(" ").toLowerCase().includes(q)) &&
      ["kind","provenance","family","direction","quantity","donor"].every(k=>!filters[k] || r[k]===filters[k]) && (!filters.level || r.corrected===filters.level) &&
      (!filters.review || (filters.review==="not_reviewed" ? !r.reviewVerdict : r.reviewVerdict===filters.review)));
    paginate(rows,recordRow,recordHeaders(),"evidence-results");
    bindSearch();
    for(const key of ["kind","provenance","level","family","direction","quantity","donor","review"]) {
      document.getElementById("filter-"+key).onchange=e=>{filters[key]=e.target.value;page=0;refresh();};
    }
    document.getElementById("reset-filters").onclick=()=>{Object.keys(filters).forEach(k=>filters[k]="");page=0;refresh();};
  }
  /* ---------- 审计 ---------- */
  function auditView() {
    const a=D.audit;
    main.innerHTML=head(T("规则标记","Rule-based flags"),T("证据审计","Audit"),T("审计标记指出仅凭锚定引文无法裁决的局限。","Flags mark limitations that an anchored quote alone cannot resolve."))+
      `<div class="sec tight"><div class="metrics three">
      <div class="metric"><b>${esc(a.surrogates)}</b><span>${T("代理证据项 · 探测器物相与受体不同","surrogate evidence items · detector phase differs from acceptor")}</span></div>
      <div class="metric"><b class="warn">${esc(a.drops)}</b><span>${T("条主张等级下调 · 原始宣告保留","claims lose evidence level · declared level kept")}</span></div>
      <div class="metric"><b>${esc(a.singletonShare)}</b><span>${T("单篇材料对占比","single-paper material pairs")} · ${esc(a.singletonCount)} / ${esc(a.pairCount)}</span></div></div>
      <div class="tabs gap" role="group" aria-label="${T("审计类别","Audit category")}">${[["surrogate",T("代理探测器","Surrogate detectors")],["drops",T("等级变化","Level changes")],["kinetic",T("动力学下限","Kinetic floor")],["directions",T("方向冲突","Direction conflicts")],["numeric",T("数值分歧","Numeric disagreements")],["replication",T("重复性","Replication")]].map(([id,label])=>`<button type="button" data-audit="${id}" aria-pressed="${auditTab===id}">${label}</button>`).join("")}</div><div id="audit-results"></div></div></div>`;
    const host="audit-results";
    if(auditTab==="surrogate" || auditTab==="drops") {
      const h = recordHeaders(); h[3] = T("方向","Direction");
      paginate(D.records.filter(r=>auditTab==="surrogate"?r.surrogate:r.levelDrop),recordRow,h,host);
    } else if(auditTab==="kinetic") {
      document.getElementById(host).insertAdjacentHTML("beforebegin",`<p class="lead">${T("筛查规则：298 K 下 Tafel 斜率低于 29 mV/dec。该标记提示复核，并非证明实验不可能。","Screen: Tafel slope below 29 mV/dec at 298 K. The flag asks for review; it does not prove the experiment impossible.")}</p>`);
      paginate(a.kinetic,r=>`<tr><td>${paperLink(r.paper_id)}</td><td>${esc(r.value)} ${esc(r.unit)}</td><td>${esc(r.floor)} mV/dec</td><td>${esc(r.kept_by_verifier)}</td><td>${esc(r.used_as_evidence)}</td></tr>`,[T("论文","Paper"),T("报告值","Reported value"),T("筛查阈值","Threshold"),T("验证器保留","Kept by verifier"),T("用作证据","Used as evidence")],host);
    } else if(auditTab==="directions") {
      paginate(a.directions,r=>`<tr><td>${esc(r.system_key)}</td><td>${esc(r.kind)}</td><td>${esc(nice(r.side_a))}<div class="muted">${esc(r.side_a_papers)}</div></td><td>${esc(nice(r.side_b))}<div class="muted">${esc(r.side_b_papers)}</div></td><td>${esc(r.papers)}</td></tr>`,[T("体系对","System pair"),T("冲突类型","Conflict type"),T("报告 A","Report A"),T("报告 B","Report B"),T("论文数","Papers")],host);
    } else if(auditTab==="numeric") {
      document.getElementById(host).insertAdjacentHTML("beforebegin",`<p class="lead">${T(`${esc(a.crossPaperNumericCount)} 组跨文献数值分歧；差异可能源于条件或模型选择，不直接证明测量有误。`,`${esc(a.crossPaperNumericCount)} cross-paper disagreements. Differences may reflect conditions or model choices, not necessarily wrong values.`)}</p>`);
      paginate(a.numeric,r=>`<tr><td>${esc(r.system_key)}</td><td>${esc(nice(r.quantity))}</td><td>${esc(r.min)} – ${esc(r.max)} ${esc(r.unit)}</td><td>${esc(r.papers)}</td><td>${esc(r.n_values)}</td><td>${esc(r.sign_conflict)}</td></tr>`,[T("体系对","System pair"),T("物理量","Quantity"),T("范围","Range"),T("论文数","Papers"),T("取值数","Values"),T("符号冲突","Sign conflict")],host);
    } else {
      paginate(a.replicated,r=>`<tr><td>${esc(r.system_key)}</td><td>${esc(r.papers)}</td></tr>`,[T("被重复研究的材料对","Replicated material pair"),T("不同论文数","Distinct papers")],host);
    }
    for(const button of main.querySelectorAll("[data-audit]"))button.onclick=()=>{auditTab=button.dataset.audit;page=0;refresh();};
  }
  /* ---------- 描述符 ---------- */
  const descSvgLabel = (x, y) => {
    const xMap = {
      work_function_difference: "|ΔΦ|",
      delta_G_H: `ΔG<tspan baseline-shift="sub" font-size="10.5">H*</tspan>`,
      abs_delta_G_H: `|ΔG<tspan baseline-shift="sub" font-size="10.5">H*</tspan>|`,
      h_adsorption_energy: `E<tspan baseline-shift="sub" font-size="10.5">ads</tspan>(H)`
    };
    const yMap = {
      migration_barrier: T("迁移势垒","Barrier"),
      overpotential_mV: "η"
    };
    return `${xMap[x] || esc(nice(x))} → ${yMap[y] || esc(nice(y))}`;
  };

  function scatter() {
    const d=D.descriptors, rel=d.relations[0];
    return `<div class="plot-lg"><svg viewBox="0 0 532 352" role="img" aria-label="${T("10 篇文献中 16 个经作者复核的自有动力学势垒与功函数差幅值","16 author-verified own kinetic migration barriers vs |ΔΦ| across 10 papers")}">
      <rect class="frame" x="60" y="28" width="450" height="252" rx="5"/>
      ${d.yTicks.map(t=>`<line class="grid" x1="60" x2="510" y1="${esc(t.at)}" y2="${esc(t.at)}"/><text class="tick-txt" x="48" y="${esc(t.at)}" text-anchor="end" dominant-baseline="middle">${esc(t.label)}</text>`).join("")}
      ${d.xTicks.map(t=>`<line class="grid" x1="${esc(t.at)}" x2="${esc(t.at)}" y1="28" y2="280"/><text class="tick-txt" x="${esc(t.at)}" y="304" text-anchor="middle">${esc(t.label)}</text>`).join("")}
      <line class="axis-line" x1="60" y1="28" x2="60" y2="280"/><line class="axis-line" x1="60" y1="280" x2="510" y2="280"/>
      ${d.points.map(p=>`<circle class="pt-halo" cx="${esc(p.cx)}" cy="${esc(p.cy)}" r="10.5"/><circle class="pt" cx="${esc(p.cx)}" cy="${esc(p.cy)}" r="6.2"><title>${esc(p.label)}</title></circle>`).join("")}
      <rect class="stat-box" x="284" y="42" width="212" height="58" rx="9"/>
      <text class="stat-main" x="298" y="66">ρ = ${esc(fmtMinus(rel.rhoLabel))} · p = ${esc(rel.p)}</text>
      <text class="stat-sub" x="298" y="88">95% CI ${esc(fmtMinus(rel.ciLabel))}</text>
      <text class="axis-title" x="285" y="338" text-anchor="middle">${T("|ΔΦ| (eV)","|ΔΦ| (eV)")}</text>
      <text class="axis-title" x="18" y="156" text-anchor="middle" transform="rotate(-90 18 156)">${T("迁移势垒 (eV)","Migration barrier (eV)")}</text>
    </svg></div>`;
  }

  function forestPlot() {
    const rels = D.descriptors.relations;
    const xMin = -0.6, xMax = 1.0, xL = 170, xR = 466;
    const xOf = v => (xL + ((Number(v) - xMin) / (xMax - xMin)) * (xR - xL)).toFixed(1);
    const ticks = [-0.5, 0.0, 0.5, 1.0];
    const ys = [56, 108, 160, 212, 264, 316];
    return `<div class="plot-lg"><svg viewBox="0 0 532 406" role="img" aria-label="${T("六组跨文献描述符关系的 Spearman 相关系数与 95% 置信区间","Six cross-paper descriptor relations with Spearman rho and 95% CI")}">
      <rect class="frame" x="${xL}" y="22" width="${xR - xL}" height="320" rx="5"/>
      ${ticks.map(t => `<line class="${t===0?"zero-line":"grid"}" x1="${xOf(t)}" x2="${xOf(t)}" y1="22" y2="342"/><text class="tick-txt" x="${xOf(t)}" y="365" text-anchor="middle">${esc(fmtMinus(t===0?"0":String(t)))}</text>`).join("")}
      <line class="axis-line" x1="${xL}" y1="342" x2="${xR}" y2="342"/>
      ${rels.map((r, i) => {
        const y = ys[i], mainCls = i === 0 ? " main" : "";
        const x1 = xOf(r.ci_low), x2 = xOf(r.ci_high), xm = xOf(r.rho);
        return `<line class="grid" x1="${xL}" x2="${xR}" y1="${y}" y2="${y}"/>
          <text class="row-label" x="${xL - 12}" y="${y - 6}" text-anchor="end">${descSvgLabel(r.x, r.y)}</text>
          <text class="row-sub" x="${xL - 12}" y="${y + 16}" text-anchor="end">n = ${esc(r.n)} / ${esc(r.papers)}p</text>
          <line class="ci-bar${mainCls}" x1="${x1}" x2="${x2}" y1="${y}" y2="${y}"/>
          <line class="ci-cap${mainCls}" x1="${x1}" x2="${x1}" y1="${y - 7}" y2="${y + 7}"/>
          <line class="ci-cap${mainCls}" x1="${x2}" x2="${x2}" y1="${y - 7}" y2="${y + 7}"/>
          <circle class="ci-dot${mainCls}" cx="${xm}" cy="${y}" r="${i===0?"6.8":"5.8"}"/>
          <text class="rho-val${mainCls}" x="526" y="${y + 5}" text-anchor="end">${esc(fmtMinus(r.rhoLabel))}</text>`;
      }).join("")}
      <text class="axis-title" x="${((xL + xR)/2).toFixed(1)}" y="396" text-anchor="middle">${T("Spearman ρ（95% 文献自助置信区间）","Spearman ρ (95% paper-bootstrap CI)")}</text>
    </svg></div>`;
  }

  function descriptorView() {
    const d=D.descriptors, r=d.relations[0];
    main.innerHTML=`<div class="dash-wrap"><div class="dash-screen">
      <div class="dash-head">
        <div class="dash-title-group"><h2 class="dash-title">${T("描述符分析","Descriptors")}</h2><span class="chip muted">${T("关联而非因果","Association, not causation")}</span></div>
        <div class="dash-chips">
          <span class="chip blue">${esc(r.n)} ${T("对","pairs")} / ${esc(r.papers)} ${T("篇","papers")}</span>
          <span class="chip blue">ρ = ${esc(fmtMinus(r.rhoLabel))}</span>
          <span class="chip">95% CI ${esc(fmtMinus(r.ciLabel))}</span>
          <span class="chip">p = ${esc(r.p)}</span>
          <span class="chip amber">${T("可恢复符号","Signed ΔΦ")}: ${esc(r.signedLabel || d.signedLabel)}</span>
        </div>
      </div>
      <div class="dash-grid">
        <section class="dcard">
          <div class="dcard-head"><h3>${T("经核验动力学势垒 vs. |ΔΦ|","Audited Kinetic Barrier vs. |ΔΦ|")}</h3><span class="chip muted">${T("无回归线","No regression line")}</span></div>
          <div style="flex:1;display:flex;align-items:center">${scatter()}</div>
          <div class="dcard-foot"><span class="mini-pill blue">${T("作者确认自有动力学对","Author-verified own kinetic pairs")}</span><a class="card-link" style="margin:0" href="#manuscript/k3">${T("查看 K3 全部 26 视图 →","Open K3 (26 views) →")}</a></div>
        </section>
        <section class="dcard">
          <div class="dcard-head"><h3>${T("全部六组跨文献关系","Six Cross-Paper Relations")}</h3><span class="chip amber">${T("置信区间均跨零","All 95% CIs cross 0")}</span></div>
          <div style="flex:1;display:flex;align-items:center">${forestPlot()}</div>
          <div class="dcard-foot"><span class="mini-pill">${T("实点 = ρ · 横线 = 95% CI · 虚线 = 0","Dot = ρ · Bar = 95% CI · Dashed = 0")}</span><span class="mini-pill amber">${T("方向人工回溯 9/20","Manual sign 9/20")}</span></div>
        </section>
      </div>
      </div>
      <section class="below-fold">
        <h3>${T("全部六组受检关系明细","All six tested relations")}</h3>
        <div class="table-wrap"><table><thead><tr><th scope="col">${T("描述符 → 结果","Descriptor → outcome")}</th><th scope="col">${T("取值 / 文献","Values / papers")}</th><th scope="col">ρ</th><th scope="col">95% CI</th><th scope="col">p</th><th scope="col">${T("区间不含零","CI excludes zero")}</th></tr></thead><tbody>${d.relations.map(row=>`<tr><td>${esc(nice(row.x))} → ${esc(nice(row.y))}</td><td>${esc(row.n)} / ${esc(row.papers)}</td><td>${esc(fmtMinus(row.rhoLabel))}</td><td>${esc(fmtMinus(row.ciLabel))}</td><td>${esc(row.p)}</td><td>${row.intervalExcludesZero?yes():no()}</td></tr>`).join("")}</tbody></table></div>
      </section>
    </div>`;
  }

  /* ---------- 验证 ---------- */
  function validationView() {
    const v=D.validation;
    const itemType = T("条目类型","Item type"), precision = T("严格精确率","Strict precision"), recall = T("召回率","Recall");
    const agrKinds = ["D1", "measurement", "claim"].map(k => ({
      kind: k,
      excl: v.agreement.find(a => a.kind === k && a.policy === "exclude_either_unsure"),
      all: v.agreement.find(a => a.kind === k && a.policy === "all_labels")
    })).filter(x => x.excl && x.all);
    const kindShort = k => k === "D1" ? "D1" : k === "claim" ? T("主张","Claim") : T("测量","Measurement");
    const rejText = v.rejections.map((x,i) => `R${i+1} ${x.rejected}/${x.attempted}`).join(" · ");

    main.innerHTML=`<div class="dash-wrap"><div class="dash-screen">
      <div class="dash-head">
        <div class="dash-title-group"><h2 class="dash-title">${T("抽取质量验证","Validation")}</h2><span class="chip muted">${T("局限与得分并列","Limits beside scores")}</span></div>
        <div class="dash-chips">
          <span class="chip teal">${T("30 篇对齐基准","30-paper Reanalysis v1")}</span>
          <span class="chip blue">${T("10 篇人工裁决","10-paper Adjudication")}</span>
          <span class="chip">${T("原始 κ 与探针留存","Original κ & coverage")}</span>
        </div>
      </div>
      <div class="dash-grid val">
        <section class="dcard">
          <div class="dcard-head"><h3>${T("对齐评估 · 30 篇","Aligned Benchmark · 30 Papers")}</h3><span class="badge ok">Reanalysis v1</span></div>
          <div class="legend"><span><i class="key p"></i>${T("精确率","Precision")}</span><span><i class="key r"></i>${T("召回率","Recall")}</span><span><i class="key low"></i>${T("低召回","Low recall")}</span><span><i class="key f1"></i>F1</span></div>
          <div class="vbar-cols">
            ${v.original.map(r => {
              const lowR = Number(r.recall) < 0.25;
              return `<div class="vbar-group"><div class="vbar-group-head"><span>${esc(kindShort(r.kind))}</span><span>P / R / F1</span></div>
                <div class="vbar-row"><span class="vbar-lbl">${T("精确率","Precision")}</span><div class="vbar-track"><div class="vbar-fill p" style="width:${pctWidth(r.precision)}"></div></div><span class="vbar-num">${esc(r.precision)}</span></div>
                <div class="vbar-row"><span class="vbar-lbl">${T("召回率","Recall")}</span><div class="vbar-track"><div class="vbar-fill ${lowR?"r-low":"r"}" style="width:${pctWidth(r.recall)}"></div></div><span class="vbar-num${lowR?" warn":""}">${esc(r.recall)}</span></div>
                <div class="vbar-row"><span class="vbar-lbl">F1</span><div class="vbar-track"><div class="vbar-fill f1" style="width:${pctWidth(r.f1)}"></div></div><span class="vbar-num">${esc(r.f1)}</span></div>
              </div>`;
            }).join("")}
          </div>
          <div class="dcard-foot"><span class="mini-pill teal">${T("宽松主张匹配：P 95.9% · R 69.8%","Relaxed claim match: P 95.9% · R 69.8%")}</span><span class="mini-pill">${T("严格精确率与召回率并列","Strict P & R paired")}</span></div>
        </section>

        <section class="dcard">
          <div class="dcard-head"><h3>${T("人工裁决 · 10 篇重叠","Human Adjudication · 10 Papers")}</h3><span class="badge ok">${T("人工复核","Human reviewed")}</span></div>
          <div class="legend"><span><i class="key audited"></i>${T("严格精确率（排除不确定项）","Strict precision (unsure excluded)")}</span></div>
          <div style="display:flex;flex-direction:column;gap:8px;margin:2px 0 6px">
            ${v.adjudicated.map(r => `<div class="vbar-group" style="margin:0">
              <div class="vbar-group-head"><span>${esc(kindShort(r.kind))}</span><span>${esc(r.denominator)} · ${esc(r.unsure)} ${T("不确定","unsure")}</span></div>
              <div class="vbar-row wide"><span class="vbar-lbl">${T("精确率","Precision")}</span><div class="vbar-track lg"><div class="vbar-fill grad" style="width:${pctWidth(r.precision)}"></div></div><span class="vbar-num">${esc(r.precision)}</span></div>
            </div>`).join("")}
          </div>
          <div class="dcard-foot">
            <span class="mini-pill amber">${T("仅精确率子集（召回见左图）","Precision-only subset (recall at left)")}</span>
            <span class="mini-pill">${esc(v.candidateLabel)} → ${esc(v.omissionsLabel)} ${T("漏提","omissions")}</span>
          </div>
        </section>

        <section class="dcard">
          <div class="dcard-head"><h3>${T("标注一致性 (Cohen's κ)","Inter-Rater Agreement (κ)")}</h3><span class="badge neutral">${T("原始标签","Original labels")}</span></div>
          <div class="legend"><span><i class="key audited"></i>${T("排除不确定","Excl. unsure")}</span><span><i class="key"></i>${T("全部标签","All labels")}</span></div>
          <div style="display:flex;flex-direction:column;justify-content:center;gap:4px;flex:1">
            ${agrKinds.map(g => `<div class="vbar-row kappa">
              <span class="vbar-lbl"><b>${esc(kindShort(g.kind))}</b></span>
              <div class="k-bars">
                <div class="vbar-track sm"><div class="vbar-fill grad" style="width:${pctWidth(g.excl.kappa)}"></div></div>
                <div class="vbar-track sm"><div class="vbar-fill soft" style="width:${pctWidth(g.all.kappa)}"></div></div>
              </div>
              <span class="vbar-num">${esc(g.excl.kappaLabel)} <small>/ ${esc(g.all.kappaLabel)}</small></span>
            </div>`).join("")}
          </div>
          <div class="dcard-foot"><span class="mini-pill">${T("配对数","Pairs")}: D1 126 · Meas 134/140 · Claim 53/59</span><span class="mini-pill">${T("原始标注口径","Pre-adjudication")}</span></div>
        </section>

        <section class="dcard">
          <div class="dcard-head"><h3>${T("探针提及留存去向","Probe-Mention Fate")}</h3><span class="badge neutral">${T("覆盖率审计","Coverage audit")}</span></div>
          <div style="display:flex;flex-direction:column;justify-content:center;flex:1">
            ${v.coverageBars.map(r => `<div class="vbar-row fate"><span class="vbar-lbl">${esc(r.label)}</span><div class="vbar-track lg"><div class="vbar-fill grad" style="width:${esc(r.width)}"></div></div><span class="vbar-num">${esc(r.value)}</span></div>`).join("")}
          </div>
          <div class="dcard-foot">
            <span class="mini-pill">${T("重跑模式拒绝","Schema rejects")}: ${esc(rejText)}</span>
            <span class="mini-pill">${T("非金标准分母","Audit only")}</span>
          </div>
        </section>
      </div>
      </div>

      <section class="below-fold">
        <p class="lead">${esc(v.reviewStatement)} ${T("κ 使用原始标签，而非裁决标签。","κ uses the original labels, not the adjudicated ones.")}</p>
        <div class="grid-2"><section class="card"><h3>${T("对齐复核明细 · 30 篇","Aligned evaluation · 30 papers")}</h3>
        <div class="table-wrap"><table><thead><tr><th scope="col">${itemType}</th><th scope="col">${precision}</th><th scope="col">${recall}</th><th scope="col">F1</th></tr></thead><tbody>${v.original.map(r=>`<tr><td>${esc(nice(r.kind))}</td><td class="num">${esc(r.precision)}</td><td class="num">${esc(r.recall)}</td><td>${esc(r.f1)}</td></tr>`).join("")}</tbody></table></div></section>
        <section class="card"><h3>${T("跨运行条目重现","Item recurrence across runs")}</h3>
        <div class="table-wrap"><table><thead><tr><th scope="col">${itemType}</th><th scope="col">${T("含条目运行 / 有效运行","Runs / valid runs")}</th><th scope="col">${T("匹配条目","Matched items")}</th></tr></thead><tbody>${v.stability.map(r=>`<tr><td>${esc(nice(r.item_type))}</td><td>${esc(r.agreement)}</td><td>${esc(r.items)}</td></tr>`).join("")}</tbody></table></div></section></div>
      </section>
    </div>`;
  }
  /* ---------- 记录弹窗 ---------- */
  function showRecord(id) {
    const r=recordMap.get(id);
    if(!r)return;
    const p=paperMap.get(r.paper);
    const reviews = list => list.map(v=>`<div class="review"><div class="tag-row">${badge(v.population,"neutral")}${badge(v.verdictLabel,reviewTone(v.verdict))}${v.corrected?badge(T("修正为 ","Corrected: ")+v.corrected,"warn"):""}<span class="muted">${T("总体内：","In population: ")}${esc(v.check)} · ${T("置信度 ","confidence ")}${esc(v.confidence)}${v.humanVerdict?` · ${T("人工金标：","human gold: ")}${esc(nice(v.humanVerdict))}`:""}</span></div>${v.note?`<p class="review-note">${N(v.note)}</p>`:""}</div>`).join("");
    const grade = r.kind==="claim" ? `${esc(r.declared)} / ${esc(r.corrected)}${r.levelV4?` / <strong>${esc(r.levelV4)}</strong> (v4)`:""}` : esc(nice(r.quantity));
    document.getElementById("dialog-body").innerHTML=`<h2 id="dialog-title">${esc(r.system)}</h2><div class="tag-row">${badge(kindLabel(r.kind),"neutral")}${badge(provLabel(r.provenanceLabel))}${r.levelDrop?badge(T("等级下调","Level reduced"),"warn"):""}${reviewBadge(r)}</div>
      <dl><dt>${T("来源","Source")}</dt><dd>${paperLink(r.paper)} · ${esc(r.item)} · ${esc(r.pageLabel)}</dd><dt>${T("论文","Paper")}</dt><dd>${esc(p.title)}</dd><dt>DOI</dt><dd>${doiLink(p)}</dd><dt>${r.kind==="claim"?T("报告方向","Reported direction"):T("报告数值","Reported value")}</dt><dd>${esc(r.kind==="claim"?nice(r.direction):r.value)}</dd><dt>${r.kind==="claim"?T("宣告 / 审计 / v4","Declared / audited / v4"):T("物理量","Quantity")}</dt><dd>${grade}</dd>${r.conditions?`<dt>${T("条件","Conditions")}</dt><dd>${esc(r.conditions)}</dd>`:""}</dl><h3>${T("原文引文","Source quotation")}</h3>${quote(r)}
      ${r.note?`<p class="muted">${N(r.note)}</p>`:""}
      ${r.review.length?`<h3>${T("该记录的二次审读 (v4)","Second read of this record (v4)")}</h3>${reviews(r.review)}`:""}
      ${r.evidence.length?`<h3>${T("支撑该主张的证据","Evidence supporting this claim")}</h3>${r.evidence.map(e=>`<div class="probe"><div class="tag-row">${badge(e.level,"neutral")}<strong>${esc(nice(e.probe))}</strong><span class="muted">p. ${esc(e.page)}</span>${e.surrogate?badge(T("外部探测器 ","External detector: ")+e.indicator,"warn"):""}</div>${quote(e)}${e.review.length?reviews(e.review):""}</div>`).join("")}`:""}
      <p class="muted">${T(`规则审计 + v4 模型二审（${esc(D.manuscript.secondRead.reader)}）。锚点验证不代表主张成立；原始提取保持不变，修正并列展示。`,`Rule-based audit + v4 model second read (${esc(D.manuscript.secondRead.reader)}). A verified anchor does not certify the claim; the original extraction is unchanged and corrections are shown beside it.`)}</p>`;
    const dialog=document.getElementById("record-dialog");
    dialog.showModal();
    dialog.scrollTop=0;
  }
  /* ---------- 稿件核对 (v4)：D.manuscript 中全部是预算字符串 ---------- */
  const msTabs = () => [["index",T("核心数字","Headline")],["secondread",T("二次审读","Second read")],["recall",T("召回补查","Recall")],["author",T("作者复核","Author")],["k1",T("K1 · 代理受体","K1 · Surrogates")],["k2",T("K2 · 重复性","K2 · Replication")],["k3",T("K3 · ΔΦ–势垒","K3 · ΔΦ–barrier")],["r6",T("HER / EF","HER / EF")]];
  const msTabLink = (tab, label) => `<a class="ref" href="#manuscript/${esc(tab)}">${esc(label || msTabs().find(t=>t[0]===tab)[1])}</a>`;
  const popShort = id => ({
    P1: T("L4 证据条目","L4 evidence items"),
    P2: T("代理受体标记项","Surrogate-acceptor items"),
    P3: T("多篇/冲突主张","Multi-paper / conflict claims"),
    P4: T("ΔΦ–势垒配对测量","ΔΦ–barrier pair metrics"),
    P5: T("全部功函数记录","All work-function records"),
    P6: T("HER 与增强因子","HER & EF measurements")
  })[id] || id;
  const secShort = id => ({
    R1: T("复核总体分布","Audit populations"),
    R2: T("定向召回补查","Targeted recall"),
    R3: T("K1 · 代理等级","K1 · Surrogate levels"),
    R4: T("K2 · 重复性","K2 · Replication"),
    R5: T("K3 · ΔΦ–势垒","K3 · ΔΦ–barrier views"),
    R6: T("结论三 · HER / EF","Conclusion 3 · HER / EF")
  })[id] || id;
  function table(headers, rows, render, cls="") {
    return `<div class="table-wrap ${cls}"><table><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.length?rows.map(render).join(""):`<tr><td colspan="${headers.length}" class="empty">${T("没有行。","No rows.")}</td></tr>`}</tbody></table></div>`;
  }
  const noteCell = text => text ? `<div class="muted note-cell">${N(text)}</div>` : "";
  const recordCell = (id, label) => recordMap.has(id) ? recButton(recordMap.get(id), label || id) : esc(label || id);
  function stack(p) {
    return `<div class="stack" role="img" aria-label="${T(`确认 ${esc(p.confirmed)}，轻微 ${esc(p.minor)}，严重 ${esc(p.major)}`,`${esc(p.confirmed)} confirmed, ${esc(p.minor)} minor, ${esc(p.major)} major`)}"><i class="ok" style="width:${esc(p.confirmedWidth)}"></i><i class="minor" style="width:${esc(p.minorWidth)}"></i><i class="major" style="width:${esc(p.majorWidth)}"></i></div>`;
  }
  function viewTable(rows, caption) {
    return table([T("视图","View"),T("对数 / 文献","Pairs / papers"),"ρ",T("95% 文献自助 CI","95% paper-bootstrap CI"),T("置换 p","Permutation p"),T("文献中位数 ρ","ρ of paper medians"),T("区间不含零","CI excludes zero"),T("备注","Note")], rows, v=>`<tr><td>${esc(nice(X(v.view)))}${v.suggested?`<div class="muted">${esc(v.suggested)}</div>`:""}</td><td>${esc(v.nLabel)}</td><td class="num">${esc(v.rho)}</td><td class="num">${esc(v.ci)}</td><td class="num">${esc(v.p)}</td><td class="num">${esc(v.paperMedians)}</td><td>${v.excludesZero?badge(yes()):badge(no(),"neutral")}</td><td class="muted">${esc(X(v.caveat||""))}</td></tr>`) + (caption?`<p class="muted">${esc(caption)}</p>`:"");
  }
  function msIndex(m) {
    const s = m.secondRead;
    const bySection = new Map();
    for(const row of m.index){ if(!bySection.has(row.section))bySection.set(row.section,[]); bySection.get(row.section).push(row); }
    const secRows = [...bySection.entries()].map(([section, rows]) => {
      const ok = rows.filter(r => r.present).length;
      const pct = rows.length ? `${((ok / rows.length) * 100).toFixed(0)}%` : "0%";
      const allOk = ok === rows.length;
      return `<div class="chk-row"><span class="chk-id">${esc(section)}</span><span class="chk-name">${esc(secShort(section))}</span><div class="chk-bar"><i style="width:${pct}"></i></div><span class="chk-cnt">${ok}/${rows.length}</span><span class="chk-badge${allOk?"":" miss"}">${allOk?T("匹配","Found"):T("缺失","Miss")}</span></div>`;
    }).join("");
    return `<div class="dash-grid ms" style="flex:1">
        <section class="dcard">
          <div class="dcard-head"><h3>${T("二审复核总体 (P1–P6)","Second-Read Audit (P1–P6)")}</h3><span class="chip blue">${esc(s.items)} ${T("条","items")} · ${esc(s.papers)} ${T("篇","papers")}</span></div>
          <div class="legend"><span><i class="key ok"></i>${T("确认","Confirmed")} (${esc(s.confirmed)})</span><span><i class="key minor"></i>${T("轻微","Minor")} (${esc(s.minor)})</span><span><i class="key major"></i>${T("严重","Major")} (${esc(s.major)})</span></div>
          <div class="pop-list" style="flex:1;justify-content:space-between">${s.populations.map(p => `<div class="pop-item">
            <div class="pop-top"><span class="pop-name"><span class="pop-id">${esc(p.id)}</span><span>${esc(popShort(p.id))}</span></span><span class="pop-counts"><b>${esc(p.confirmed)}</b> / ${esc(p.minor)} / <span class="${Number(p.major)>0?"maj":""}">${esc(p.major)}</span> · n=${esc(p.items)}</span></div>
            <div class="stack-lg"><i class="ok" style="width:${esc(p.confirmedWidth)}"></i><i class="minor" style="width:${esc(p.minorWidth)}"></i><i class="major" style="width:${esc(p.majorWidth)}"></i></div>
          </div>`).join("")}</div>
          <div class="dcard-foot"><span class="mini-pill teal">${T("人工金标准重叠","Human gold overlap")} (n=${esc(s.gold.items)}): ${esc(s.gold.agreement)}</span><a class="card-link" style="margin:0" href="#manuscript/secondread">${T("查看修正明细 →","Corrections →")}</a></div>
        </section>
        <section class="dcard">
          <div class="dcard-head"><h3>${T("章节数字逐字核验 (R1–R6)","Verbatim Checks (R1–R6)")}</h3><span class="badge ok">${esc(m.present)} / ${esc(m.checks)} ${T("通过","Found")}</span></div>
          <div class="sec-checks">${secRows}</div>
          <div class="dcard-foot"><span class="mini-pill">${T("冻结数据表 ↔ 正文逐字匹配","Frozen CSV/JSON ↔ manuscript text")}</span><span class="mini-pill teal">${esc(m.missing)} ${T("缺失","missing")}</span></div>
        </section>
      </div>
      <section class="below-fold">
        <p class="lead">${T(`每行由 <code class="expected">scripts/validate_manuscript_v4.py</code> 从冻结表推导，在 <code class="expected">${esc(m.file)}</code> 中逐字查找。`,`Each row is derived by <code class="expected">scripts/validate_manuscript_v4.py</code> from frozen tables and matched verbatim in <code class="expected">${esc(m.file)}</code>.`)}</p>
        ${[...bySection.entries()].map(([section, rows])=>`<section class="card gap"><h3>${esc(section)} · ${esc(X(m.sections.find(s=>s.id===section)?.title || ""))}</h3><p class="muted">${T(`${rows.length} 项检查 · ${rows.filter(r=>r.present).length} 项找到`,`${rows.length} checks · ${rows.filter(r=>r.present).length} found`)}</p>${table([T("检查","Check"),T("稿件中应出现的字符串","String searched in the Chinese manuscript"),T("在文中","In text"),T("来源表","Source tables"),T("查看","Open")], rows, r=>`<tr><td>${esc(r.label)}</td><td><code class="expected" lang="zh">${esc(r.expected)}</code></td><td>${r.present?badge(T("找到","Found"),"ok"):badge(T("缺失","Missing"),"bad")}</td><td class="muted">${esc(r.source)}</td><td>${msTabLink(r.tab)}</td></tr>`)}</section>`).join("")}
      </section>`;
  }
  function msSecondRead(m, host) {
    const s = m.secondRead;
    document.getElementById(host).innerHTML = `<div class="grid-2"><section class="card"><h3>${T("六个结论导向总体","Six conclusion-oriented populations")}</h3><p class="muted">${T(`${esc(s.items)} 条 · ${esc(s.papers)} 篇 · 审读者：`,`${esc(s.items)} items · ${esc(s.papers)} papers · reader: `)}${esc(s.reader)}</p>
      ${table(["P",T("结论","Conclusion"),T("总体","Population"),T("条目 / 篇","Items / papers"),T("确认 / 轻微 / 严重","Confirmed / minor / major"),T("严重占比","Major share"),T("总体外","Outside population"),T("字段错误","Field errors")], s.populations, p=>`<tr><td><strong>${esc(p.id)}</strong></td><td>${esc(p.conclusion)}</td><td>${esc(p.label)}</td><td>${esc(p.items)} / ${esc(p.papers)}</td><td>${esc(p.confirmed)} / ${esc(p.minor)} / ${esc(p.major)}${stack(p)}</td><td class="num">${esc(p.majorShare)}</td><td class="num">${esc(p.checkNo)}</td><td class="muted">${esc(p.fieldErrors)}</td></tr>`)}
      <p class="muted">${T(`"总体外"指 population_check 为 no 的条目（共 ${esc(s.checkNoTotal)} 条）：记录真实存在，但不属于抽样总体。${esc(s.reviewedClaims)} 条主张与 ${esc(s.reviewedMeasurements)} 条测量携带这些判定，打开记录可见。`,`“Outside population” counts items with population_check = no (${esc(s.checkNoTotal)} in total): the record is real but not part of the sampled population. ${esc(s.reviewedClaims)} claims and ${esc(s.reviewedMeasurements)} measurements carry these verdicts; open a record to see them.`)}</p></section>
      <section class="card"><h3>${T("与人工金标准的一致","Agreement with human gold")} ${badge(T("人工重叠","Human overlap"),"ok")}</h3><p class="muted">${T(`${esc(s.gold.items)} 条与 30 篇人工金标准重叠`,`${esc(s.gold.items)} items overlap the 30-paper human gold standard`)}</p>
      <div class="metrics inline"><div class="metric"><b>${esc(s.gold.agreement)}</b><span>${T("判定一致（同旗或同收）","Same decision (both flag or both accept)")}</span></div><div class="metric"><b>${esc(s.gold.bothFlag)} + ${esc(s.gold.bothAccept)}</b><span>${T("同旗 · 同收","Both flag · both accept")}</span></div></div>
      <table><tbody><tr><td>${T("模型旗、人工收","Model flags, human accepts")}</td><td class="num">${esc(s.gold.modelOnly)}</td></tr><tr><td>${T("人工旗、模型收","Human flags, model accepts")}</td><td class="num">${esc(s.gold.humanOnly)}</td></tr></tbody></table>
      <p class="lead gap">${T("二审是模型而非人工标注；决定结论的三张表另经作者逐行核对（","The second reader is a model, not a human annotator. The three decisive tables were also checked row by row by the author (")}${msTabLink("author")}${T("）。",").")}</p></section></div>
      <section class="gap"><h3>${T(`${esc(s.corrections)} 条修正`,`${esc(s.corrections)} corrections`)}</h3><p class="muted">${T("原始提取保持可见，修正并列展示。","The original extraction stays visible; corrections are shown beside it.")}</p><div class="toolbar">${select(T("总体","Population"),"ms-population",s.populations.map(p=>p.id),msPopulation,T("全部总体","All populations"))}</div><div id="ms-corrections"></div></section>`;
    const rows = s.correctionRows.filter(r=>!msPopulation || r.population===msPopulation);
    paginate(rows, r=>`<tr><td>${recordCell(r.record, r.paper+" · "+r.item)}${r.evidenceIndex!==""?`<div class="muted">${T("证据条目 ","evidence item ")}${esc(r.evidenceIndex)}</div>`:""}</td><td>${badge(r.population,"neutral")}</td><td>${badge(r.verdictLabel,reviewTone(r.verdict))}<div class="muted">${T("置信度 ","confidence ")}${esc(r.confidence)}</div></td><td>${esc(r.check)}</td><td><code class="expected">${esc(r.actions)}</code></td><td>${r.note?N(r.note):dash()}</td></tr>`, [T("记录","Record"),T("总体","Population"),T("判定","Verdict"),T("总体内","In population"),T("修正动作","Correction actions"),T("审读备注","Reader note")], "ms-corrections");
    document.getElementById("ms-population").onchange = e => { msPopulation = e.target.value; page = 0; refresh(); };
  }
  function msRecall(m, host) {
    const r = m.recall;
    document.getElementById(host).innerHTML = `<div class="cards three"><section class="card"><span class="card-tag">${T("R1 · 漏提 L4 证据","R1 · Missed L4 evidence")}</span><span class="big plain">${esc(r.r1.yes)} ${T("篇","papers")}</span><p>${T(`${esc(r.r1.candidateRows)} 行候选 / ${esc(r.r1.papers)} 篇（全文提及物种分辨探针且有本文工作标记，但未记录 L4）；${esc(r.r1.judged)} 行已判定。`,`${esc(r.r1.candidateRows)} candidates in ${esc(r.r1.papers)} papers (full text mentions a species-resolved probe with own-work markers but no L4 claim was recorded); ${esc(r.r1.judged)} judged.`)}</p>
      <table><tbody>${r.r1.byProbe.map(p=>`<tr><td>${esc(nice(p.probe))}</td><td class="num">${esc(p.rows)}</td></tr>`).join("")}</tbody></table></section>
      <section class="card"><span class="card-tag">${T("R2 · 漏提 ΔΦ–势垒对","R2 · Missed ΔΦ–barrier pairs")}</span><span class="big plain">${T(`${esc(r.r2.yes)} 篇 · ${esc(r.r2.pairsAdded)} 体系`,`${esc(r.r2.yes)} papers · ${esc(r.r2.pairsAdded)} systems`)}</span><p>${T(`${esc(r.r2.candidatePapers)} 篇候选全文同时含功函数与势垒值（${esc(r.r2.partiallyExtracted)} 篇部分提取）；模型认为 ${esc(r.r2.yes)} 篇可配对，作者确认仅 ${esc(m.author.r2.pairable)} 对（${esc(m.author.r2.pairablePapers)} 篇）为动力学势垒，见`,`${esc(r.r2.candidatePapers)} candidate papers print both a work function and a barrier (${esc(r.r2.partiallyExtracted)} partially extracted). The model found pairable values in ${esc(r.r2.yes)} papers; the author confirmed only ${esc(m.author.r2.pairable)} pairs (${esc(m.author.r2.pairablePapers)} papers) as kinetic barriers. See `)}${msTabLink("author")}${T("。",".")}</p></section>
      <section class="card"><span class="card-tag">${T("R3 · 近重复材料键","R3 · Near-duplicate keys")}</span><span class="big plain">${esc(r.r3.nearDuplicates)} ${T("对","pairs")}</span><p>${T("仅拼写差异的 system_key；合并后 K2 由 531 变为 527 对，见","system_key pairs differing only in spelling; merging moves K2 from 531 to 527 pairs. See ")}${msTabLink("k2","K2")}${T("。",".")}</p></section></div>
      <section class="gap"><h3>${T("召回判定","Recall verdicts")}</h3><p class="muted">${T('每行一个候选；"总体内 = yes" 表示漏提项确实存在。',"One row per candidate; “In population = yes” means the missed item exists in the paper.")}</p><div id="ms-recall-rows"></div></section>`;
    paginate(r.verdicts, v=>`<tr><td>${paperLink(v.paper)}</td><td>${badge(v.population,"neutral")}</td><td>${esc(nice(v.item))}</td><td>${v.check==="yes"?badge(T("是 · 确有漏提","Yes · missed item found"),"warn"):badge(v.check==="no"?no():v.check,"neutral")}</td><td>${esc(v.confidence)}</td><td>${v.note?N(v.note):dash()}</td></tr>`, [T("论文","Paper"),T("轮次","Sweep"),T("探针 / 体系","Probe / system"),T("总体内","In population"),T("置信度","Confidence"),T("审读备注","Reader note")], "ms-recall-rows");
  }
  function msAuthor(m) {
    const a = m.author, note = r => r.note ? N(r.note) : omitted();
    return `<p class="lead">${esc(a.reader)}${T("。这三张表决定结论一与结论二，作者对照 PDF 页逐行核对。",". These three tables decide conclusions 1 and 2; the author checked each row against the PDF page.")}</p>
      <div class="cards three"><section class="card"><span class="card-tag">${T("T15 · L4 降级","T15 · L4 demotions")}</span><span class="big plain">${esc(a.p1.agree)} / ${esc(a.p1.items)} ${T("同意","agree")}</span><p>${T(`作者同意全部模型降级；${esc(a.p1.levelMatches)} 条等级与模型一致。`,`The author agrees with every model demotion; the level matches in ${esc(a.p1.levelMatches)} items.`)}</p></section>
      <section class="card"><span class="card-tag">${T("T14 · 召回的 ΔΦ–势垒对","T14 · Recalled ΔΦ–barrier pairs")}</span><span class="big plain">${esc(a.r2.pairable)} / ${esc(a.r2.systems)} ${T("可配对","pairable")}</span><p>${T(`${esc(a.r2.systems)} 个体系 / ${esc(a.r2.papers)} 篇；${esc(a.r2.pairable)} 对（${esc(a.r2.pairablePapers)} 篇）为动力学迁移势垒。`,`${esc(a.r2.systems)} systems in ${esc(a.r2.papers)} papers; ${esc(a.r2.pairable)} pairs (${esc(a.r2.pairablePapers)} papers) are kinetic migration barriers.`)}</p><table><tbody>${a.r2.rejected.map(x=>`<tr><td>${esc(nice(x.reason))}</td><td class="num">${esc(x.n)}</td></tr>`).join("")}</tbody></table></section>
      <section class="card"><span class="card-tag">${T("T16 · 原 20 对的势垒定义","T16 · Barrier definition, original 20")}</span><span class="big plain">${esc(a.r3.regexAgrees)} / ${esc(a.r3.pairs)} ${T("正则=作者","regex = author")}</span><p>${T("作者类别：","Author kind: ")}${a.r3.kind.map(x=>`${esc(nice(x.kind))} ${esc(x.n)}`).join(" · ")}${T("；自有值：","; own values: ")}${a.r3.ownKind.map(x=>`${esc(nice(x.kind))} ${esc(x.n)}`).join(" · ")}${T(`；势垒值修正 ${esc(a.r3.yCorrected)}，ΔΦ 方法修正 ${esc(a.r3.xMethodCorrected)}，图文冲突 ${esc(a.r3.valueConflicts)}。`,`; barrier values corrected ${esc(a.r3.yCorrected)}, ΔΦ method corrected ${esc(a.r3.xMethodCorrected)}, figure–text conflicts ${esc(a.r3.valueConflicts)}.`)}</p></section></div>
      <section class="card gap"><h3>${T("T15 · L4 降级","T15 · L4 demotions")}（${a.l4Demotions.length}）</h3>${table([T("记录","Record"),T("证据条目","Evidence item"),T("模型等级","Model level"),T("作者判定","Author verdict"),T("同意","Agrees"),T("作者等级","Author level"),T("作者备注","Author note")], a.l4Demotions, r=>`<tr><td>${recordCell(r.record, r.key)}</td><td class="num">${esc(r.evidenceIndex)}</td><td>${badge(r.modelLevel,"neutral")}</td><td>${esc(X(r.verdict))}</td><td>${r.agrees?badge(yes(),"ok"):badge(no(),"bad")}</td><td>${badge(r.authorLevel,"neutral")}</td><td>${note(r)}</td></tr>`)}</section>
      <section class="card gap"><h3>${T("T14 · 召回对","T14 · Recalled pairs")}（${a.recallPairs.length}）</h3>${table([T("论文","Paper"),T("体系","System"),T("ΔΦ 表达","ΔΦ expression"),T("势垒 (eV)","Barrier (eV)"),T("作者判定","Author verdict"),T("可配对","Pairable"),T("原因","Reason"),T("作者备注","Author note")], a.recallPairs, r=>`<tr><td>${paperLink(r.paper)}</td><td>${esc(r.system)}</td><td class="num">${esc(r.deltaPhi)}</td><td class="num">${esc(r.barrier)}</td><td>${esc(X(r.verdict))}</td><td>${r.pairable?badge(yes(),"ok"):badge(no(),"warn")}</td><td>${esc(nice(r.reason))}</td><td>${note(r)}</td></tr>`)}</section>
      <section class="card gap"><h3>${T("T16 · 原 20 对势垒类别","T16 · Original 20 pairs, barrier kind")}（${a.registryKinds.length}）</h3>${table([T("论文","Paper"),T("体系","System"),T("正则类别","Regex kind"),T("作者类别","Author kind"),"ΔΦ (eV)",T("势垒 (eV)","Barrier (eV)"),T("方法","Method"),T("作者势垒","Author barrier"),T("冲突","Conflict"),T("改判理由","Override reason"),T("作者备注","Author note")], a.registryKinds, r=>`<tr><td>${paperLink(r.paper)}</td><td>${esc(r.system)}</td><td>${esc(nice(r.regexKind))}</td><td>${badge(nice(r.authorKind), r.authorKind==="kinetic"?"":"warn")}</td><td class="num">${esc(r.x)}</td><td class="num">${esc(r.y)}</td><td>${esc(r.method)}${r.xMethodAuthor!=="—"?`<div class="muted">${T("作者：","author: ")}${N(r.xMethodAuthor)}</div>`:""}</td><td class="num">${esc(r.yAuthor)}</td><td>${r.conflict?`${esc(r.conflict)} → ${esc(r.conflictAlt)}`:"—"}</td><td>${r.override?N(r.override):"—"}</td><td>${note(r)}</td></tr>`)}</section>`;
  }
  function msK1(m) {
    const k = m.k1, b = k.b1;
    return `<p class="lead">${T(`K1 追问代理探测器审计在二审后还剩多少。V0 即<a class="ref" href="#audit">证据审计</a>中的规则审计；V1a 纠正 ${esc(k.flipped)} 条翻转向；V1b 再施加 ${esc(k.p1LevelCorrections)} 条 L4 等级修正；V2 加入召回。`,`K1 asks how much of the surrogate-detector audit survives the second read. V0 is the rule-based audit in <a class="ref" href="#audit">Audit</a>; V1a corrects ${esc(k.flipped)} flipped flags; V1b also applies ${esc(k.p1LevelCorrections)} L4 level corrections; V2 adds recall.`)}</p>
      ${table([T("视图","View"),T("代理条目 / 指示条目","Surrogate / indicator items"),T("占比","Share"),T("代理篇 / 主张","Surrogate papers / claims"),T("降级主张","Downgraded claims"),T("全代理主张","All-surrogate claims"),T("自有宣告 L0–L4","Own declared L0–L4"),T("自有校正 L0–L4","Own corrected L0–L4"),T("L4 主张（篇）","L4 claims (papers)"),T("L4 证据 / 严格","L4 items / strict"),T("召回补 L4","Recall-added L4")], k.views, v=>`<tr><td>${esc(nice(v.view))}</td><td class="num">${esc(v.surrogate)}</td><td class="num">${esc(v.share)}</td><td class="num">${esc(v.surrogatePapers)} / ${esc(v.surrogateClaims)}</td><td class="num">${esc(v.downgraded)}</td><td class="num">${esc(v.allSurrogate)}</td><td class="num">${esc(v.declared)}</td><td class="num">${esc(v.corrected)}</td><td class="num">${esc(v.l4Claims)} (${esc(v.l4Papers)})</td><td class="num">${esc(v.l4Items)} / ${esc(v.l4Strict)}</td><td class="num">${esc(v.recallAdded)}</td></tr>`)}
      <div class="grid-2 gap"><section class="card"><h3>${T("结论一 · 文献层面 (B1)","Conclusion 1 · paper level (B1)")}</h3><div class="metrics inline"><div class="metric"><b>${esc(b.l3ShareDeclared)} → ${esc(b.l3ShareCorrected)}</b><span>${T("最佳主张达 L3/L4 的文献占比","Papers whose best claim is L3/L4")} · CI ${esc(b.l3CiDeclared)} → ${esc(b.l3CiCorrected)}</span></div><div class="metric"><b class="warn">${esc(b.papersLosingL3)} · ${esc(b.papersLosingL4)}</b><span>${T("失去 L3+ 的篇数 · 失去 L4 的篇数","Papers losing L3+ · losing L4")}</span></div></div>
      <table><thead><tr><th scope="col">${T("每篇最佳等级","Best level per paper")}</th>${b.bestDeclared.map(x=>`<th scope="col">${esc(x.level)}</th>`).join("")}</tr></thead><tbody><tr><td>${T("宣告","Declared")}</td>${b.bestDeclared.map(x=>`<td class="num">${esc(x.papers)}</td>`).join("")}</tr><tr><td>${T("校正","Corrected")}</td>${b.bestCorrected.map(x=>`<td class="num">${esc(x.papers)}</td>`).join("")}</tr></tbody></table>
      <p class="muted">${T(`${esc(b.allSurrogateClaims)} 条主张（${esc(b.allSurrogatePapers)} 篇）完全依赖代理探测器。L2+ 主张 ${esc(b.l2Declared)} → ${esc(b.l2Corrected)}；正向占比 ${esc(b.forwardDeclared)} → ${esc(b.forwardCorrected)}：语料层面的机理图景不变。`,`${esc(b.allSurrogateClaims)} claims (${esc(b.allSurrogatePapers)} papers) rest entirely on surrogate detectors. L2+ claims ${esc(b.l2Declared)} → ${esc(b.l2Corrected)}; forward share ${esc(b.forwardDeclared)} → ${esc(b.forwardCorrected)}: the corpus-level mechanism does not move.`)}</p></section>
      <section class="card"><h3>${T("L3+ 主张 · 按受体家族","L3+ claims by acceptor family")}</h3>${table([T("家族","Family"),T("L3+ 宣告","L3+ declared"),T("L3+ 校正","L3+ corrected"),T("变化","Change"),T("宣告 L0–L4","Declared L0–L4"),T("校正 L0–L4","Corrected L0–L4")], k.families, f=>`<tr><td>${esc(nice(f.family))}</td><td class="num">${esc(f.l3Declared)}</td><td class="num">${esc(f.l3Corrected)}</td><td class="num">${esc(f.change)}</td><td class="num muted">${esc(f.declared)}</td><td class="num muted">${esc(f.corrected)}</td></tr>`)}<p class="muted">${T("规则代理校正（V0）；L3+ 很少的家族相对变化会被放大。","Rule-based surrogate correction (V0). Families with few L3+ claims show large relative changes.")}</p></section></div>`;
  }
  function msK2(m) {
    const k = m.k2, keys = m.recall.r3.keys;
    return `<p class="lead">${T("K2 追问同一供体|受体对是否被多篇文献研究；结论不依赖二审，也不依赖键的拼写。","K2 asks whether the same donor|acceptor pair is studied by more than one paper. The answer depends neither on the second read nor on key spelling.")}</p>
      ${table([T("视图","View"),T("自有主张","Own claims"),T("对数","Pairs"),T("单篇对","Single-paper"),T("多篇对","Multi-paper"),T("单篇占比","Single-paper share"),T("方向冲突","Direction conflicts"),T("冲突键","Conflict keys"),T("改向 / 重键主张","Redirected / rekeyed"),T("合并键","Merged keys")], k.views, v=>`<tr><td>${esc(nice(v.view))}</td><td class="num">${esc(v.ownClaims)}</td><td class="num">${esc(v.pairs)}</td><td class="num">${esc(v.single)}</td><td class="num">${esc(v.multi)}</td><td class="num">${esc(v.singleShare)}</td><td class="num">${esc(v.conflicts)}</td><td class="muted">${esc(v.conflictKeys)}</td><td class="num">${esc(v.redirected)} / ${esc(v.rekeyed)}</td><td class="muted">${esc(v.merges)}</td></tr>`)}
      <section class="card gap"><h3>${T("对键定义的敏感性","Sensitivity to the key definition")}</h3>${table([T("键定义","Key definition"),T("对数","Pairs"),T("单篇","Single-paper"),T("多篇","Multi-paper"),T("单篇占比","Single-paper share"),T("每对最多篇数","Max papers per pair")], keys, x=>`<tr><td>${esc(x.definition)}</td><td class="num">${esc(x.pairs)}</td><td class="num">${esc(x.single)}</td><td class="num">${esc(x.multi)}</td><td class="num">${esc(x.singleShare)}</td><td class="num">${esc(x.maxPapers)}</td></tr>`)}<p class="muted">${T(`只有按受体家族合并（donor|acceptor_family）才显著改变占比，而那种键已不再标识材料。方向冲突与重复对见<a class="ref" href="#audit">证据审计</a>。`,`Only collapsing acceptors to their family (donor|acceptor_family) changes the share materially, and that key no longer identifies a material. Direction conflicts and replicated pairs are in <a class="ref" href="#audit">Audit</a>.`)}</p></section>`;
  }
  function k3Scatter(k) {
    return `<div class="plot"><svg viewBox="0 0 560 340" role="img" aria-label="${T("34 个功函数差与势垒配对，按物理分组着色","34 ΔΦ–barrier pairs coloured by physical group")}">
      ${k.yTicks.map(t=>`<line class="grid" x1="60" x2="510" y1="${esc(t.at)}" y2="${esc(t.at)}"/><text x="46" y="${esc(t.at)}" text-anchor="end" dominant-baseline="middle">${esc(t.label)}</text>`).join("")}
      <line class="axis" x1="60" y1="50" x2="60" y2="280"/><line class="axis" x1="60" y1="280" x2="510" y2="280"/>
      ${k.xTicks.map(t=>`<text x="${esc(t.at)}" y="302" text-anchor="middle">${esc(t.label)}</text>`).join("")}
      ${k.points.map(p=>`<circle class="${esc(p.group.toLowerCase())}${p.highPhi?" hi":""}" cx="${esc(p.cx)}" cy="${esc(p.cy)}" r="5"><title>${esc(p.title)}</title></circle>`).join("")}
      <text x="280" y="330" text-anchor="middle">|ΔΦ| (eV)</text><text x="16" y="170" text-anchor="middle" transform="rotate(-90 16 170)">${T("报告势垒 (eV)","Reported barrier (eV)")}</text></svg></div>
      <div class="legend">${k.groups.map(g=>`<span><i class="key ${esc(g.id.toLowerCase())}"></i>${esc(g.id)} · ${esc(g.pairs)} ${T("对","pairs")}</span>`).join("")}<span><i class="key hi"></i>${T("Φ &gt; 9 eV 氢化氧化物模型","Φ &gt; 9 eV hydrogenated-oxide model")}</span></div>`;
  }
  function msK3(m) {
    const k = m.k3, w = k.withinPaper;
    return `<p class="lead">${T("K3 追问 |ΔΦ| 是否随报告的氢迁移势垒变化；答案取决于哪些对算作动力学势垒。全部视图并列展示。ρ 为 Spearman；区间为文献聚类自助；p 为置换检验。","K3 asks whether |ΔΦ| tracks the reported H-migration barrier. The answer depends on which pairs count as kinetic barriers, so every view is shown. ρ is Spearman; CIs are paper-cluster bootstraps; p is a permutation test.")}</p>
      <div class="grid-2"><section class="card"><h3>${T("全部 34 个候选对","All 34 candidate pairs")} ${badge(T("无回归线","No regression line"),"neutral")}</h3><p class="muted">${T("20 原始（登记）+ 14 模型召回；颜色 = 四列物理分组","20 original (registry) + 14 model-recalled; colour = four-column physical grouping")}</p>${k3Scatter(k)}
      <table><tbody>${k.groups.map(g=>`<tr><td><strong>${esc(g.id)}</strong> <span class="muted">${esc(g.name)}</span></td><td>${esc(X(g.definition))}</td></tr>`).join("")}</tbody></table></section>
      <section class="card"><h3>${T("文献内方向","Within-paper direction")}</h3><div class="metrics inline"><div class="metric"><b>${esc(w.concordant)} / ${esc(w.papers)}</b><span>${T(`≥2 自有动力学对的文献中 |ΔΦ| 大者势垒亦大 · 符号检验 p = ${esc(w.p)}`,`Papers with ≥2 own kinetic pairs where larger |ΔΦ| goes with the larger barrier · sign test p = ${esc(w.p)}`)}</span></div><div class="metric"><b>${esc(k.control.rho)}</b><span>${T(`对照：ΔG_H* vs 势垒 · ${esc(k.control.n)} 对 / ${esc(k.control.papers)} 篇 · CI ${esc(k.control.ci)}`,`Control: ΔG_H* vs barrier · ${esc(k.control.n)} pairs / ${esc(k.control.papers)} papers · CI ${esc(k.control.ci)}`)}</span></div></div>
      ${table([T("论文","Paper"),T("对数","Pairs"),T("来源","Origin"),T("文献内 ρ","Within-paper ρ"),T("方向一致","Concordant")], w.rows, r=>`<tr><td>${paperLink(r.paper)}</td><td class="num">${esc(r.pairs)}</td><td>${esc(r.origin)}</td><td class="num">${esc(r.rho)}</td><td>${r.concordant?badge(yes(),"ok"):badge(no(),"warn")}</td></tr>`)}
      <p class="muted">${T(`两处图文冲突取另一值时：${esc(w.altValues)}；作者定义核查前为 ${esc(w.v3View)}，模型配对下为 ${esc(w.modelView)}。`,`With the alternative value for the two figure–text conflicts: ${esc(w.altValues)}. Before the author's definition check: ${esc(w.v3View)}; under the model's pairing: ${esc(w.modelView)}.`)}</p>
      <h4>${T("ΔΦ 的符号","Sign of ΔΦ")}</h4><p class="muted">${T(`${esc(k.signs.recovered)} 对可恢复符号（供体高 ${esc(k.signs.donorHigher)}，受体高 ${esc(k.signs.acceptorHigher)}）；${esc(k.signs.records)} 条功函数记录中 ${esc(k.signs.withDirection)} 条指明哪侧更高。幅值关系不能读作带符号驱动力。`,`${esc(k.signs.recovered)} pairs have a recoverable sign (donor higher ${esc(k.signs.donorHigher)}, acceptor higher ${esc(k.signs.acceptorHigher)}); of ${esc(k.signs.records)} work-function records, ${esc(k.signs.withDirection)} state which side is higher. The magnitude relation cannot be read as a signed driving force.`)}</p></section></div>
      <section class="card gap"><h3>${T("物理分组视图","Physically grouped views")}</h3><p class="muted">${T("四列分类（模型状态 · 路径类型 · 方向 · 能量量）；n &lt; 5 的组只报 n。","Four-column classification (model state · path type · direction · energy quantity); groups with n &lt; 5 report n only.")}</p>${viewTable(k.groupViews)}</section>
      <section class="card gap"><h3>${T(`全部 ${k.views.length} 个重算视图`,`All ${k.views.length} recomputed views`)}</h3><p class="muted">${T("V0 冻结 v3 对 → V2 模型召回 → V3 作者确认召回 → V4 作者判定势垒类别。","V0 frozen v3 pairs → V2 model recall → V3 author-confirmed recall → V4 author-judged barrier kind.")}</p>${viewTable(k.views, T("带 suggested 标签的八行即稿件正文表所印视图；置换 p 仅供完备，稿件报告区间。","Rows with a suggested label are the eight views printed in the manuscript table. Permutation p is shown for completeness; the manuscript reports intervals."))}</section>
      <div class="grid-2 gap"><section class="card"><h3>${T("逐篇剔除 · V1 仅 DFT","Leave one paper out · V1 DFT only")}</h3>${table([T("剔除文献","Dropped paper"),T("剩余对数","Pairs left"),"ρ"], k.leaveOneOut, r=>`<tr><td>${paperLink(r.dropped)}</td><td class="num">${esc(r.n)}</td><td class="num">${esc(r.rho)}</td></tr>`)}</section>
      <section class="card"><h3>${T("分类计数","Classification counts")}</h3>${Object.entries(k.classification).map(([col, rows])=>`<div class="class-row"><strong>${esc(nice(col))}</strong>${rows.map(x=>`<span>${esc(nice(x.value))} <b>${esc(x.n)}</b></span>`).join("")}</div>`).join("")}</section></div>
      <section class="card gap"><h3>${T("配对明细（34）","Pair table (34)")}</h3>${table([T("配对","Pair"),T("组","Group"),"|ΔΦ| (eV)",T("势垒 (eV)","Barrier (eV)"),T("方法","Method"),T("来源","Origin"),T("势垒类别 · 核查","Barrier kind · check"),T("模型状态","Model state"),T("路径","Path"),T("方向","Direction"),T("能量量","Energy quantity"),T("置信度","Confidence"),T("标记","Flags")], k.points, p=>`<tr><td>${paperLink(p.paper)} · ${esc(p.system)}</td><td>${badge(p.group, p.group==="G1"?"":"neutral")}</td><td class="num">${esc(p.x)}</td><td class="num">${esc(p.y)}</td><td>${esc(p.method)}</td><td>${esc(p.origin)}</td><td>${esc(nice(p.barrierKind))}<div class="muted">${esc(p.humanCheck)}</div></td><td>${esc(nice(p.modelState))}</td><td>${esc(nice(p.pathType))}</td><td>${esc(p.direction)}</td><td>${esc(p.energyQuantity)}</td><td>${esc(p.confidence)}</td><td>${p.inOriginal20?badge(T("原 20","Original 20"),"neutral"):""}${p.inV4Main?badge(T("V4 主","V4 main")):""}${p.highPhi?badge("Φ > 9 eV","warn"):""}${p.conflict?badge(p.conflict,"warn"):""}${noteCell(p.note)}</td></tr>`)}</section>`;
  }
  function msR6(m, host) {
    const h = m.r6.her, e = m.r6.ef;
    document.getElementById(host).innerHTML = `<p class="lead">${T(`结论三追问溢流材料能否跨文献排名。文献内溢流体系均优于自身参比（${esc(h.inPaperWins)} 篇；增强因子全 &gt; 1）；跨文献时同一材料几乎从未在相同条件下被测第二次。`,`Conclusion 3 asks whether spillover materials can be ranked across papers. Within a paper the spillover system beats its own reference (${esc(h.inPaperWins)} papers; all enhancement factors &gt; 1); across papers the same material is almost never measured twice under the same conditions.`)}</p>
      <div class="grid-2"><section class="card"><h3>${T("HER 过电位","HER overpotential")}</h3><p class="muted">${T(`${esc(h.total)} 条测量 → 二审 ${esc(h.secondRead)}（排除 ${esc(h.excluded)}，修正 ${esc(h.corrected)}）→ 保留 ${esc(h.kept)} 条注明电流密度`,`${esc(h.total)} measurements → ${esc(h.secondRead)} second-read (${esc(h.excluded)} excluded, ${esc(h.corrected)} corrected) → ${esc(h.kept)} kept with a stated current density`)}</p>
      ${table([T("电解液","Electrolyte"),"j (mA cm⁻²)",T("行 / 篇","Rows / papers"),T("溢流 / 参比行","Spillover / reference rows"),T("η 最小/中位/最大 (mV)","η min / median / max (mV)"),"IQR",T("含池内参比篇","Papers with in-cell reference"),T("溢流胜出","Spillover wins"),T("增益中位/最大 (mV)","Gain median / max (mV)"),T("同材料 ≥2 篇","Same material ≥2 papers"),T("不同体系","Distinct systems")], h.strata, s=>`<tr><td>${esc(s.electrolyte)}</td><td class="num">${esc(s.j)}</td><td class="num">${esc(s.rows)} / ${esc(s.papers)}</td><td class="num">${esc(s.spilloverRows)} / ${esc(s.referenceRows)}</td><td class="num">${esc(s.range)}</td><td class="num">${esc(s.iqr)}</td><td class="num">${esc(s.inCell)}</td><td class="num">${esc(s.wins)}</td><td class="num">${esc(s.gain)}</td><td class="num">${esc(s.sameMaterial)}</td><td class="num">${esc(s.systems)}</td></tr>`)}
      <p class="muted">${T(`${esc(h.strataWith3)} 个分层含 3 篇以上；层内同材料被 ≥2 篇测量：${esc(h.sameMaterial)}。`,`${esc(h.strataWith3)} strata contain 3 or more papers; same material measured by ≥2 papers within a stratum: ${esc(h.sameMaterial)}.`)}</p>
      <h4>${T("层间供体排名一致性","Donor ranking agreement between strata")}</h4>${table([T("层 A","Stratum A"),T("层 B","Stratum B"),T("共同供体","Common donors"),"Spearman ρ",T("供体","Donors")], h.donorAgreement, d=>`<tr><td>${esc(d.a)}</td><td>${esc(d.b)}</td><td class="num">${esc(d.common)}</td><td class="num">${esc(d.rho)}</td><td class="muted">${esc(d.donors)}</td></tr>`)}</section>
      <section class="card"><h3>${T("增强因子","Enhancement factor")}</h3><p class="muted">${T(`${esc(e.total)} 条测量 → 二审 ${esc(e.secondRead)}（排除 ${esc(e.excluded)}）→ 保留 ${esc(e.kept)} 条可识别参比`,`${esc(e.total)} measurements → ${esc(e.secondRead)} second-read (${esc(e.excluded)} excluded) → ${esc(e.kept)} kept with an identified reference`)}</p>
      ${table([T("应用","Application"),T("参比类型","Reference type"),T("行 / 篇","Rows / papers"),T("EF 最小/中位/最大","EF min / median / max"),"EF > 1",T("不同体系","Distinct systems"),T("同材料 ≥2 篇","Same material ≥2 papers"),T("家族","Families")], e.strata, s=>`<tr><td>${esc(nice(s.application))}</td><td>${esc(nice(s.referenceType))}</td><td class="num">${esc(s.rows)} / ${esc(s.papers)}</td><td class="num">${esc(s.range)}</td><td class="num">${esc(s.gt1Share)}</td><td class="num">${esc(s.systems)}</td><td class="num">${esc(s.sameMaterial)}</td><td class="num">${esc(s.families)}</td></tr>`)}
      <p class="muted">${T(`${esc(e.strataCount)} 个分层含 3 篇以上；${esc(e.sameMaterialStrata)} 个分层含双篇同材料。保留行的参比类型：`,`${esc(e.strataCount)} strata with 3 or more papers; ${esc(e.sameMaterialStrata)} stratum has a material measured by two papers. Reference types in kept rows: `)}${e.referenceTypes.map(t=>`${esc(nice(t.type))} ${esc(t.n)}`).join(" · ")}${T("。",".")}</p></section></div>
      <section class="gap"><h3>${T(`保留的 HER 行（${esc(h.kept)}）`,`Kept HER rows (${esc(h.kept)})`)}</h3><p class="muted">${T("每行是一条含页码与引文的测量记录。","Each row is a measurement record with its page and quote.")}</p><div id="ms-her-rows"></div></section>
      <section class="gap"><h3>${T(`保留的增强因子行（${esc(e.kept)}）`,`Kept enhancement-factor rows (${esc(e.kept)})`)}</h3><div id="ms-ef-rows"></div></section>`;
    const role = r => r.reference ? badge(T("参比","Reference"),"neutral") : badge(T("溢流","Spillover"));
    document.getElementById("ms-her-rows").innerHTML = table([T("记录","Record"),T("体系","System"),T("家族","Family"),"η",T("电解液","Electrolyte"),"j (mA cm⁻²)",T("角色","Role"),T("二审","Second read")], h.rows, r=>`<tr><td>${recordCell(r.record)}</td><td>${esc(r.system)}</td><td>${esc(nice(r.family))}</td><td class="num">${esc(r.value)}</td><td>${esc(r.electrolyte)}</td><td class="num">${esc(r.j)}</td><td>${role(r)}</td><td>${esc(nice(r.status))}</td></tr>`, "scroll");
    document.getElementById("ms-ef-rows").innerHTML = table([T("记录","Record"),T("体系","System"),T("家族","Family"),"EF",T("应用","Application"),T("参比类型","Reference type"),T("参比体系","Reference system"),T("二审","Second read")], e.rows, r=>`<tr><td>${recordCell(r.record)}</td><td>${esc(r.system)}</td><td>${esc(nice(r.family))}</td><td class="num">${esc(r.value)}</td><td>${esc(nice(r.application))}</td><td>${esc(nice(r.referenceType))}</td><td>${esc(r.referenceSystem)}</td><td>${esc(nice(r.status))}</td></tr>`, "scroll");
  }
  function manuscriptView(tab) {
    const m = D.manuscript, s = m.secondRead, tabs = msTabs();
    msTab = tabs.some(t=>t[0]===tab) ? tab : "index";
    main.innerHTML = `<div class="dash-wrap"><div class="dash-screen">
      <div class="kpi-row">
        <div class="kpi-card"><div class="kpi-top"><span class="kpi-val teal">${esc(m.present)} / ${esc(m.checks)}</span><span class="mini-pill teal">${T("全部匹配","100% Found")}</span></div><span class="kpi-label">${T("核心数字核验","Headline checks")}</span></div>
        <div class="kpi-card"><div class="kpi-top"><span class="kpi-val">${esc(s.items)}</span><span class="mini-pill blue">${esc(s.confirmedShare)} ${T("确认","OK")}</span></div><span class="kpi-label">${T("二审复核条目","Second-read items")}</span></div>
        <div class="kpi-card"><div class="kpi-top"><span class="kpi-val warn">${esc(s.corrections)}</span><span class="mini-pill amber">${esc(s.checkNoTotal)} ${T("总体外","outside")}</span></div><span class="kpi-label">${T("并列修正条目","Corrections")}</span></div>
        <div class="kpi-card"><div class="kpi-top"><span class="kpi-val">${esc(m.recall.r1.yes)} + ${esc(m.recall.r2.yes)}</span><span class="mini-pill">${T("L4 / ΔΦ–势垒","L4 / ΔΦ–barrier")}</span></div><span class="kpi-label">${T("定向召回新增篇","Recall papers")}</span></div>
      </div>
      <div class="ms-tabs-slim" role="group" aria-label="${T("稿件核对分区","Manuscript sections")}">${tabs.map(([id,label])=>`<a href="#manuscript/${id}" aria-current="${msTab===id?"page":"false"}">${esc(label)}</a>`).join("")}</div>
      <div id="ms-results" style="display:flex;flex-direction:column;flex:1"></div>
    </div></div>`;
    const host = "ms-results", el = document.getElementById(host);
    if(msTab==="index") el.innerHTML = msIndex(m);
    else if(msTab==="secondread") msSecondRead(m, host);
    else if(msTab==="recall") msRecall(m, host);
    else if(msTab==="author") el.innerHTML = msAuthor(m);
    else if(msTab==="k1") el.innerHTML = msK1(m);
    else if(msTab==="k2") el.innerHTML = msK2(m);
    else if(msTab==="k3") el.innerHTML = msK3(m);
    else msR6(m, host);
  }
  /* ---------- 页面外框（导航、搜索框、页脚、弹窗按钮）的双语文字 ---------- */
  function applyChrome() {
    document.documentElement.lang = lang === "en" ? "en" : "zh";
    for (const el of document.querySelectorAll("[data-en]")) {
      if (el.dataset.zh === undefined) el.dataset.zh = el.textContent;
      el.textContent = lang === "en" ? el.dataset.en : el.dataset.zh;
    }
    const search = document.getElementById("global-search");
    search.placeholder = T("搜索记录…","Search records…");
    document.getElementById("close-dialog").setAttribute("aria-label", T("关闭","Close"));
    const toggle = document.getElementById("lang-toggle");
    toggle.textContent = T("EN","中文");
    toggle.setAttribute("aria-label", T("Switch to English","切换到中文"));
    toggle.lang = lang === "en" ? "zh" : "en";
    document.getElementById("footer-source").textContent = T("数据版本 ","Data release ")+D.meta.release+T(" · 本体 "," · ontology ")+D.meta.ontology;
  }
  /* ---------- 路由 ---------- */
  function refresh() {
    const [view,id]=location.hash.slice(1).split("/");
    const n = names();
    route=n[view]?view:"overview";
    const nav=route==="paper"?"papers":route;
    for(const a of document.querySelectorAll(".nav-links [data-view]")) {
      if(a.dataset.view===nav)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
    }
    document.getElementById("current-view").textContent=n[route];
    document.title=T("氢溢流证据库 · ","Hydrogen Spillover Evidence · ")+n[route];
    if(route==="overview")overview();
    else if(route==="papers")library();
    else if(route==="paper") { let paperId="";try{paperId=decodeURIComponent(id||"");}catch{}paperView(paperId); }
    else if(route==="evidence")evidenceView();
    else if(route==="audit")auditView();
    else if(route==="descriptors")descriptorView();
    else if(route==="manuscript")manuscriptView(id||"index");
    else validationView();
  }
  document.getElementById("lang-toggle").onclick=()=>{
    lang = lang === "en" ? "zh" : "en";
    try { const url = new URL(location.href); url.searchParams.set("lang", lang); history.replaceState(null, "", url.href); } catch { /* file:// 下部分浏览器不允许改写地址栏，忽略 */ }
    const dialog=document.getElementById("record-dialog");
    if(dialog.open)dialog.close();
    applyChrome();
    refresh();
  };
  document.getElementById("close-dialog").onclick=()=>document.getElementById("record-dialog").close();
  document.addEventListener("click",e=>{
    const button=e.target.closest("[data-record]");
    if(button)showRecord(button.dataset.record);
    if(e.target.closest('#record-dialog a[href^="#"]'))document.getElementById("record-dialog").close();
  });
  document.getElementById("global-search-form").onsubmit=e=>{
    e.preventDefault();Object.keys(filters).forEach(k=>filters[k]="");
    filters.q=document.getElementById("global-search").value;page=0;
    if(location.hash==="#evidence")refresh();else location.hash="evidence";
  };
  document.getElementById("export-provenance").onclick=()=>{
    const blob=new Blob([JSON.stringify(D.meta,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="hsa-snapshot-provenance.json";a.click();URL.revokeObjectURL(url);
  };
  window.addEventListener("hashchange",()=>{page=0;refresh();window.scrollTo(0,0);});
  applyChrome();
  refresh();
  document.documentElement.dataset.ready="true";
})();
