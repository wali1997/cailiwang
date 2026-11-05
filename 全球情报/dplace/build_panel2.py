"""生成「现代婚姻现状」面板：现代婚姻数据可视化 + 与历史制度的交叉对比

读取 wmd_country.json / wmd_trend.json / cross_stats.json，
输出 panel2.html（自包含，内嵌国界路径与全部数据，可离线打开）。

底图：worldmonitor/public/data/countries.geojson（Natural Earth）
"""

import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
GEO = os.path.join(HERE, "..", "worldmonitor", "public", "data", "countries.geojson")

W, H = 1160, 458
LAT_TOP, LAT_BOTTOM = 84.0, -58.0


def px(lon):
    return (lon + 180) / 360 * W


def py(lat):
    return (LAT_TOP - lat) / (LAT_TOP - LAT_BOTTOM) * H


def path_of(coords, gtype):
    polys = [coords] if gtype == "Polygon" else coords
    out = []
    for poly in polys:
        for ring in poly:
            prev = None
            seg = []
            for pt in ring:
                lon, lat = pt[0], pt[1]
                if lat > LAT_TOP + 2 or lat < LAT_BOTTOM - 2:
                    prev = None
                    continue
                cmd = "M" if (prev is None or abs(lon - prev) > 180) else "L"
                seg.append(f"{cmd}{px(lon):.1f} {py(lat):.1f}")
                prev = lon
            if seg:
                out.append("".join(seg) + "Z")
    return "".join(out)


def build_paths():
    world = json.load(open(GEO, encoding="utf-8"))
    paths = []
    for f in world.get("features", []):
        g = f.get("geometry") or {}
        iso = (f.get("properties") or {}).get("ISO3166-1-Alpha-3")
        if not iso or not g.get("coordinates"):
            continue
        d = path_of(g["coordinates"], g["type"])
        if d:
            paths.append([iso, d])
    return paths


def build_payload():
    country = json.load(open(os.path.join(HERE, "wmd_country.json"), encoding="utf-8"))
    trend = json.load(open(os.path.join(HERE, "wmd_trend.json"), encoding="utf-8"))
    cross = json.load(open(os.path.join(HERE, "cross_stats.json"), encoding="utf-8"))

    rows = {}
    for iso, c in country["countries"].items():
        rows[iso] = [
            c["name_zh"], c["smam_w"], c["smam_m"], c["gap"], c["early1519"],
            c["year_w"], c["child1014"], c.get("hist_label"), c.get("src_w"),
        ]

    payload = {
        "c": rows,
        "p": build_paths(),
        "t": {
            "panel": trend["panel_trend"],
            "all": trend["decades"],
            "focus": trend["focus"],
            "summary": trend["panel_summary"],
            "top": trend["panel"][:6],
            "bottom": sorted(trend["panel"], key=lambda x: x["delta"])[:4],
        },
        "x": cross,
    }
    return payload


