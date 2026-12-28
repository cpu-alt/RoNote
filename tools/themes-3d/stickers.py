"""Les petits objets du thème Neko, détourés : nœud, cœur, fraise, cupcake, étoile. python stickers.py <dossier> <côté> <côté> <spp> 0 <sortie> <nom>"""
import sys
nom=sys.argv[7]; sys.argv=sys.argv[:7]
from neko import *
g=lambda f,b,pas,m,M=np.eye(4),k=[0]: (k.__setitem__(0,k[0]+1),forme(f'{nom}{k[0]}',f,[-b[0],-b[1],-b[2]],b,pas,m,M))[1]
tore=lambda p,y,R,r,ap=1.:np.sqrt((np.linalg.norm(p[...,[0,2]],axis=-1)-R)**2+((p[...,1]-y)*ap)**2)-r
satin=lambda c:pr(c,.24,specular=.6,clearcoat=.8,clearcoat_gloss=.95,sheen=.4)
D={}
if nom=='noeud':
    def boucle(p):
        q=np.stack([np.abs(p[...,0]),p[...,1],p[...,2]*1.35],-1); d=doux(cap(q,[.3,.02,0],[1.02,.3,0],.24,.5),cap(q,[.3,-.02,0],[1.02,-.24,0],.24,.46),.22)
        for y,r in ((.12,.1),(-.14,.09),(.4,.07)): d=-doux(-d,cap(q,[.22,y*.4,.36],[.98,y*1.2,.66],r,r*.35),.07)          # les plis
        return d
    def pan(p):
        q=np.stack([np.abs(p[...,0]),p[...,1],p[...,2]*2.6],-1); d=cap(q,[.12,-.1,0],[.72,-1.2,0],.17,.34); u=(q[...,0]-.72)*.42+(q[...,1]+1.2)*-.9; v=(q[...,0]-.72)*.9+(q[...,1]+1.2)*.42
        return np.maximum(d,u-.12+(.26-np.abs(v))*.9)
    D['b']=g(boucle,[1.75,1.1,.7],.018,satin('ff6fa3')); D['p']=g(pan,[1.4,1.75,.4],.018,satin('f9578f'),tr(0,0,-.16))
    D['n']=g(lambda p:doux(ell(p,[0,0,0],[.31,.36,.4]),ell(p,[0,-.1,.02],[.27,.28,.4]),.1),[.5,.5,.5],.014,satin('ff86b2'),tr(0,0,.14))
elif nom=='coeur': D['co']=g(coeur,[1.,1.,.6],.018,verni('ff5f98'),np.diag([1.55,1.55,1.55,1.]))
elif nom=='fraise':
    f=lambda p:doux(ell(p,[0,.22,0],[1.02,.86,.86]),ell(p,[0,-.42,0],[.66,.92,.6]),.55)
    D['f']=g(f,[1.2,1.5,1.1],.022,verni('ff3f6d')); gr=[]
    for i,y in enumerate((.62,.2,-.24,-.68,-1.06)):
        for k in range(9): gr.append((k*40+i*20,y))
    def grains(p):
        a=np.degrees(np.arctan2(p[...,0],p[...,2])); d=np.full(p.shape[:-1],9.); s=np.abs(f(p))
        for t,y in gr:
            da=(a-t+180)%360-180; d=np.minimum(d,np.sqrt((np.radians(da)*np.maximum(np.hypot(p[...,0],p[...,2]),.2)*1.25)**2+((p[...,1]-y)*.8)**2)-.055)
        return np.maximum(d,s-.025)
    D['g']=g(grains,[1.2,1.5,1.1],.016,pr('ffe08a',.35))
    def feuilles(p):
        d=np.full(p.shape[:-1],9.)
        for k in range(6):
            t=np.radians(k*60+20); b=A([np.sin(t)*.84,-.12+.05*(k%2),np.cos(t)*.72]); q=p*A([1,1,1]); d=np.minimum(d,doux(cap(q,[0,.04,0],b*.6+A([0,.1,0]),.12,.2),cap(q,b*.6+A([0,.1,0]),b,.2,.03),.05))
        return doux(d,cap(p,[0,0,0],[.12,.42,0],.08,.065),.08)
    D['v']=g(feuilles,[1.15,.6,1.1],.016,satin('6fcf7f'),tr(0,.98,0))
