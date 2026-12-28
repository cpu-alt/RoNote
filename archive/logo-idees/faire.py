# Idées de logo du 28/12, d'après l'ancien : python faire.py <capture.png> refait la planche.
import base64
from playwright.sync_api import sync_playwright as P
S='D:/RoNote/archive/logo-idees/'
G='<defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#4b8dff"/><stop offset=".55" stop-color="#1f8fd6"/><stop offset="1" stop-color="#12b981"/></linearGradient></defs>'
T=G+'<rect width="128" height="128" rx="28" fill="url(#g)"/>'
def arrow(x0,x1,y,w,h,L,fill,extra=''):   # vers la droite si x1>x0
    d=1 if x1>x0 else -1; b=x1-d*L
    return f'<path d="M{x0} {y-w/2}H{b}V{y-h/2}L{x1} {y}L{b} {y+h/2}V{y+w/2}H{x0}Z" fill="{fill}" stroke="{fill}" stroke-width="5" stroke-linejoin="round" {extra}/>'
I={}
# 133 : le meme, net et massif
I['133']=('Les flèches d’avant, en net',T+arrow(24,105,44,15,42,25,'#fff')+arrow(104,23,84,15,42,25,'#fff','opacity=".82"'))
# 134 : un seul ruban plie : l'aller et le retour
I['134']=('Un ruban plié : l’aller et le retour',T+'<path d="M106 40 82 17V30H42C28 30 20 40 20 52V62L42 50H82V63Z" fill="#fff"/><path d="M22 88 46 111V98H86C100 98 108 88 108 76V66L86 78H46V65Z" fill="#d3f2ea"/>')
# 135 : le R dont la boucle est une fleche qui revient
I['135']=('Le R qui échange',T+'<path d="M24 104V24H72C91 24 103 35 103 50S91 76 72 76H66V90L41 66.500 66 43V57H72C78 57 82 55 82 50S78 43 72 43H43V104Z" fill="#fff"/><path d="M71 84H90L107 104H86Z" fill="#fff"/>')
# 136 : le grimoire de face
I['136']=('Le grimoire, de face','<path d="M30 48H112V116C112 121 109 124 104 124H30Z" fill="#d9c79c"/><path d="M106 52V122M110 52V120" stroke="#a8946a" stroke-width="1.500"/>'
 '<path d="M16 44H98C101 44 103 46 103 49V119C103 122 101 124 98 124H24C19 124 16 121 16 116Z" fill="#2b2320"/><path d="M16 44H29V124H24C19 124 16 121 16 116Z" fill="#1a1513"/>'
 '<path d="M12 48 3 14 25 29 36 4 56 25 64 2 72 25 92 4 103 29 125 14 116 48Z" fill="#b9c2d0"/><path d="M64 2 72 25 92 4 103 29 125 14 116 48H64Z" fill="#7d8798"/>'
 +arrow(42,90,73,8,25,15,'#4be08d').replace('stroke-width="5"','stroke-width="3"')+arrow(89,41,101,8,25,15,'#57b4ff').replace('stroke-width="5"','stroke-width="3"'))
# 137 : le meme en une seule couleur, sur le fond d'avant
I['137']=('Le grimoire, en blanc sur le fond d’avant',T+'<path fill="#fff" fill-rule="evenodd" d="M31 56 22 22 41 34 49 15 64 32 79 15 87 34 106 22 97 56ZM31 62H97V104C97 108 94 111 90 111H38C34 111 31 108 31 104ZM43 71V78H69V85L83 74.500 69 64.500V71ZM85 91V98H59V105.500L45 95 59 84.500V91Z"/>')
svg=lambda b: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">{b}</svg>'
uri=lambda b: 'data:image/svg+xml;base64,'+base64.b64encode(svg(b).encode()).decode()
old=lambda n:'data:image/png;base64,'+base64.b64encode(open(f'D:/RoNote/src/icons/icon{n}.png','rb').read()).decode()
c=f'<figure><div class=big><img src="{old(32)}" width=74><img src="{old(128)}" width=128></div><figcaption><b>Avant</b> Celui qui est remis dans RoNote</figcaption><div class=s><span><img src="{old(32)}" width=16><img src="{old(32)}" width=20><img src="{old(32)}" width=32></span><span class=d><img src="{old(32)}" width=16><img src="{old(32)}" width=20><img src="{old(32)}" width=32></span></div></figure>'
for n,(t,b) in I.items():
    u=uri(b); open(S+'n'+n+'.svg','w',encoding='utf-8').write(svg(b)); m=''.join(f'<img src="{u}" width={w}>' for w in (16,20,32))
    c+=f'<figure><div class=big><img src="{u}" width=148></div><figcaption><b>{n}</b> {t}</figcaption><div class=s><span>{m}</span><span class=d>{m}</span></div></figure>'
h=f'''<!doctype html><html lang=fr><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>RoNote : idées de logo</title><style>body{{margin:0;padding:36px;background:#f4f5f7;color:#16181d;font:15px/1.4 "Segoe UI",system-ui,sans-serif}}main{{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:20px;max-width:1320px;margin:auto}}figure{{margin:0;background:#fff;border-radius:14px;padding:26px 22px 20px}}.big{{height:160px;display:flex;gap:18px;align-items:center;justify-content:center}}figcaption{{margin:18px 0 14px;min-height:42px}}figcaption b{{margin-right:6px}}.s{{display:flex;gap:10px}}.s span{{flex:1;display:flex;gap:12px;align-items:center;justify-content:center;height:52px;border-radius:9px;background:#eceef1}}.s .d{{background:#202227}}</style><main>{c}</main></html>'''
open(S+'logo-idees.html','w',encoding='utf-8').write(h)
with P() as p:
    b=p.chromium.launch(channel='chrome'); g=b.new_page(viewport={'width':1300,'height':800}); g.goto('file:///'+S+'logo-idees.html'); g.screenshot(path=__import__('sys').argv[1],full_page=True); b.close()