TPL = r"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>现代婚姻现状 · 世界婚姻数据 2019</title>
<style>
  :root{
    --bg:#FBFAF7;--panel:#FFFFFF;--ink:#26215C;--ink2:#5F5E5A;--ink3:#8B8A83;
    --line:#E5E3DC;--line2:#F1EFE8;--accent:#3C5C9B;
  }
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);
       font-family:-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
       -webkit-font-smoothing:antialiased}
  header{padding:26px 32px 0}
  h1{margin:0 0 7px;font-size:21px;font-weight:600;letter-spacing:.2px}
  .sub{font-size:13px;color:var(--ink2);line-height:1.65}
  .sub b{color:var(--ink);font-weight:600}
  .tabs{display:flex;gap:4px;padding:16px 32px 0;border-bottom:1px solid var(--line);margin-bottom:18px}
  .tabs button{border:0;background:none;font:inherit;font-size:13.5px;color:var(--ink2);
    padding:9px 15px;border-radius:8px 8px 0 0;cursor:pointer;position:relative;top:1px;
    border-bottom:2px solid transparent}
  .tabs button:hover{color:var(--ink);background:#F6F5F0}
  .tabs button.on{color:var(--ink);font-weight:600;border-bottom-color:var(--accent);background:#fff}
  main{padding:0 32px 8px}
  section{display:none}
  section.on{display:block}
  .wrap{display:flex;gap:20px;align-items:flex-start}
  .mapcard{flex:1;background:var(--panel);border:1px solid var(--line);border-radius:12px;
    padding:8px;min-width:0;position:relative}
  svg{display:block;width:100%;height:auto}
  .side{width:296px;flex:none;background:var(--panel);border:1px solid var(--line);
    border-radius:12px;padding:15px 16px}
  .side h2{margin:0 0 10px;font-size:12px;font-weight:600;color:var(--ink3);letter-spacing:.6px}
  .side h2+.chips{margin-bottom:16px}
  .chips{display:flex;flex-wrap:wrap;gap:6px}
  .chips button{border:1px solid var(--line);background:#fff;font:inherit;font-size:12px;
    color:var(--ink2);padding:5px 10px;border-radius:20px;cursor:pointer;white-space:nowrap}
  .chips button:hover{border-color:#D3D0C6;color:var(--ink)}
  .chips button.on{background:var(--ink);border-color:var(--ink);color:#fff;font-weight:500}
  .scale{display:flex;gap:2px;margin:2px 0 6px}
  .scale i{flex:1;height:9px;display:block}
  .scale i:first-child{border-radius:3px 0 0 3px}
  .scale i:last-child{border-radius:0 3px 3px 0}
  .scaletx{display:flex;justify-content:space-between;font-size:10.5px;color:var(--ink3);
    font-variant-numeric:tabular-nums}
  .rk{font-size:12.5px;line-height:1.9}
  .rk div{display:flex;gap:8px;align-items:baseline}
  .rk span:first-child{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}  .rk b{font-weight:600;font-variant-numeric:tabular-nums}
  .rk i{color:var(--ink3);font-style:normal;font-size:11px}
  .tip{position:absolute;pointer-events:none;background:#2C2C2A;color:#fff;font-size:12px;
    line-height:1.6;padding:7px 10px;border-radius:7px;opacity:0;transition:opacity .1s;
    max-width:240px;z-index:9}
  .tip b{font-weight:600}
  .tip .m{color:#B4B2A9;font-size:11.5px}
  footer{padding:6px 32px 28px;font-size:11.5px;color:var(--ink3);line-height:1.75}
  .cty{stroke:#FFF;stroke-width:.4;cursor:pointer;transition:fill .18s}
  .cty.nod{fill:#EDEBE4}
  .detail{margin-top:14px;padding-top:14px;border-top:1px solid var(--line2);display:none}
  .detail.on{display:block}
  .detail .nm{font-size:15px;font-weight:600;margin-bottom:8px}
  .detail dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:5px 10px;font-size:12.5px}
  .detail dt{color:var(--ink3)}
  .detail dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}
  .card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:18px 20px}
  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:20px}
  .card h3{margin:0 0 3px;font-size:13.5px;font-weight:600}
  .card .cap{font-size:11.5px;color:var(--ink3);margin-bottom:12px;line-height:1.5}
  .legendline{display:flex;flex-wrap:wrap;gap:12px;font-size:11.5px;color:var(--ink2);margin-top:10px}
  .legendline i{display:inline-block;width:14px;height:2.5px;border-radius:2px;margin-right:5px;
    vertical-align:middle}
  .kpi{display:flex;gap:26px;margin:2px 0 16px}
  .kpi div{font-size:11.5px;color:var(--ink3);line-height:1.5}
  .kpi b{display:block;font-size:22px;color:var(--ink);font-weight:600;
    font-variant-numeric:tabular-nums;letter-spacing:-.3px}
  .kpi b small{font-size:12px;font-weight:500;color:var(--ink2);margin-left:2px}
  .note{font-size:11.5px;color:var(--ink3);line-height:1.7;margin-top:14px;
    padding-top:12px;border-top:1px solid var(--line2)}
  .xc{display:flex;flex-direction:column;gap:13px}
  .xrow{display:grid;grid-template-columns:104px 1fr 52px;gap:10px;align-items:center;font-size:12.5px}
  .xrow > span:first-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .xbar{height:15px;border-radius:3px;opacity:.88}
  .xrow b{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
  table{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:4px}
  th,td{text-align:right;padding:7px 8px;border-bottom:1px solid var(--line2);
    font-variant-numeric:tabular-nums}
  th:first-child,td:first-child{text-align:left;font-variant-numeric:normal}
  th{font-size:11px;color:var(--ink3);font-weight:500;border-bottom:1px solid var(--line)}
  .swatch{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;vertical-align:-1px}
  .layer{display:flex;gap:14px;align-items:center;margin:12px 0 0;font-size:12px}
  .layer span{color:var(--ink);font-weight:600}
  .layer a{color:var(--ink3);text-decoration:none;border-bottom:1px dotted #C9C6BC;padding-bottom:1px}
  .layer a:hover{color:var(--accent);border-bottom-color:var(--accent)}
</style>
</head>
<body>
<header>
  <h1>现代婚姻现状 · 世界婚姻数据 2019</h1>
  <div class="sub">
    联合国经社部人口司 <b>World Marriage Data 2019</b>：<b>227</b> 个国家/地区，<b>1960–2019</b> 年普查与调查。<br>
    这一层回答「<b>现在</b>各国什么时候结婚」，上一层的民族志数据回答「<b>历史上</b>婚姻财物怎么流动」。
  </div>
  <div class="layer">
    <span>② 现代婚姻现状</span>
    <a href="preview.html">← ① 历史制度图谱（D-PLACE）</a>
  </div>
</header>

<div class="tabs">
  <button data-tab="map" class="on">世界地图</button>
  <button data-tab="trend">全球趋势</button>
  <button data-tab="cross">历史 × 现代</button>
</div>

<main>
  <!-- ───────────── 地图 ───────────── -->
  <section id="s-map" class="on">
    <div class="wrap">
      <div class="mapcard">
        <svg id="map" viewBox="0 0 __W__ __H__" preserveAspectRatio="xMidYMid meet"
             role="img" aria-label="各国初婚年龄分布"></svg>
        <div class="tip" id="tip"></div>
      </div>
      <aside class="side">
        <h2>指标</h2>
        <div class="chips" id="metrics"></div>
        <h2>色阶（<span id="unit">岁</span>）</h2>
        <div class="scale" id="scale"></div>
        <div class="scaletx"><span id="lo"></span><span id="hi"></span></div>
        <div style="height:16px"></div>
        <h2 id="rk-title">排行</h2>
        <div class="rk" id="rank"></div>
        <div class="detail" id="detail"></div>
      </aside>
    </div>
    <div class="card" style="margin-top:20px">
      <h3 id="hist-title">分布</h3>
      <div class="cap" id="hist-cap"></div>
      <svg id="hist" viewBox="0 0 1160 168"></svg>
    </div>
  </section>

  <!-- ───────────── 趋势 ───────────── -->
  <section id="s-trend">
    <div class="kpi" id="kpi"></div>
    <div class="grid2">
      <div class="card">
        <h3>全球女性平均初婚年龄</h3>
        <div class="cap" id="cap1"></div>
        <svg id="ch1" viewBox="0 0 560 300"></svg>
        <div class="legendline">
          <span><i style="background:#3C5C9B"></i>固定 <span id="pn"></span> 国（构成不变）</span>
          <span><i style="background:#C9C6BC"></i>全部可得国家</span>
        </div>
      </div>
      <div class="card">
        <h3>各国路径差异</h3>
        <div class="cap">同一时段，各地的走向完全不同：东亚急升、南亚缓升、西非停滞。</div>
        <svg id="ch2" viewBox="0 0 560 300"></svg>
        <div class="legendline" id="leg2"></div>
      </div>
    </div>
    <div class="grid2" style="margin-top:20px">
      <div class="card">
        <h3>推迟最多</h3>
        <div class="cap">1970 年代 → 2010 年代，同一国家、同一数据口径。</div>
        <div class="xc" id="top-move"></div>
      </div>
      <div class="card">
        <h3>几乎没动，甚至提前</h3>
        <div class="cap">撒哈拉以南非洲与部分岛国，婚龄长期稳定在低位。</div>
        <div class="xc" id="bot-move"></div>
      </div>
    </div>
    <div class="note" id="trend-note"></div>
  </section>

  <!-- ───────────── 交叉 ───────────── -->
  <section id="s-cross">
    <div class="card">
      <h3>历史婚姻财物制度 → 现代女性初婚年龄</h3>
      <div class="cap" id="cap3"></div>
      <div class="xc" id="xbars" style="margin-top:6px"></div>
      <div class="note" id="cross-note"></div>
    </div>
    <div class="card" style="margin-top:20px">
      <h3>按历史制度类型分组的现代指标</h3>
      <div class="cap">每个国家的历史制度取该国境内 D-PLACE 社会中最常见的一类；现代指标取该国最新一次观测。</div>
      <table id="xtable"></table>
      <div class="note">
        「国家数」指该类型下的现代国家数，不是 D-PLACE 社会数。仅供方向性参考：
        历史制度与现代婚龄之间的相关，可能由地理、宗教、经济结构等共同因素驱动，<b>不能解释为因果关系</b>。
      </div>
    </div>
  </section>
</main>

<footer>
  数据来源：United Nations, Department of Economic and Social Affairs, Population Division (2019).
  <i>World Marriage Data 2019</i>。SMAM 为「单岁平均初婚年龄」（Singulate Mean Age at Marriage）。<br>
  历史层：D-PLACE · Ethnographic Atlas（Murdock 1962–1971；Gray 1999），变量 EA006。底图：Natural Earth。<br>
  说明：SMAM 由普查/调查的婚姻状况推算，不同口径（普查 / 抽样调查 / 官方估计）之间不可直接比较；
  本页时间序列已按「同一国家只用同一口径」调和，地图为各国最新一次观测。
</footer>

<script>
const D = __DATA__;
const W=__W__, H=__H__, LT=__LT__, LB=__LB__;
const px=l=>(l+180)/360*W, py=a=>(LT-a)/(LT-LB)*H;

/* ── 指标定义 ─────────────────────────────────────────── */
const M = {
  smam_w:{label:'女性初婚年龄',idx:1,unit:'岁',
    bins:[20,22,24,26,28,30],
    colors:['#DCE7F3','#BCD3E9','#9BBBDD','#7AA1CE','#5A85BC','#3C5C9B','#263C6B']},
  smam_m:{label:'男性初婚年龄',idx:2,unit:'岁',
    bins:[22,24,26,28,30,32],
    colors:['#E3E3F2','#C8C9E7','#ABADDA','#8D90CB','#7074B9','#5457A3','#3A3C82']},
  gap:{label:'男女婚龄差',idx:3,unit:'岁',
    bins:[2,3,4,5,6,7],
    colors:['#F2F0E7','#E7DCC6','#DBC6A2','#CCAB7C','#B98C57','#9E6E39','#7E5222']},
  early1519:{label:'少女早婚率',idx:4,unit:'%',
    bins:[2,5,10,15,20,30],
    colors:['#F6E7E4','#ECCDC6','#DFAEA4','#CE8B7E','#B96A5B','#9E4B3D','#7C3327']}
};
const NOD='#EDEBE4';
const fmt=(v,d)=>v==null?'—':(+v).toFixed(d===undefined?1:d);

let cur='smam_w';
function colorOf(v,m){
  if(v==null) return NOD;
  const c=M[m];
  for(let i=0;i<c.bins.length;i++) if(v<c.bins[i]) return c.colors[i];
  return c.colors[c.colors.length-1];
}

/* ── 地图 ─────────────────────────────────────────────── */
const svg=document.getElementById('map');
let paths='';
for(const [iso,d] of D.p) paths+=`<path class="cty" data-iso="${iso}" d="${d}"/>`;
svg.innerHTML=paths;
const nodes=[...svg.querySelectorAll('.cty')];

function paint(){
  const m=M[cur];
  for(const n of nodes){
    const r=D.c[n.dataset.iso];
    const v=r?r[m.idx]:null;
    const col=colorOf(v,cur);
    n.setAttribute('fill',col);
    n.classList.toggle('nod',v==null);
  }
}

/* ── 分布直方图 ───────────────────────────────────────── */
function drawHist(){
  const m=M[cur], W2=1160, H2=168, pad={l:10,r:10,t:26,b:34};
  const n=m.bins.length+1;
  const counts=new Array(n).fill(0);
  let missing=0;
  for(const r of Object.values(D.c)){
    const v=r[m.idx];
    if(v==null){missing++;continue;}
    let i=0; while(i<m.bins.length && v>=m.bins[i]) i++;
    counts[i]++;
  }
  const max=Math.max(...counts,1);
  const bw=(W2-pad.l-pad.r)/n, gap=8;
  let s='';
  counts.forEach((c,i)=>{
    const h=(c/max)*(H2-pad.t-pad.b);
    const x=pad.l+i*bw+gap/2, y=H2-pad.b-h;
    s+=`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw-gap).toFixed(1)}"
         height="${Math.max(h,1).toFixed(1)}" rx="3" fill="${m.colors[i]}"/>`;
    if(c) s+=`<text x="${(x+(bw-gap)/2).toFixed(1)}" y="${(y-7).toFixed(1)}" text-anchor="middle"
         font-size="12" fill="#5F5E5A" font-weight="600">${c}</text>`;
    const lb=i===0?'＜'+m.bins[0]
      : i===m.bins.length?'≥'+m.bins[m.bins.length-1]
      : m.bins[i-1]+'–'+m.bins[i];
    s+=`<text x="${(x+(bw-gap)/2).toFixed(1)}" y="${H2-pad.b+18}" text-anchor="middle"
         font-size="11" fill="#8B8A83">${lb}</text>`;
  });
  s+=`<line x1="${pad.l}" y1="${H2-pad.b}" x2="${W2-pad.r}" y2="${H2-pad.b}" stroke="#E5E3DC"/>`;
  document.getElementById('hist').innerHTML=s;
  const hi=counts.indexOf(max), share=(max/(counts.reduce((a,b)=>a+b,0)||1)*100).toFixed(0);
  document.getElementById('hist-title').textContent=m.label+'的全球分布';
  document.getElementById('hist-cap').textContent=
    `共 ${counts.reduce((a,b)=>a+b,0)} 个国家有数据（${missing} 个无数据未计入）；`+
    `最集中的区间是 ${hi===0?'＜'+m.bins[0]:hi===m.bins.length?'≥'+m.bins[m.bins.length-1]:m.bins[hi-1]+'–'+m.bins[hi]} ${m.unit}，占 ${share}%。`;
}

/* ── 侧栏 ─────────────────────────────────────────────── */
const metEl=document.getElementById('metrics');
metEl.innerHTML=Object.entries(M).map(([k,m])=>
  `<button data-m="${k}" class="${k===cur?'on':''}">${m.label}</button>`).join('');
metEl.addEventListener('click',e=>{
  const b=e.target.closest('button'); if(!b) return;
  cur=b.dataset.m;
  metEl.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));
  paint(); side(); drawHist();
});

function side(){
  const m=M[cur];
  document.getElementById('unit').textContent=m.unit;
  const names=['&lt;'+m.bins[0], ...m.bins.slice(0,-1).map((b,i)=>b+'–'+m.bins[i+1]),
               '≥'+m.bins[m.bins.length-1]];
  document.getElementById('scale').innerHTML=m.colors.map(c=>`<i style="background:${c}"></i>`).join('');
  document.getElementById('lo').textContent=names[0].replace('&lt;','＜');
  document.getElementById('hi').textContent=names[names.length-1];

  const list=[];
  for(const [iso,r] of Object.entries(D.c)){
    const v=r[m.idx];
    if(v!=null) list.push({iso,name:r[0],v});
  }
  list.sort((a,b)=>b.v-a.v);
  const title={smam_w:'最晚结婚',smam_m:'最晚结婚',gap:'男女差距最大',early1519:'早婚最普遍'}[cur];
  document.getElementById('rk-title').textContent=title+'（前 6）';
  document.getElementById('rank').innerHTML=list.slice(0,6)
    .map(x=>`<div><span>${x.name}</span><b>${fmt(x.v)}</b><i>${m.unit}</i></div>`).join('')
    // 反向：对婚龄是"最低"，对早婚率也是"最低"
    + `<div style="height:9px"></div><div style="color:var(--ink3);font-size:11px;margin-bottom:3px">反向最低</div>`
    + list.slice(-4).reverse()
      .map(x=>`<div><span>${x.name}</span><b>${fmt(x.v)}</b><i>${m.unit}</i></div>`).join('');
}

/* ── 交互 ─────────────────────────────────────────────── */
const tip=document.getElementById('tip'), card=svg.parentElement, detail=document.getElementById('detail');
function row(iso){
  const r=D.c[iso]; if(!r) return null;
  return {name:r[0],w:r[1],m:r[2],gap:r[3],early:r[4],year:r[5],child:r[6],hist:r[7],src:r[8]};
}
svg.addEventListener('mousemove',e=>{
  const t=e.target;
  if(!t.classList||!t.classList.contains('cty')){tip.style.opacity=0;return;}
  const r=row(t.dataset.iso); if(!r){tip.style.opacity=0;return;}
  tip.innerHTML=`<b>${r.name}</b><div class="m">女性 ${fmt(r.w)} · 男性 ${fmt(r.m)} 岁`
    +(r.year?`（${r.year}）`:'')+`</div>`;
  const b=card.getBoundingClientRect();
  tip.style.opacity=1;
  tip.style.left=Math.min(e.clientX-b.left+14,b.width-236)+'px';
  tip.style.top=(e.clientY-b.top+14)+'px';
});
svg.addEventListener('mouseleave',()=>tip.style.opacity=0);
svg.addEventListener('click',e=>{
  const t=e.target;
  if(!t.classList||!t.classList.contains('cty')) return;
  const r=row(t.dataset.iso); if(!r) return;
  detail.className='detail on';
  detail.innerHTML=`<div class="nm">${r.name}</div><dl>
    <dt>女性初婚年龄</dt><dd>${fmt(r.w)} 岁</dd>
    <dt>男性初婚年龄</dt><dd>${fmt(r.m)} 岁</dd>
    <dt>男女婚龄差</dt><dd>${fmt(r.gap)} 岁</dd>
    <dt>15–19 岁曾婚</dt><dd>${fmt(r.early)}%</dd>
    ${r.child!=null?`<dt>10–14 岁曾婚</dt><dd>${fmt(r.child)}%</dd>`:''}
    <dt>观测年份</dt><dd>${r.year||'—'}</dd>
    <dt>历史制度</dt><dd>${r.hist||'无记录'}</dd>
  </dl>`;
});

/* ── 折线图 ───────────────────────────────────────────── */
/* 刻度可传数字，也可传 {pos,label}——后者用于"位置是序号、标签是年份"的场景 */
function axes(w,h,pad,xd,yd,xt,yt){
  const sx=v=>pad.l+(v-xd[0])/(xd[1]-xd[0])*(w-pad.l-pad.r);
  const sy=v=>h-pad.b-(v-yd[0])/(yd[1]-yd[0])*(h-pad.t-pad.b);
  const nz=t=>typeof t==='object'?t:{pos:t,label:t};
  let g='';
  for(const t of yt.map(nz)){
    g+=`<line x1="${pad.l}" y1="${sy(t.pos).toFixed(1)}" x2="${w-pad.r}" y2="${sy(t.pos).toFixed(1)}"
         stroke="#F1EFE8"/>`;
    g+=`<text x="${pad.l-8}" y="${(sy(t.pos)+3.5).toFixed(1)}" text-anchor="end"
         font-size="10.5" fill="#8B8A83">${t.label}</text>`;
  }
  for(const t of xt.map(nz)){
    g+=`<text x="${sx(t.pos).toFixed(1)}" y="${h-pad.b+15}" text-anchor="middle"
         font-size="10.5" fill="#8B8A83">${t.label}</text>`;
  }
  return {g,sx,sy};
}
function line(pts,sx,sy,color,wd,dash){
  if(!pts.length) return '';
  return `<path d="${pts.map((p,i)=>(i?'L':'M')+sx(p.x).toFixed(1)+' '+sy(p.y).toFixed(1)).join('')}"
    fill="none" stroke="${color}" stroke-width="${wd||2}"
    stroke-linejoin="round" stroke-linecap="round" ${dash?'stroke-dasharray="4 3"':''}/>`
    + pts.map(p=>`<circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="${wd>1.5?2.6:2}"
        fill="#fff" stroke="${color}" stroke-width="1.4"/>`).join('');
}

/* 图 1：全球十年档 */
(function(){
  const T=D.t, w=560,h=300,pad={l:38,r:14,t:12,b:26};
  const all=T.panel.filter(p=>p.period>=1970);
  const ref=T.all.filter(p=>p.period>=1970);
  const yd=[19,27];
  const {g,sx,sy}=axes(w,h,pad,[0,all.length-1],yd,
     all.map((p,i)=>({pos:i,label:p.period+'s'})),
     [20,22,24,26]);
  let out=g;
  out+=line(ref.map((p,i)=>({x:i,y:p.w})),sx,sy,'#C9C6BC',1.8,true);
  out+=line(all.map((p,i)=>({x:i,y:p.w})),sx,sy,'#3C5C9B',2.4);
  all.forEach((p,i)=>{
    out+=`<text x="${sx(i).toFixed(1)}" y="${(sy(p.w)-9).toFixed(1)}" text-anchor="middle"
      font-size="10.5" fill="#3C5C9B" font-weight="600">${p.w.toFixed(1)}</text>`;
  });
  document.getElementById('ch1').innerHTML=out;
  document.getElementById('pn').textContent=all[0].n;
  document.getElementById('cap1').textContent=
    `同一批国家的女性初婚年龄中位数：1970 年代 ${all[0].w} 岁 → 2010 年代 ${all[all.length-1].w} 岁`;

  /* KPI：推迟幅度用"各国变化量的中位数"，与上面的"中位数之差"是两个不同的统计量 */
  const S=T.summary;
  document.getElementById('kpi').innerHTML=[
    ['可比国家', S.n, '个'],
    ['各国推迟中位', '+'+S.median_delta.toFixed(1), '年'],
    ['1970 年代中位', S.median_early.toFixed(1), '岁'],
    ['2010 年代中位', S.median_late.toFixed(1), '岁']
  ].map(([k,v,u])=>`<div><b>${v}<small>${u}</small></b>${k}</div>`).join('');
})();

/* 图 2：重点国家 */
(function(){
  const F=D.t.focus, w=560,h=300,pad={l:38,r:56,t:12,b:26};
  const order=['CHN','IND','JPN','KOR','SWE','NGA'];
  const pal={CHN:'#D85A30',IND:'#EF9F27',JPN:'#3C5C9B',KOR:'#7F77DD',SWE:'#378ADD',NGA:'#97C459'};
  const keys=order.filter(k=>F[k]&&F[k].points.length>1);
  let xs=[],ys=[];
  keys.forEach(k=>F[k].points.forEach(p=>{xs.push(p.y);ys.push(p.v)}));
  const xd=[Math.min(...xs)-2,Math.max(...xs)+2], yd=[17,34];
  const xt=[1960,1980,2000,2020], yt=[18,22,26,30,34];
  const {g,sx,sy}=axes(w,h,pad,xd,yd,xt,yt);
  let out=g;

  /* 末端标签：先收集再纵向避让，否则韩国/瑞典、印度/尼日利亚会叠在一起 */
  const labels=[];
  keys.forEach(k=>{
    const pts=F[k].points.map(p=>({x:p.y,y:p.v}));
    out+=line(pts,sx,sy,pal[k],2.1);
    const last=pts[pts.length-1];
    labels.push({x:sx(last.x)+5, y:sy(last.y)+3.5, t:F[k].name_zh, c:pal[k]});
  });
  labels.sort((a,b)=>a.y-b.y);
  const GAP=13;
  for(let i=1;i<labels.length;i++)
    if(labels[i].y-labels[i-1].y<GAP) labels[i].y=labels[i-1].y+GAP;
  labels.forEach(L=>{
    out+=`<text x="${L.x.toFixed(1)}" y="${L.y.toFixed(1)}" font-size="10.5" fill="${L.c}"
      font-weight="600">${L.t}</text>`;
  });

  document.getElementById('ch2').innerHTML=out;
  document.getElementById('leg2').innerHTML=keys.map(k=>
    `<span><i style="background:${pal[k]}"></i>${F[k].name_zh}`+
    `<span style="color:#B4B2A9"> · ${F[k].proc==='Census'?'普查':F[k].proc==='Survey'?'调查':'官方估计'}</span></span>`
  ).join('');
})();

/* 推迟榜 */
function mover(el,list,color){
  const mx=Math.max(...list.map(x=>Math.abs(x.delta)),1);
  el.innerHTML=list.map(x=>`
    <div class="xrow">
      <span>${x.name_zh}</span>
      <div class="xbar" style="background:${color};width:${Math.max(3,Math.abs(x.delta)/mx*100)}%"></div>
      <b>${x.delta>0?'+':''}${x.delta.toFixed(1)}</b>
    </div>`).join('');
}
mover(document.getElementById('top-move'),D.t.top,'#3C5C9B');
mover(document.getElementById('bot-move'),D.t.bottom,'#B98C57');
document.getElementById('trend-note').innerHTML=
  `两个统计量容易混淆：<b>各国推迟幅度的中位数为 +${D.t.summary.median_delta.toFixed(1)} 年</b>（逐国算差值再取中位），
   而<b>中位数本身</b>从 ${D.t.summary.median_early} 岁升到 ${D.t.summary.median_late} 岁（相差
   ${(D.t.summary.median_late-D.t.summary.median_early).toFixed(1)} 年）。两者口径不同，不要混用。<br><br>
   「推迟最多」里的国家多为欧洲与东亚：匈牙利 <b>+11.3</b> 年、荷兰 <b>+9.8</b> 年、法国 <b>+9.7</b> 年。
   它们从 1970 年代二十出头结婚，推迟到三十岁前后。撒哈拉以南非洲多数国家只推迟 1–3 年，
   早婚仍普遍。`;

/* ── 交叉分析 ─────────────────────────────────────────── */
(function(){
  const G=D.x.groups.filter(g=>g.smam_median!=null);
  const BASE=18;                     // 横条从 18 岁起算，否则 22~27 岁的差距在视觉上被压平
  const max=Math.max(...G.map(g=>g.smam_median));
  const len=v=>Math.max(2,(v-BASE)/(max-BASE)*100);
  document.getElementById('xbars').innerHTML=G.map(g=>`
    <div class="xrow">
      <span title="${g.label}"><span class="swatch" style="background:${g.color}"></span>${g.label}</span>
      <div class="xbar" style="background:${g.color};width:${len(g.smam_median).toFixed(1)}%"></div>
      <b>${g.smam_median.toFixed(1)}</b>
    </div>`).join('');
  const last=G[0];
  const bride=G.find(g=>g.code==='1')||{label:'聘礼（彩礼）',smam_median:0,early_median:0};
  document.getElementById('cap3').textContent=
    `横条为该国组女性初婚年龄中位数（岁，条形长度自 ${BASE} 岁起算）；共 ${G.reduce((a,b)=>a+b.countries,0)} 个国家有历史制度记录。`;
  document.getElementById('cross-note').innerHTML=
    `历史上以<b>${last.label}</b>为主的社会，今天女性初婚年龄中位数 <b>${last.smam_median}</b> 岁；
     以<b>${bride.label}</b>为主的，只有 <b>${bride.smam_median}</b> 岁，相差约
     <b>${(last.smam_median-bride.smam_median).toFixed(1)}</b> 年。
     早婚率的差距更悬殊：${last.label}组 <b>${last.early_median}%</b>，
     ${bride.label}组 <b>${bride.early_median}%</b>。
     <br><br>要注意 ${last.label} 组只有 ${last.countries} 个国家，样本小；
     而<b>聘礼组有 ${bride.countries} 个国家</b>，是覆盖最广的一类。
     更重要的是：聘礼组集中在非洲、南亚与中东，嫁妆/无财物组集中在欧洲与东亚——
     <b>历史制度与地区高度重叠</b>，所以这个差距更可能是"地区与发展阶段"的差距，
     而不是"彩礼制度"本身造成的。`;

  const cols=['制度类型','国家数','女性初婚','婚龄差','早婚率','代表国家'];
  document.getElementById('xtable').innerHTML=
    `<thead><tr>${cols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>`+
    G.map(g=>`<tr>
      <td><span class="swatch" style="background:${g.color}"></span>${g.label}</td>
      <td>${g.countries}</td>
      <td>${g.smam_median.toFixed(1)}</td>
      <td>${g.gap_median!=null?g.gap_median.toFixed(1):'—'}</td>
      <td>${g.early_median!=null?g.early_median.toFixed(1)+'%':'—'}</td>
      <td style="text-align:left;color:#8B8A83;font-size:11.5px">${g.examples.slice(0,4).join('、')}</td>
    </tr>`).join('')+`</tbody>`;
})();

/* ── Tab 切换 ─────────────────────────────────────────── */
function showTab(name){
  document.querySelectorAll('.tabs button').forEach(x=>
    x.classList.toggle('on',x.dataset.tab===name));
  document.querySelectorAll('main section').forEach(s=>
    s.classList.toggle('on',s.id==='s-'+name));
}
document.querySelector('.tabs').addEventListener('click',e=>{
  const b=e.target.closest('button'); if(!b) return;
  showTab(b.dataset.tab);
});
/* 支持 ?tab=map|trend|cross 直达，便于分享与逐页截图 */
(() => {
  const t=new URLSearchParams(location.search).get('tab');
  if(t && document.getElementById('s-'+t)) showTab(t);
})();

paint(); side(); drawHist();
</script>
</body>
</html>"""


def main():
    data = build_payload()
    out = TPL
    for k, v in (("__W__", W), ("__H__", H), ("__LT__", LAT_TOP), ("__LB__", LAT_BOTTOM)):
        out = out.replace(k, str(v))
    out = out.replace("__DATA__", json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    path = os.path.join(HERE, "panel2.html")
    with open(path, "w", encoding="utf-8") as f:
        f.write(out)
    print("panel2.html", os.path.getsize(path), "bytes")
    print("国家", len(data["c"]), "| 路径", len(data["p"]), "| 交叉组", len(data["x"]["groups"]))


if __name__ == "__main__":
    main()
