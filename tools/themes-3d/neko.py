import sys
from lib import *
w,h,spp,n,out=int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]),sys.argv[6]
A=np.array
# ---- formes lisses : des distances signées, mélangées en douceur
def doux(a,b,k): d=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-d)+a*d-k*d*(1-d)
def ell(p,c,r): q=(p-A(c))/A(r); k0=np.linalg.norm(q,axis=-1); k1=np.linalg.norm(q/A(r),axis=-1); return np.where(k0<1e-6,-min(r),k0*(k0-1)/np.maximum(k1,1e-9))
def cap(p,a,b,r1,r2):
    a,b=A(a,float),A(b,float); t=np.clip(((p-a)@(b-a))/((b-a)@(b-a)),0,1); return np.linalg.norm(p-(a+t[...,None]*(b-a)),axis=-1)-(r1+(r2-r1)*t)
def oreille(p,s,creux=0.):                           # un cône épais au bout rond, aplati d'avant en arrière
    q=p*A([1,1,1.75]); a,b=A([.98*s,.86,0]),A([1.34*s,1.98+.0,0]); return cap(q,a,b,.66-creux,.13-creux*.12)
def tete(p):
    d=ell(p,[0,0,0],[1.62,1.3,1.22]); d=doux(d,ell(p,[0,-.36,.12],[1.5,.92,1.12]),.3)
    for s in (-1,1): d=doux(d,oreille(p,s),.2)
    return doux(d,doux(ell(p,[-.2,-.38,1.02],[.34,.25,.26]),ell(p,[.2,-.38,1.02],[.34,.25,.26]),.08),.16)
def trait(p,pts,r):
    d=np.full(p.shape[:-1],9.)
    for a,b in zip(pts[:-1],pts[1:]): d=np.minimum(d,cap(p,a,b,r,r))
    return d
arc=lambda cx,cy,rx,ry,a,b,k=14:[(cx+rx*np.cos(t),cy+ry*np.sin(t),0) for t in np.radians(np.linspace(a,b,k))]
def patte(p,haut):                                   # une patte ; ses doigts devant
    d=cap(p,[0,-2.2,0],[0,0,0],.5,.56); d=doux(d,ell(p,[0,.05,.02],[.64,.58,.5]),.16)
    for x,y in ((-.36,.42),(0,.55),(.36,.42)): d=doux(d,ell(p,[x,y,.06 if haut else .22],[.25,.25,.3]),.1)
    return d
def coussin(p):
    d=doux(ell(p,[0,-.08,.5],[.33,.26,.14]),doux(ell(p,[-.17,-.2,.48],[.18,.16,.13]),ell(p,[.17,-.2,.48],[.18,.16,.13]),.1),.12)
    for x,y in ((-.4,.36),(-.14,.54),(.14,.54),(.4,.36)): d=np.minimum(d,ell(p,[x,y,.34],[.125,.155,.12]))
    return d
def coeur(p):                                        # un cœur dodu
    q=p*A([1,1,1.35]); return doux(cap(q,[.37,.3,0],[.0,-.58,0],.45,.17),cap(q,[-.37,.3,0],[.0,-.58,0],.45,.17),.16)
def corps(p): return doux(ell(p,[0,-2.55,-.25],[1.35,1.5,1.0]),ell(p,[0,-3.6,-.2],[1.8,1.4,1.2]),.3)
BL,RO,NO,OR,JO,CO='fff6f4','ff9dbf','2a1420','ffc83a','ff8fb0','f0427f'
def grille(f,lo,hi,pas):
    lo,hi=A(lo,float),A(hi,float); m=np.ceil((hi-lo)/pas).astype(int)+1; ax=[np.linspace(lo[i],hi[i],m[i]) for i in range(3)]
    Z,Y,X=np.meshgrid(ax[2],ax[1],ax[0],indexing='ij'); return f(np.stack([X,Y,Z],-1)).astype(np.float32)[...,None],lo,hi
