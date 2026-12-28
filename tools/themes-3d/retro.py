import sys
from lib import *
w,h,spp,n,out=int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]),sys.argv[6]
A=np.array
def up(M=np.eye(4)): return M@rx(-np.pi/2)            # l'extrusion (z) devient la hauteur (y)
def cat(L):
    V,N,F,U,b=[],[],[],[],0
    for v,nn,f,uv,_ in L: V.append(v);N.append(nn);F.append(f+b);U.append(uv);b+=len(v)
    return np.concatenate(V),np.concatenate(N),np.concatenate(F),np.concatenate(U)
def coins(x0,x1,z0,z1,r,k=5):                       # contour exact : quatre coins arrondis, des côtés droits
    p,n=[],[]
    for cx,cy,a0 in ((x1-r,-z0-r,0),(x0+r,-z0-r,90),(x0+r,-z1+r,180),(x1-r,-z1+r,270)):
        for a in np.radians(np.linspace(a0,a0+90,k)): n.append([np.cos(a),np.sin(a)]); p.append([cx+r*n[-1][0],cy+r*n[-1][1]])
    return [(A(p),A(n))]
def bloc(x0,x1,y0,y1,z0,z1,bv=.035,M=np.eye(4)): return plaque(box(x0,-z1,x1,-z0),y0,y1,bv,None,M@up(),k=3,ct=coins(x0,x1,z0,z1,bv*1.05))
C=Point(0,0).buffer(.3,quad_segs=8); CT=contours(C,.06); S0=plaque(C,0,.2,.035,None,up(),k=3,ct=CT)
def studs(xs,zs,y,M=np.eye(4)):
    o=[]
    for x in xs:
        for z in zs: v,nn,f,uv,_=S0; o.append([(v+[x,y,z])@M[:3,:3].T+M[:3,3],nn@M[:3,:3].T,f,uv,None])
    return o
def brique(x,z,l,p,y,ht=1.2,M=np.eye(4)): return [bloc(x,x+l,y,y+ht,z,z+p,M=M)]+studs(np.arange(l)+x+.5,np.arange(p)+z+.5,y+ht,M)
V2='2f9e44'; V,J,B,G,R,K,W='4b974b','f5cd30','0d69ac','a4bd47','c4281c','16181c','f2f3f3'
def perso(u):
    M=tr(4.5,1.6,.9)@ry(-.2+u*.18); o={J:[],B:[],G:[],K:[]}
    o[G]+=[bloc(-1,-.02,2.,3.,-.5,1.5,.05,M),bloc(.02,1,2.,3.,-.5,1.5,.05,M)]
    o[B]+=[bloc(-1,1,2,4,-.5,.5,.05,M)]
    o[J]+=[bloc(1.02,2,2,4,-.5,.5,.05,M)]
    # l'autre bras salue
    E=M@tr(-1.44,3.5,.0)@rz(-2.86-u*.2)@tr(1.52,-3.5,0); o[J]+=[bloc(-2.0,-1.02,2,4,-.48,.48,.05,E@tr(0,0,.0))]
    t=Point(0,0).buffer(.62,quad_segs=32); o[J]+=[plaque(t,4.02,5.22,.2,None,M@up(),k=8,ct=contours(t,.04))]
    c=Point(0,0).buffer(.3,quad_segs=24); o[J]+=[plaque(c,5.2,5.42,.04,None,M@up(),k=4,ct=contours(c,.04))]
    # le visage, enroulé sur la tête
    from shapely.affinity import scale,translate
    oeil=scale(Point(0,0).buffer(1,quad_segs=16),.075,.15); a=np.linspace(-2.55,-.59,40)
    bouche=__import__('shapely').geometry.LineString(np.c_[np.cos(a)*.34,np.sin(a)*.3+4.62]).buffer(.036)
    def plie(P,nn): th=P[:,0]/.62; r=.62+P[:,2]; s,c=np.sin(th),np.cos(th); return np.c_[r*s,P[:,1],r*c],np.c_[nn[:,2]*s+nn[:,0]*c,nn[:,1],nn[:,2]*c-nn[:,0]*s]
    for f in (translate(oeil,-.2,4.8),translate(oeil,.2,4.8),bouche): o[K]+=[plaque(f,-.01,.012,.004,None,M,plie,3,contours(f,.02))]
    return o
