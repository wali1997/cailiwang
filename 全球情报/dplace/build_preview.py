"""生成自包含的可视化预览：全球彩礼/嫁妆制度分布图

内嵌国界底图与 1291 个社会点，无任何外部依赖（可离线打开）。
底图取自 worldmonitor/public/data/countries.geojson（本地已有）。
"""

import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
WM_COUNTRIES = os.path.join(HERE, "..", "worldmonitor", "public", "data", "countries.geojson")

W, H = 1160, 458
LAT_TOP, LAT_BOTTOM = 84.0, -58.0


def load():
    with open(os.path.join(HERE, "bridal.geojson"), encoding="utf-8") as f:
        points = json.load(f)
    with open(os.path.join(HERE, "ea006_stats.json"), encoding="utf-8") as f:
        stats = json.load(f)
    with open(WM_COUNTRIES, encoding="utf-8") as f:
        world = json.load(f)
    # 只保留国名与几何，去掉其余属性以减小体积
    slim = []
    for ft in world.get("features", []):
        g = ft.get("geometry") or {}
        if not g.get("coordinates"):
            continue
        slim.append({
            "n": (ft.get("properties") or {}).get("name", ""),
            "t": g.get("type"),
            "c": g.get("coordinates"),
        })
    return points, stats, slim


def html(points, stats, world):
    pts = []
    for ft in points["features"]:
        lon, lat = ft["geometry"]["coordinates"]
        p = ft["properties"]
        pts.append([lon, lat, p["marriage_transfer"], p["name"], p["focal_year"],
                    p["marriage_transfer_cn"], p["alternate_transfer_cn"]])
    data = json.dumps({"pts": pts, "world": world, "stats": stats["distribution"]},
                      ensure_ascii=False, separators=(",", ":"))

    tpl = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>全球彩礼与嫁妆制度图谱</title>