def nappe(f,lo,hi,pas):
    """La surface zéro d'une distance (surface nets) : un point par case traversée, un carré par arête traversée, normales lues dans le champ."""
    g,lo,hi=grille(f,lo,hi,pas); g=g[...,0]; e=(hi-lo)/(A(g.shape[::-1])-1); s=g<0; m=A(g.shape)-1
    som=np.zeros((*m,3)); nb=np.zeros(m); I=np.stack(np.meshgrid(*map(np.arange,m),indexing='ij'),-1).astype(float)
    coin=[(i,j,k) for i in (0,1) for j in (0,1) for k in (0,1)]; pris=lambda t,c:t[tuple(slice(o,o+q) for o,q in zip(c,m))]
    for c in coin:
        for ax in range(3):
            if c[ax]: continue
            d=tuple(v+(i==ax) for i,v in enumerate(c)); x,y=pris(g,c),pris(g,d); coupe=pris(s,c)!=pris(s,d); t=np.where(coupe,x/np.where(coupe,x-y,1),0)
            som+=np.where(coupe[...,None],I+A(c)+t[...,None]*A([i==ax for i in range(3)]),0); nb+=coupe
    plein=nb>0; num=np.full(m,-1); num[plein]=np.arange(plein.sum()); V=(som[plein]/nb[plein][:,None])[:,::-1]*e+lo
    F=[]
    for ax in range(3):
        u,v=[(1,2),(2,0),(0,1)][ax]; r=[slice(1,-1)]*3; r[ax]=slice(0,-1); x=s[tuple(r)]; r2=list(r); r2[ax]=slice(1,None); y=s[tuple(r2)]
        i=np.argwhere(x!=y); i[:,u]+=1; i[:,v]+=1; sens=x[x!=y]
        def au(du,dv): j=i.copy(); j[:,u]-=du; j[:,v]-=dv; return num[tuple(j.T)]
        q=np.stack([au(1,1),au(0,1),au(0,0),au(1,0)],1); q[sens]=q[sens][:,::-1]; F+=[q[:,[0,1,2]],q[:,[0,2,3]]]
    h=pas*.7; N=np.stack([f(V+A(d)*h)-f(V-A(d)*h) for d in np.eye(3)],-1); N/=np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]; F=np.concatenate(F)
    T_=V[F]; dos=np.einsum('ij,ij->i',np.cross(T_[:,1]-T_[:,0],T_[:,2]-T_[:,0]),N[F].sum(1))<0; F[dos]=F[dos][:,::-1]
    return V,N,F
CACHE={}
def forme(nom,f,lo,hi,pas,bsdf,M=np.eye(4)):
    if nom not in CACHE: CACHE[nom]=nappe(f,lo,hi,pas)
    V,N,F=CACHE[nom]; forme.n+=1; fic=f'{sys.argv[1]}/_n{forme.n}.ply'; ecrire(fic,V@M[:3,:3].T+M[:3,3],N@np.linalg.inv(M[:3,:3]),F,V[:,:2])
    return {'type':'ply','filename':fic,'bsdf':{'type':'twosided','b':bsdf} if bsdf['type']!='principled' else bsdf}