def decor():
    o={V:[],J:[],B:[],R:[],W:[]}
    o[V]+=[bloc(-34,56,-1.2,0,-46,14)]+studs(np.arange(-34,56)+.5,np.arange(-46,14)+.5,0)
    # le mur : de grosses briques, une par couleur, montées en quinconce
    for c,x,z,l,p,y in ((W,-1,-1,3,3,0),(J,2,-1,4,3,0),(B,6,-1,7,3,0),(R,1,-1,6,3,1.8),(V2,7,-1,5,3,1.8),(J,8.6,-1,3,3,3.6)): o.setdefault(c,[]).extend(b for b in brique(x,z,l,p,y,1.8) if not (c==R and np.ptp(b[0][:,0])<1 and 3<b[0][:,0].mean()<6))
    n=[]
    for x,y,z,l,p,q in [(-12,6.6,-62,13,1.5,4),(-9,8.0,-62,7,1.4,4),(10,8.4,-70,9,1.3,4),(12,9.6,-70,5,1.2,4),(38,6.9,-64,13,1.6,4),(41,8.4,-64,6,1.4,4)]: n.append(bloc(x,x+l,y,y+p,z,z+q,.2))
    return o,n
def obj(tag,L,b,D):
    f=f'{sys.argv[1]}/_{tag}.ply'; v,nn,fa,uv=cat(L); ecrire(f,v,nn,fa,uv); D[tag]={'type':'ply','filename':f,'bsdf':b}
plast=lambda c:pr(c,.3,specular=.45,clearcoat=.35,clearcoat_gloss=.9)
sky=np.zeros((256,8,3),np.float32); y=np.linspace(1,-1,256)[:,None]; t=np.clip(y/.15,0,1)**.9
lin=lambda c:A([((int(c[i:i+2],16)/255)+.055)**2.4/1.055**2.4 for i in (0,2,4)]); sky[:]=(lin('c4e6fb')*(1-t)+lin('3f95e6')*t)[:,None]
fixe,nuages=decor(); im=[]
for k in range(n):
    u=0 if n==1 else k/(n-1)*2-1
    D={'type':'scene','i':{'type':'path','max_depth':7},'ciel':{'type':'envmap','bitmap':mi.Bitmap(sky),'scale':1.},
       'soleil':{'type':'directional','direction':[.5,-1,-.85],'irradiance':{'type':'rgb','value':[4.3,3.95,3.4]}}}
    P=perso(u)
    for i,c in enumerate({*fixe,*P}): 
        L=fixe.get(c,[])+P.get(c,[])
        if L: obj(f'm{i}',L,plast(c),D)
    obj('nu',nuages,{'type':'diffuse','reflectance':{'type':'rgb','value':.95}},D)
    a=-.34+u*.12; but=A([1.6,3.75,0]); cam=but+A([np.sin(a)*26,2.5,np.cos(a)*26]); 
    D['c']={'type':'perspective','fov':40,'fov_axis':'x','to_world':T().look_at(origin=cam.tolist(),target=(but+A([.2,.55,0])).tolist(),up=[0,1,0]),'film':{'type':'hdrfilm','width':w,'height':h,'rfilter':{'type':'gaussian'}},'sampler':{'type':'independent'}}
    s=mi.load_dict(D); r=mi.render(s,spp=spp,seed=k)
    r=mi.OptixDenoiser([w,h])(r[...,:3])
    r=A(mi.Bitmap(r).convert(mi.Bitmap.PixelFormat.RGB,mi.Struct.Type.UInt8,True)); im.append(Image.fromarray(r))
    im[-1].save(f'{out}_{k:02d}.png')
