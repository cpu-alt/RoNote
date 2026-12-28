"""Formes communes aux scènes des tuiles de thèmes : extrusions à bords arrondis, le R de RoNote, couleurs. Voir faire.py."""
import sys,numpy as np,mitsuba as mi,mapbox_earcut as ec
from shapely.geometry import Polygon,Point,box
from shapely.ops import unary_union
from PIL import Image
mi.set_variant('cuda_ad_rgb')
T=mi.ScalarTransform4f
H,TT,CY,CX,RO,RI=4.6,1.22,3.2,2.12,1.4,.36
def forme_R(coin=.1):
    pan=unary_union([box(0,CY-RO,CX,H),Point(CX,CY).buffer(RO,quad_segs=64)])
    trou=unary_union([box(TT,CY-RI,CX,CY+RI),Point(CX,CY).buffer(RI,quad_segs=48)])
    jambe=Polygon([(1.55,CY-RO+.25),(2.62,0),(4.02,0),(2.75,2.4)])
    s=unary_union([box(0,0,TT,H),pan,jambe]).difference(trou)
    if coin: s=s.buffer(-coin,quad_segs=24).buffer(coin,quad_segs=24); s=s.buffer(coin*.35,quad_segs=16).buffer(-coin*.35,quad_segs=16)
    return s
def contours(s,pas=.025):
    o=[]
    for k,r in enumerate([s.exterior,*s.interiors]):
        n=int(r.length/pas); p=np.array([r.interpolate(i/n,normalized=True).coords[0] for i in range(n)])
        if Polygon(p).exterior.is_ccw!=(k==0): p=p[::-1]
        t=np.roll(p,-1,0)-np.roll(p,1,0); t/=np.linalg.norm(t,axis=1)[:,None]
        o.append((p,np.stack([t[:,1],-t[:,0]],1)))
    return o
def mesh(nom,V,N,F,bsdf,uv): return [V,N,F,uv,bsdf]
def ecrire(f,V,N,F,uv):
    v=np.c_[V,N,uv].astype('<f4'); t=np.empty(len(F),dtype=[('n','u1'),('i','<i4',3)]); t['n']=3; t['i']=F
    with open(f,'wb') as h:
        h.write(("ply\nformat binary_little_endian 1.0\nelement vertex %d\n"%len(v)+"".join("property float %s\n"%x for x in "x y z nx ny nz u v".split())+"element face %d\nproperty list uchar int vertex_indices\nend_header\n"%len(t)).encode()); h.write(v.tobytes()); h.write(t.tobytes())
def plaque(s,z0,z1,bv,bsdf,M=np.eye(4),plie=None,k=8,ct=None):
    """Extrusion à bords arrondis. M : placement. plie(V,N) : déformation facultative."""
    ct=ct or contours(s); V,N,F=[],[],[]; b=0
    a=np.linspace(0,np.pi/2,k+1); prof=[(bv*(1-np.sin(x)),z0+bv*(1-np.cos(x)),np.sin(x),-np.cos(x)) for x in a]+[(bv*(1-np.cos(x)),z1-bv*(1-np.sin(x)),np.cos(x),np.sin(x)) for x in a]
    for p,n in ct:
        m=len(p)
        for d,z,nr,nz in prof: V.append(np.c_[p-n*d,np.full(m,z)]); N.append(np.c_[n*nr,np.full(m,nz)])
        i=np.arange(m); j=(i+1)%m
        for r in range(len(prof)-1):
            q=b+r*m; F+= [np.c_[q+i,q+j,q+m+j],np.c_[q+i,q+m+j,q+m+i]]
        b+=len(prof)*m
    P=[p-n*bv for p,n in ct]; al=np.concatenate(P); fin=np.cumsum([len(p) for p in P]).astype(np.uint32)
    tr=np.array(ec.triangulate_float64(al,fin)).reshape(-1,3)
    A=al[tr]; e1,e2=A[:,1]-A[:,0],A[:,2]-A[:,0]; sg=e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0]<0; tr[sg]=tr[sg][:,::-1]
    for z,nz in ((z0,-1),(z1,1)):
        V.append(np.c_[al,np.full(len(al),z)]); N.append(np.tile([0,0,nz],(len(al),1))); F.append((tr if nz>0 else tr[:,::-1])+b); b+=len(al)
    V,N,F=np.concatenate(V),np.concatenate(N),np.concatenate(F); uv=V[:,:2]*.2
    if plie: V,N=plie(V,N)
    V=V@M[:3,:3].T+M[:3,3]; N=N@M[:3,:3].T
    return mesh('p',V,N,F,bsdf,uv)
def ry(a): c,s=np.cos(a),np.sin(a); return np.array([[c,0,s,0],[0,1,0,0],[-s,0,c,0],[0,0,0,1.]])
def rx(a): c,s=np.cos(a),np.sin(a); return np.array([[1,0,0,0],[0,c,-s,0],[0,s,c,0],[0,0,0,1.]])
def rz(a): c,s=np.cos(a),np.sin(a); return np.array([[c,-s,0,0],[s,c,0,0],[0,0,1,0],[0,0,0,1.]])
def tr(x,y,z): m=np.eye(4); m[:3,3]=x,y,z; return m
# ---- matières
rgb=lambda h:{'type':'rgb','value':[((int(h[i:i+2],16)/255)+.055)**2.4/1.055**2.4 if int(h[i:i+2],16)>10 else int(h[i:i+2],16)/255/12.92 for i in (0,2,4)]}
def pr(c,r=.4,**k): return {'type':'principled','base_color':rgb(c) if isinstance(c,str) else c,'roughness':r,**k}
