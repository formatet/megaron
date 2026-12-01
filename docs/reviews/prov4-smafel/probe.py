import json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
B='http://localhost:8096'; OUT=Path(sys.argv[1]); OUT.mkdir(exist_ok=True)
c=json.load(open(Path.home()/'.local/state/megaron-luna/pheidon/config.json'))
TOP="""()=>{const r=e=>{const x=document.querySelector(e);if(!x)return null;const b=x.getBoundingClientRect();return [Math.round(b.left),Math.round(b.width),getComputedStyle(x).display]};
return {wanax:r('#gt-wanax'),strip:r('#gt-dispatch-strip'),all:r('#dc-dismiss-all'),cel:r('.gt-celestial'),chips:document.querySelectorAll('.dispatch-chip').length}}"""
with sync_playwright() as pw:
    b=pw.firefox.launch()
    for (w,h,tag) in [(390,844,'phone'),(1440,900,'desk')]:
        ctx=b.new_context(viewport=dict(width=w,height=h),device_scale_factor=1,has_touch=w<500)
        ctx.add_cookies([dict(name='poleia_token',value=c['token'],url=B)])
        p=ctx.new_page(); p.on('pageerror',lambda e:print('pageerror',e))
        p.goto(f"{B}/world/{c['world_id']}/map"); p.wait_for_timeout(5000)
        print(tag,'topbar',p.evaluate(TOP))
        p.screenshot(path=str(OUT/f'{tag}-top.png'),clip=dict(x=0,y=0,width=w,height=60))
        if tag=='desk':
            # right-click a hex beside home; sample the March button's y while it loads
            pos=p.evaluate("()=>{const m=window.__megaronDebug||null;return null}")
            cx,cy=w//2+60,h//2
            p.mouse.click(cx,cy,button='right')
            ys=[]
            for i in range(12):
                ys.append(p.evaluate("()=>{const e=document.getElementById('mctx-send');if(!e||!e.offsetParent)return null;const b=e.getBoundingClientRect();return Math.round(b.top)}"))
                p.wait_for_timeout(100)
            print('march button y over 1.2s',ys)
            p.screenshot(path=str(OUT/'desk-march.png'))
        ctx.close()
    b.close()