elif nom=='cupcake':
    def pot(p):
        a=np.arctan2(p[...,0],p[...,2]); r=np.hypot(p[...,0],p[...,2]); R=.78+(p[...,1]+.75)*.27+.035*np.cos(a*18); return np.maximum(r-R,np.abs(p[...,1]+.75)-.6)*.8
    D['p']=g(pot,[1.25,1.5,1.25],.02,satin('ff9ec4'))
    creme=lambda p:np.minimum.reduce([doux(tore(p,-.02,.72,.36),ell(p,[0,-.05,0],[.8,.34,.8]),.12),doux(tore(p,.4,.46,.32),ell(p,[0,.35,0],[.5,.3,.5]),.12),doux(tore(p,.78,.2,.26),ell(p,[0,.95,0],[.2,.34,.2]),.16)])
    D['cr']=g(creme,[1.25,1.4,1.25],.022,pr('fff4f2',.3,specular=.5,clearcoat=.5)); D['x']=g(lambda p:np.linalg.norm(p,axis=-1)-.27,[.3]*3,.014,verni('f0325f'),tr(0,1.3,.02)); D['q']=g(lambda p:cap(p,[0,0,0],[.16,.42,0],.03,.022),[.3,.5,.1],.01,pr('8a4a2a',.5),tr(.02,1.48,.02))
    CO_=['ff5f98','ffd166','8fd3ff','c79bff','7fe0b0']
    for i,(x,y,z,t) in enumerate([(-.62,.2,.72,.4),(.3,.2,.96,-.6),(.78,.08,.58,.9),(-.28,.55,.68,1.2),(.42,.62,.55,.2),(-.05,.05,1.08,2.1),(-.95,.0,.36,-.4),(.1,.92,.42,.8)]): D[f's{i}']=g(lambda p:cap(p,[-.075,0,0],[.075,0,0],.035,.035),[.15,.06,.06],.008,verni(CO_[i%5]),tr(x,y,z)@rz(t))
elif nom=='etoile':
    def et(p):
        a=np.arctan2(p[...,0],p[...,1]); r=np.hypot(p[...,0],p[...,1]); a=np.abs((a+np.pi/5)%(2*np.pi/5)-np.pi/5); q=np.stack([r*np.cos(a),r*np.sin(a),p[...,2]*1.15],-1); return doux(cap(q,[0,0,0],[1.02,0,0],.5,.2),ell(q,[0,0,0],[.7,.7,.55]),.1)
    D['e']=g(et,[1.35,1.35,.7],.02,verni('ffd86b'),np.diag([1.2,1.2,1.2,1.]))
D|={'type':'scene','i':{'type':'path','max_depth':7,'hide_emitters':True},'jour':{'type':'constant','radiance':{'type':'rgb','value':[.9,.76,.83]}},
    'cle':{'type':'rectangle','to_world':T().look_at(origin=[-5,7,7],target=[0,0,0],up=[0,1,0])@T().scale(2.8),'emitter':{'type':'area','radiance':{'type':'rgb','value':[6.4,5.8,5.8]}}},
    'c':{'type':'perspective','fov':17 if nom!='cupcake' else 17.5,'fov_axis':'x','to_world':T().look_at(origin=[1.,2.2 if nom in('cupcake','fraise') else 1.,12],target=[0,.12 if nom=='cupcake' else -.12 if nom=='noeud' else .02,0],up=[0,1,0]),'film':{'type':'hdrfilm','width':w,'height':h,'pixel_format':'rgba','rfilter':{'type':'gaussian'}},'sampler':{'type':'independent'}}}
r=mi.render(mi.load_dict(D),spp=spp); a=np.clip(A(r[...,3:]),0,1); c=A(mi.OptixDenoiser([w,h])(r[...,:3]))/np.maximum(a,1e-3); c=np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,1)**(1/2.4)-.055)
Image.fromarray((np.clip(np.dstack([c,a]),0,1)*255).astype(np.uint8),'RGBA').save(out+'.png')
