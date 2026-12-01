import json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
B='http://localhost:8096'; OUT=Path(sys.argv[1]); OUT.mkdir(exist_ok=True)
c=json.load(open(Path.home()/'.local/state/megaron-luna'/sys.argv[2]/'config.json'))
M="""()=>{const g=id=>{const e=document.getElementById(id);if(!e||!e.offsetParent)return null;const b=e.getBoundingClientRect();return [Math.round(b.top),Math.round(b.bottom)]};
const pop=document.getElementById('march-ctx').getBoundingClientRect();return {send:g('mctx-send'),eta:g('mctx-eta'),pop:[Math.round(pop.top),Math.round(pop.bottom)],etaText:(document.getElementById('mctx-eta').innerText||'').slice(0,80)}}"""
X,Yc=int(sys.argv[3]),int(sys.argv[4])
with sync_playwright() as pw:
    b=pw.firefox.launch()
    ctx=b.new_context(viewport=dict(width=1440,height=900),device_scale_factor=1)
    ctx.add_cookies([dict(name='poleia_token',value=c['token'],url=B)])
    p=ctx.new_page(); p.goto(f"{B}/world/{c['world_id']}/map"); p.wait_for_timeout(5000)
    p.mouse.click(X,Yc,button='right'); p.wait_for_timeout(1200)
    print('open',p.evaluate(M))
    boxes=p.query_selector_all('#mctx-units input[type=checkbox]')
    if boxes: boxes[0].click(); p.wait_for_timeout(1500); print('unit ticked',p.evaluate(M))
    col=p.query_selector('#mctx-colonize-chk')
    if col and col.is_visible():
        col.click(); 
        for i in range(6): print('colonize',i,p.evaluate(M)); p.wait_for_timeout(250)
    p.screenshot(path=str(OUT/f'm3-{X}-{Yc}.png'))
    b.close()