forme.n=0
doux_=lambda c,r=.5,**k:pr(c,r,specular=.4,**({'sheen':.5,'sheen_tint':.6}|k)); verni=lambda c:pr(c,.16,specular=.6,clearcoat=1.,clearcoat_gloss=.97)
def scene(u):
    forme.n=0; H_=ry(u*.34)@rz(-.06+u*.03)@rx(.05); D={}
    peau=lambda f,ep=.02:(lambda p:np.maximum(f(p*A([1,1,0])),np.abs(tete(p))-ep)+(p[...,2]<0)*1.)
    D['tete']=forme('tete',tete,[-2.1,-1.6,-1.4],[2.1,2.3,1.5],.03,doux_(BL),H_)
    D['creux']=forme('creux',lambda p:np.minimum(*[np.maximum(oreille(p,s,.2)-.0,-(p[...,2]-.12)) for s in (-1,1)])-.0,[-2.1,.4,0.],[2.1,2.3,.6],.02,doux_(RO,.6),H_@tr(0,-.06,.17))
    oeil=lambda p,s:ell(p,[.62*s,.02,0],[.235,.31,9])
    D['yeux']=forme('yeux',peau(lambda p:np.minimum(oeil(p,-1),oeil(p,1)),.03),[-1,-.5,.6],[1,.5,1.35],.0125,verni(NO),H_)
    D['eclat']=forme('eclat',peau(lambda p:np.minimum.reduce([ell(p,[.62*s+dx,.02+dy,0],[r,r,9]) for s in (-1,1) for dx,dy,r in ((-.075,.13,.082),(.08,-.12,.045))]),.042),[-1,-.5,.6],[1,.5,1.38],.0125,{'type':'area'} and pr('ffffff',.3),H_)
    D['joues']=forme('joues',peau(lambda p:np.minimum(ell(p,[-1.02,-.36,0],[.25,.15,9]),ell(p,[1.02,-.36,0],[.25,.15,9])),.012),[-1.4,-.65,.3],[1.4,-.1,1.35],.0125,doux_('ff9fbd',.7),H_)
    D['nez']=forme('nez',lambda p:ell(p,[0,-.2,1.24],[.115,.08,.08]),[-.2,-.35,1.1],[.2,-.05,1.4],.01,verni(CO),H_)
    D['bouche']=forme('bouche',peau(lambda p:np.minimum(trait(p,arc(-.13,-.36,.13,.12,180,360),.026),trait(p,arc(.13,-.36,.13,.12,180,360),.026)),.016),[-.4,-.6,.9],[.4,-.25,1.4],.01,pr('7a2a48',.5),H_)
    mous=[((s*1.12,y,.86),(s*1.98,y+dy,.62)) for s in (-1,1) for y,dy in ((-.2,.12),(-.42,-.06))]
    D['moust']=forme('moust',lambda p:np.minimum.reduce([cap(p,a,b,.018,.009) for a,b in mous]),[-2.1,-.7,.5],[2.1,.1,1.],.0125,pr('d9a7b8',.5),H_)
    D['corps']=forme('corps',corps,[-2.2,-4,-1.7],[2.2,-1,1.3],.05,doux_(BL))
    D['collier']=forme('collier',lambda p:np.sqrt((np.linalg.norm(p[...,[0,2]]/A([1.12,.92]),axis=-1)-1)**2+(p[...,1]*1.)**2)-.13,[-1.5,-.3,-1.3],[1.5,.3,1.3],.03,verni(CO),tr(0,-1.32,-.1))
    D['grelot']=forme('grelot',lambda p:np.maximum(np.linalg.norm(p,axis=-1)-.27,-cap(p,[0,-.02,.3],[0,-.4,.2],.045,.045)),[-.35]*3,[.35]*3,.012,{'type':'roughconductor','material':'Au','alpha':.13},tr(0,-1.5,.98)@rz(u*.1))
    # une patte salue, l'autre pose ses doigts sur le bord de la tuile
    D['pg']=forme('pg',lambda p:patte(p,True),[-1,-2.8,-.7],[1,1.1,.7],.03,doux_(BL),tr(-2.05,-.72,.75)@rz(.3+u*.2)@ry(.12))
    D['cou']=forme('cou',coussin,[-.62,-.45,.15],[.62,.78,.75],.0125,doux_(JO,.34),tr(-2.05,-.72,.75)@rz(.3+u*.2)@ry(.12))
    D['pd']=forme('pd',lambda p:patte(p,False),[-1,-2.8,-.7],[1,1.1,.7],.03,doux_(BL),tr(1.5,-1.62,1.35)@rz(-.12)@rx(.55))
    for i,(x,y,z,r,a,c) in enumerate([(3.15,1.1,-1.2,.5,-.3,'ff5f98'),(-4.1,.95,-2.6,.6,.35,'ff7fae'),(4.9,-1.1,-2.4,.8,.25,'ffb3cf'),(-6.4,-1.0,-3.4,.8,-.3,'ffc2d8'),(2.7,-1.2,-1.,.3,.3,'ff5f98'),(-8.3,1.2,-4.4,.62,.2,'ff9dc0')]):
        D[f'c{i}']=forme('coeur',coeur,[-1,-.95,-.5],[1,.95,.5],.025,verni(c),tr(x,y+np.sin(u*2+i)*.09,z)@rz(a+u*.12)@ry(u*.4+(i%3-1)*.3)@np.diag([r,r,r,1.]))
    return D