<style>
  :root{--bg:#FBFAF7;--panel:#FFFFFF;--ink:#26215C;--ink2:#5F5E5A;--ink3:#888780;--line:#E5E3DC;}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;}
  header{padding:26px 32px 14px;}
  h1{margin:0 0 6px;font-size:21px;font-weight:600;letter-spacing:.2px}
  .sub{font-size:13px;color:var(--ink2);line-height:1.6}
  .sub b{color:var(--ink);font-weight:600}
  .wrap{display:flex;gap:20px;padding:8px 32px 26px;align-items:flex-start}
  .mapcard{flex:1;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px;min-width:0;position:relative}
  svg{display:block;width:100%;height:auto}
  .side{width:268px;flex:none;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:14px 16px}
  .side h2{margin:0 0 10px;font-size:13px;font-weight:600;color:var(--ink2);letter-spacing:.4px}
  .row{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:7px;cursor:pointer;user-select:none}
  .row:hover{background:#F6F5F0}
  .row.off{opacity:.32}
  .dot{width:10px;height:10px;border-radius:50%;flex:none}
  .lb{font-size:12.5px;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .n{font-size:12px;color:var(--ink3);font-variant-numeric:tabular-nums}
  .bar{height:3px;border-radius:2px;margin-top:3px;opacity:.55}
  .tip{position:absolute;pointer-events:none;background:#2C2C2A;color:#fff;font-size:12px;line-height:1.55;
       padding:7px 10px;border-radius:7px;opacity:0;transition:opacity .12s;max-width:250px;z-index:9}
  .tip b{font-weight:600}
  .tip .m{color:#B4B2A9}
  footer{padding:0 32px 28px;font-size:11.5px;color:var(--ink3);line-height:1.7}
  footer a{color:var(--ink3)}
  .country{fill:#F1EFE8;stroke:#DEDCD3;stroke-width:.5}
  .grid{stroke:#EDEBE4;stroke-width:.5;fill:none}
  .layer{display:flex;gap:14px;align-items:center;margin:12px 0 0;font-size:12px}
  .layer span{color:var(--ink);font-weight:600}
  .layer a{color:var(--ink3);text-decoration:none;border-bottom:1px dotted #C9C6BC;padding-bottom:1px}
  .layer a:hover{color:#3C5C9B;border-bottom-color:#3C5C9B}
</style>
</head>
<body>
<header>
  <h1>全球彩礼与嫁妆制度图谱</h1>
  <div class="sub">
    收录 <b>1,291</b> 个人类社会，其中 <b>1,272</b> 个有婚姻财物转移的有效记录，<b>坐标零缺失</b>。<br>
    每个点是一个社会在田野调查时的样貌（观测年份约 1800–1965），不是现代国家的现行制度。
  </div>
  <div class="layer">
    <span>① 历史制度图谱</span>
    <a href="panel2.html">② 现代婚姻现状（UN 2019）→</a>
  </div>
</header>
<div class="wrap">
  <div class="mapcard">
    <svg id="map" viewBox="0 0 __W__ __H__" preserveAspectRatio="xMidYMid meet" role="img" aria-label="全球彩礼制度分布">
      <g id="base"></g><g id="dots"></g>
    </svg>
    <div class="tip" id="tip"></div>
  </div>
  <aside class="side">
    <h2>婚姻财物转移的主要类型</h2>
    <div id="legend"></div>
    <h2 style="margin-top:16px">怎么看这张图</h2>
    <div class="sub" style="font-size:12px">
      点越大越深表示同类聚集。点击右侧图例可筛选。<br><br>
      非洲、中东、南亚以<b>男方付聘礼</b>为主；欧亚部分农业社会出现<b>嫁妆</b>制；狩猎采集社会多为<b>无实质财物</b>。
    </div>
  </aside>
</div>
<footer>
  数据来源：D-PLACE（d-place.org）· Ethnographic Atlas（Murdock 1962–1971；Gray 1999）· 变量 EA006。许可 CC-BY-4.0，转载需署名。<br>
  底图：Natural Earth 国界（经 worldmonitor 仓库提供）。本图为历史民族志分布，不代表任何国家现行法律或习俗。
</footer>
<script>
const DATA = __DATA__;
const W=__W__, H=__H__, LT=__LT__, LB=__LB__;
const COLORS={"1":"#D85A30","2":"#EF9F27","3":"#97C459","4":"#5DCAA5","5":"#7F77DD","6":"#B4B2A9","7":"#378ADD","NA":"#E5E3DC"};
const x=l=>(l+180)/360*W, y=a=>(LT-a)/(LT-LB)*H;
const svg=document.getElementById('map'), base=document.getElementById('base'), dots=document.getElementById('dots');
const tip=document.getElementById('tip'), card=svg.parentElement;

function pathOf(rings){
  let d='';
  for(const ring of rings){
    let prev=null;
    ring.forEach(([lo,la],i)=>{
      if(la>LT+2||la<LB-2){prev=null;return;}
      const px=x(lo), py=y(la);
      if(prev===null||Math.abs(lo-prev)>180) d+=`M${px.toFixed(1)} ${py.toFixed(1)}`;
      else d+=`L${px.toFixed(1)} ${py.toFixed(1)}`;
      prev=lo;
    });
    d+='Z';
  }
  return d;
}
let baseD='';
for(const f of DATA.world){
  const cs = f.t==='Polygon' ? [f.c] : f.c;
  for(const poly of cs){
    if(!Array.isArray(poly)||!poly.length) continue;
    baseD += pathOf(poly);
  }
}
base.innerHTML = `<path class="country" d="${baseD}"/>`;

const hidden=new Set();
function draw(){
  let s='';
  DATA.pts.forEach((p,i)=>{
    if(hidden.has(p[2])) return;
    const px=x(p[0]), py=y(p[1]);
    if(py<0||py>H) return;
    s+=`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3" fill="${COLORS[p[2]]||'#999'}" fill-opacity="0.82" stroke="#fff" stroke-width="0.4" data-i="${i}"/>`;
  });
  dots.innerHTML=s;
}
draw();

const idx=new Map(DATA.pts.map((p,i)=>[i,p]));
dots.addEventListener('mousemove',e=>{
  const t=e.target; if(t.tagName!=='circle'){tip.style.opacity=0;return;}
  const p=idx.get(+t.dataset.i); if(!p) return;
  const alt = p[6]&&p[6]!=='无补充类型' ? `<div class="m">补充形式：${p[6]}</div>`:'';
  tip.innerHTML=`<b>${p[3]}</b><div class="m">观测年份 ${p[4]||'—'}</div><div>${p[5]}</div>${alt}`;
  const r=card.getBoundingClientRect();
  tip.style.opacity=1;
  tip.style.left=Math.min(e.clientX-r.left+14, r.width-260)+'px';
  tip.style.top=(e.clientY-r.top+14)+'px';
});
dots.addEventListener('mouseleave',()=>tip.style.opacity=0);

const total=DATA.stats.filter(s=>s.code!=='NA').reduce((a,b)=>a+b.count,0);
document.getElementById('legend').innerHTML = DATA.stats.map(s=>{
  const w=Math.min(100, s.count/total*220);
  return `<div class="row" data-code="${s.code}">
    <span class="dot" style="background:${s.color}"></span>
    <span class="lb">${s.label}</span>
    <span class="n">${s.count}</span>
  </div>
  <div class="bar" style="background:${s.color};width:${Math.max(w,3)}%"></div>`;
}).join('');
document.getElementById('legend').addEventListener('click',e=>{
  const row=e.target.closest('.row'); if(!row) return;
  const c=row.dataset.code;
  if(hidden.has(c)){hidden.delete(c);row.classList.remove('off');}
  else{hidden.add(c);row.classList.add('off');}
  draw();
});
</script>
</body>
</html>"""

    return (tpl.replace("__W__", str(W))
               .replace("__H__", str(H))
               .replace("__LT__", str(LAT_TOP))
               .replace("__LB__", str(LAT_BOTTOM))
               .replace("__DATA__", data))


def main():
    points, stats, world = load()
    out = os.path.join(HERE, "preview.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(html(points, stats, world))
    print("preview.html", os.path.getsize(out), "bytes")


if __name__ == "__main__":
    main()
