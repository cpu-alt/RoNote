"""Roblox 2017 : le logo d'alors, un carré percé posé de travers, et un personnage qui salue ; des vignettes de jeux flottent derrière."""
from pathlib import Path
exec(Path(__file__).with_name('retro.py').read_text(encoding='utf-8').split('def decor')[0])   # formes et personnage de 2008
from shapely.affinity import translate
PEAU,HAUT,BAS='f3cda6','0084d8','2b2f36'
lin=lambda c:A([((int(c[i:i+2],16)/255)+.055)**2.4/1.055**2.4 for i in (0,2,4)])
def obj(tag,L,b,D):
    f=f'{sys.argv[1]}/_17{tag}.ply'; v,nn,fa,uv=cat(L); ecrire(f,v,nn,fa,uv); D[tag]={'type':'ply','filename':f,'bsdf':b}
plast=lambda c:pr(c,.28,specular=.5,clearcoat=.5,clearcoat_gloss=.92)
def rond(l,h,r): return box(-l/2+r,-h/2+r,l/2-r,h/2-r).buffer(r,quad_segs=16)
carre=rond(4.7,4.7,.14).difference(rond(1.55,1.55,.07)); CARRE=contours(carre,.03)
CARTE,IMAGE=rond(3.1,3.9,.14),translate(rond(2.8,2.5,.08),0,.5); LIGNE=[translate(rond(l,.2,.08),-(2.8-l)/2,y) for l,y in ((2.1,-1.15),(1.3,-1.55))]
for k in range(n):
    u=0 if n==1 else k/(n-1)*2-1
    D={'type':'scene','i':{'type':'path','max_depth':7},'ciel':{'type':'constant','radiance':{'type':'rgb','value':.82}},
       'cle':{'type':'rectangle','to_world':T().look_at(origin=[-7,15,13],target=[5,2,0],up=[0,1,0]).scale([5,5,1]),'e':{'type':'area','radiance':{'type':'rgb','value':[5.6,5.5,5.3]}}},
       'sol':{'type':'rectangle','to_world':T().rotate([1,0,0],-90).scale([200,200,1]),'bsdf':{'type':'diffuse','reflectance':{'type':'rgb','value':[.9,.9,.9]}}}}
    M=tr(8.75,2.97,-1.4)@ry(-.42+u*.34)@rz(-.262)@tr(0,0,-.8); obj('logo',[plaque(carre,0,1.6,.1,None,M,None,5,CARRE)],plast('17191d'),D)
    P=perso(u); N=tr(-1.1,-1.6,1.2)                                # le même qu'en 2008, descendu de son mur, debout et rhabillé
    P[G]=[bloc(x,x+.98,0,2,-.5,.5,.05,tr(4.5,1.6,.9)@ry(-.2+u*.18)) for x in (-1,.02)]
    for c,neuf in ((J,PEAU),(B,HAUT),(G,BAS),(K,'16181c')): obj('p'+c,[(v@N[:3,:3].T+N[:3,3],a,b,d,e) for v,a,b,d,e in P[c]],plast(neuf),D)
    Q=N@tr(4.5,1.6,.9)@ry(-.2+u*.18); t=Point(0,0).buffer(.7,quad_segs=32); v=Point(0,0).buffer(.72,quad_segs=32).union(box(-.6,-1.25,.6,0).buffer(.12)); obj('cap',[plaque(t,5.08,5.66,.26,None,Q@up(),k=8,ct=contours(t,.04)),plaque(v,5.04,5.15,.05,None,Q@up(),k=4,ct=contours(v,.04))],plast('e2231a'),D)
    for i,(x,y,z,a,c) in enumerate([(-.3,4.3,-9,.2,'02b757'),(13.4,4.7,-9,-.3,'f68802')]):
        M=tr(x,y+u*(.12 if i else -.12),z)@ry(a+u*.2)
        obj(f'c{i}',[plaque(CARTE,0,.16,.05,None,M,None,4,contours(CARTE,.04))],plast('ffffff'),D); obj(f'i{i}',[plaque(IMAGE,.15,.2,.02,None,M,None,3,contours(IMAGE,.04))],plast(c),D)
        obj(f'l{i}',[plaque(q,.15,.19,.02,None,M,None,3,contours(q,.03)) for q in LIGNE],plast('b8b8b8'),D)
    a=-.1+u*.1; but=A([1.9,3.35,0]); cam=but+A([np.sin(a)*27,2.2,np.cos(a)*27])
    D['c']={'type':'perspective','fov':38,'fov_axis':'x','to_world':T().look_at(origin=cam.tolist(),target=(but+A([.2,.35,0])).tolist(),up=[0,1,0]),'film':{'type':'hdrfilm','width':w,'height':h,'rfilter':{'type':'gaussian'}},'sampler':{'type':'independent'}}
    r=mi.OptixDenoiser([w,h])(mi.render(mi.load_dict(D),spp=spp,seed=k)[...,:3])
    Image.fromarray(A(mi.Bitmap(r).convert(mi.Bitmap.PixelFormat.RGB,mi.Struct.Type.UInt8,True))).save(f'{out}_{k:02d}.png')