if n==0: pass                                         # rien que les outils (oreille.py)
elif n==1:                                            # le chat seul, détouré
    D={'type':'scene','i':{'type':'path','max_depth':7,'hide_emitters':True},
       'jour':{'type':'constant','radiance':{'type':'rgb','value':[.86,.7,.78]}},
       'cle':{'type':'rectangle','to_world':T().look_at(origin=[-6,7,8],target=[0,0,0],up=[0,1,0])@T().scale(3.2),'emitter':{'type':'area','radiance':{'type':'rgb','value':[6.3,5.75,5.7]}}}}
    D|={k:v for k,v in scene(0).items() if not (k[0]=='c' and k[1:].isdigit()) and k not in('pg','cou')}
    D['pd2']=forme('pd',None,0,0,0,doux_(BL),tr(-1.5,-1.62,1.35)@rz(.12)@rx(.55))
    D['c']={'type':'perspective','fov':18.5,'fov_axis':'x','to_world':T().look_at(origin=[0,.6,14],target=[0,.17,0],up=[0,1,0]),'film':{'type':'hdrfilm','width':w,'height':h,'pixel_format':'rgba','rfilter':{'type':'gaussian'}},'sampler':{'type':'independent'}}
    r=mi.render(mi.load_dict(D),spp=spp); c=A(mi.OptixDenoiser([w,h])(r[...,:3])); a=np.clip(A(r[...,3:]),0,1); c=c/np.maximum(a,1e-3)
    c=np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,1)**(1/2.4)-.055)
    Image.fromarray((np.clip(np.dstack([c,a]),0,1)*255).astype(np.uint8),'RGBA').save(out+'.png')
else:
    for k in range(n):
        u=0 if n==1 else k/(n-1)*2-1
        D={'type':'scene','i':{'type':'path','max_depth':7},
           'jour':{'type':'constant','radiance':{'type':'rgb','value':[.8,.64,.72]}},
           'cle':{'type':'rectangle','to_world':T().look_at(origin=[-6,7,8],target=[0,0,0],up=[0,1,0])@T().scale(3.2),'emitter':{'type':'area','radiance':{'type':'rgb','value':[6.3,5.75,5.7]}}},
           'contre':{'type':'rectangle','to_world':T().look_at(origin=[7,4,-1],target=[0,0,0],up=[0,1,0])@T().scale(2.2),'emitter':{'type':'area','radiance':{'type':'rgb','value':[6,2.2,3.8]}}},
           'mur':{'type':'rectangle','to_world':T().translate([0,0,-7])@T().scale(40),'bsdf':{'type':'diffuse','reflectance':rgb('ff9cc3')}}}
        D|=scene(u)
        a=u*.07; D['c']={'type':'perspective','fov':43,'fov_axis':'x','to_world':T().look_at(origin=[-3.1+np.sin(a)*13,.5,np.cos(a)*13],target=[-3.1,.12,0],up=[0,1,0]),'film':{'type':'hdrfilm','width':w,'height':h,'rfilter':{'type':'gaussian'}},'sampler':{'type':'independent'}}
        r=mi.render(mi.load_dict(D),spp=spp,seed=k); r=mi.OptixDenoiser([w,h])(r[...,:3])
        Image.fromarray(A(mi.Bitmap(r).convert(mi.Bitmap.PixelFormat.RGB,mi.Struct.Type.UInt8,True))).save(f'{out}_{k:02d}.png')
