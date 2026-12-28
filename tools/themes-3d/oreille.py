"""Une oreille de chat détourée, à poser sur une photo de profil : coque creuse, dedans rose, et du poil (des mèches, une par une).
python oreille.py <dossier de travail> <largeur> <hauteur> <spp> 0 <sortie> [robe]. La gauche ; la droite est son miroir (CSS)."""
import sys
robe=sys.argv[7] if len(sys.argv)>7 else 'blanc'; sys.argv=sys.argv[:7]; sys.argv[5]='0'
from neko import *
from PIL import ImageFilter
FOND,POIL,BOUT,DEDANS,TOUFFE={'blanc':('fffaf8','fffdfc','fff0f4','ff6f9f','ffffff'),'rose':('ff9fc2','ffaaca','ffd3e3','ff5f98','ffe6ef'),'noir':('2b2230','3a2f41','5a4660','ff7fae','6a5570')}[robe]
R=np.random.default_rng(4)
plie=lambda p:p-np.stack([.075*(p[...,1]+.2)**2*(p[...,1]>-.2),0*p[...,0],-.03*p[...,1]**2],-1)*A([-1,1,1])  # la pointe part vers le dehors
crane=lambda p:2.35-np.linalg.norm(p*A([1,1,.8])-A([.12,-2.5,0]),axis=-1)   # elle se pose sur une tête ronde
def dehors(p): q=plie(p)*A([1,1,1.5]); return np.maximum(doux(cap(q,[-.3,-.1,0],[-.03,1.62,0],.64,.15),cap(q,[.34,-.16,0],[.03,1.58,0],.64,.15),.25),crane(p))
def dedans(p): q=plie(p)-A([.02,-.04,.5]); q=np.stack([q[...,0],q[...,1],(q[...,2]+.25*p[...,1])*1.2],-1); return doux(cap(q,[-.25,-.1,0],[-.01,1.4,0],.52,.1),cap(q,[.27,-.14,0],[.02,1.36,0],.52,.1),.25)
B=([-1.4,-1.,-.9],[1.5,2.1,.9],.016)
coque=lambda p:np.maximum(dehors(p),-(dedans(p)-.03)); peau=lambda p:np.maximum(np.maximum(dehors(p)+.012,dedans(p)-.03),-dedans(p))
D={'coque':forme('coque',coque,*B,doux_(FOND,.7)),'peau':forme('peau',peau,*B,doux_(DEDANS,.5,sheen=.9))}
def semer(nom,k):                                      # des points au hasard sur une surface, avec leur normale
    V,N,F=CACHE[nom]; T_=V[F]; a=np.linalg.norm(np.cross(T_[:,1]-T_[:,0],T_[:,2]-T_[:,0]),axis=1); i=R.choice(len(F),k,p=a/a.sum()); b=R.dirichlet((1,1,1),k)[...,None]
    n=(N[F[i]]*b).sum(1); return (T_[i]*b).sum(1),n/np.linalg.norm(n,axis=1)[:,None]
def meches(nom,P,dirs,L,r,bsdf,tombe):                 # une mèche : quatre points, de plus en plus fine
    f=f'{sys.argv[1]}/_{nom}.txt'; o=[]
    for p,d,l,t in zip(P,dirs,L,tombe):
        o.append('\n'.join('%.4f %.4f %.4f %.5f'%(*(p+d*l*s+t*l*s*s),r*(1-s*.85)) for s in (-.15,0,.35,.7,1.)))
    open(f,'w').write('\n\n'.join(o)+'\n'); return {'type':'bsplinecurve','filename':f,'bsdf':bsdf}
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1),1e-9)[...,None]
P,N=semer('coque',90000); garde=dedans(P)>.05; P,N=P[garde],N[garde]; haut=A([.0,1.,0]); k=len(P)
sens=unit(haut-N*(N@haut)[:,None]+R.normal(0,.22,(k,3))); d=unit(N*.55+sens); L=R.uniform(.09,.19,k)*np.interp(P[:,1],[-.6,.2,1.7],[1.45,1.,.62])
m=R.random(k)<.3
D['poil']=meches('poil',P[~m],d[~m],L[~m],.0062,pr(POIL,.55,sheen=.6,specular=.3),R.normal(0,.12,(k,3))[~m]); D['bout']=meches('bout',P[m],d[m],L[m]*1.1,.0062,pr(BOUT,.55,sheen=.6,specular=.3),R.normal(0,.16,(k,3))[m])
# les longues mèches du dedans, au pied et sur le bord
P,N=semer('peau',60000); pied=(crane(P)>-.34)&(dedans(P)<.012); bord=(np.abs(dehors(P)+.012)<.05)&(P[:,1]<.75)&(P[:,2]>.0); g=(pied&(R.random(len(P))<.032))|(bord&(R.random(len(P))<.02)); P=P[g]; k=len(P)
vers=unit(np.c_[-P[:,0]*.55+R.normal(0,.2,k),np.full(k,.9),np.full(k,.42)+R.normal(0,.1,k)]); D['touffe']=meches('touffe',P,vers,R.uniform(.26,.66,k),.0075,pr(TOUFFE,.5,sheen=.6),np.c_[R.normal(0,.12,(k,2)),R.uniform(-.25,0,k)])
D|={'type':'scene','i':{'type':'path','max_depth':8,'hide_emitters':True},'jour':{'type':'constant','radiance':{'type':'rgb','value':[.78,.66,.73]}},
    'cle':{'type':'rectangle','to_world':T().look_at(origin=[-4,7,7],target=[0,.6,0],up=[0,1,0])@T().scale(2.6),'emitter':{'type':'area','radiance':{'type':'rgb','value':[7.4,6.8,6.7]}}},
    'c':{'type':'perspective','fov':14.2,'fov_axis':'x','to_world':T().look_at(origin=[-1.2,1.6,12],target=[.03,.72,0],up=[0,1,0]),'film':{'type':'hdrfilm','width':w,'height':h,'pixel_format':'rgba','rfilter':{'type':'gaussian'}},'sampler':{'type':'independent'}}}
r=mi.render(mi.load_dict(D),spp=spp); a=np.clip(A(r[...,3:]),0,1); c=A(r[...,:3])/np.maximum(a,1e-3)
c=np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,1)**(1/2.4)-.055)
Image.fromarray((np.clip(np.dstack([c,a]),0,1)*255).astype(np.uint8),'RGBA').save(out+'.png')
