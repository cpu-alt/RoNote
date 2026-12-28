import sys
from lib import *
w,h,spp,n,out=int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]),sys.argv[6]
A=np.array; lin=lambda c:A([((int(c[i:i+2],16)/255)+.055)**2.4/1.055**2.4 for i in (0,2,4)])
def lisse(ct,sg=7):
    k=np.exp(-np.arange(-24,25)**2/2/sg**2); k/=k.sum(); o=[]
    for p,_ in ct:
        q=np.stack([np.convolve(np.r_[p[-24:,i],p[:,i],p[:24,i]],k,'valid') for i in (0,1)],1); t=np.roll(q,-1,0)-np.roll(q,1,0); t/=np.linalg.norm(t,axis=1)[:,None]; o.append((q,np.stack([t[:,1],-t[:,0]],1)))
    return o
s=forme_R(.36); V,N,F,uv,_=plaque(s,-.66,.66,.35,None,tr(-2.0,-2.3,0),k=16,ct=lisse(contours(s,.015))); f=sys.argv[1]+'/_r.ply'; ecrire(f,V,N,F,uv)
# le fond : neutre, trois bandes de lumière blanche, que l'épaisseur du R attrape et tord
H,L=360,640; yy,xx=np.mgrid[0:H,0:L]; xx=xx/L*16-8; yy=4.5-yy/H*9; bg=np.tile(lin('0c0d10'),(H,L,1))+lin('566078')*(.8*np.exp(-((xx/3.6)**2+((yy-1.3)/2.2)**2)))[...,None]
for x,l,g in [(-1.35,.15,.8),(.1,.42,1.0),(1.6,.15,.8)]: bg=bg+lin('eef3ff')*(g*np.exp(-((xx-x-.42*(yy-.9))/l)**2)*np.exp(-((yy-1.2)/2.1)**6))[...,None]
for k in range(n):
    u=0 if n==1 else k/(n-1)*2-1; a=-.3+u*.3
    M=T().translate([0,.86,0]).rotate([1,0,0],8-3*abs(u)).rotate([0,1,0],float(np.degrees(a))).scale(.54)
    q=lambda o,tg,sx,sy,v:{'type':'rectangle','to_world':T().look_at(origin=o,target=tg,up=[0,1,.01]).scale([sx,sy,1]),'e':{'type':'area','radiance':{'type':'rgb','value':v}}}
    D={'type':'scene','i':{'type':'path','max_depth':20,'hide_emitters':False},
     'fond':{'type':'rectangle','to_world':T().translate([0,0,-3.2]).scale([8,4.5,1]),'b':{'type':'diffuse','reflectance':{'type':'rgb','value':0}},'e':{'type':'area','radiance':{'type':'bitmap','bitmap':mi.Bitmap(bg[::-1].copy().astype(np.float32)),'raw':True,'wrap_mode':'clamp'}}},
     'amb':{'type':'constant','radiance':{'type':'rgb','value':[.045,.05,.06]}},
     'l1':q([-3.4,5.4,4],[0,1,0],1.7,.5,[15,16,18]),'l2':q([5.4,2.4,3],[0,1,0],.28,1.9,[14,15,18]),'l3':q([-5.6,.4,2.4],[0,1,0],.2,1.6,[5,6.5,9]),
     'r':{'type':'ply','filename':f,'to_world':M,'bsdf':{'type':'dielectric','int_ior':1.46}},
     'c':{'type':'perspective','fov':34,'fov_axis':'x','to_world':T().look_at(origin=[0,0,14],target=[0,0,0],up=[0,1,0]),'film':{'type':'hdrfilm','width':w,'height':h,'rfilter':{'type':'gaussian'}},'sampler':{'type':'independent'}}}
    r=mi.OptixDenoiser([w,h])(mi.render(mi.load_dict(D),spp=spp,seed=k)[...,:3])
    Image.fromarray(A(mi.Bitmap(r).convert(mi.Bitmap.PixelFormat.RGB,mi.Struct.Type.UInt8,True))).save(f'{out}_{k:02d}.png')
