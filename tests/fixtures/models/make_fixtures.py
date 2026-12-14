# Minimal GLB writer for tests: a box (static) or a box skinned to 2 bones with one animation clip.
import json, struct, sys, math
def box(w,h,d, y0=0.0):
    xs=[-w/2,w/2]; ys=[y0,y0+h]; zs=[-d/2,d/2]
    P=[(x,y,z) for x in xs for y in ys for z in zs]
    F=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    idx=[]
    for a,b,c,e in F: idx+= [a,b,c,a,c,e]
    return P, idx
def pack(fmt, vals): return b''.join(struct.pack(fmt,*v) if isinstance(v,tuple) else struct.pack(fmt,v) for v in vals)
def write(path, skinned, size, clipname='Walking'):
    w,h,d=size; P,idx=box(w,h,d)
    bufs=[]; views=[]; accs=[]
    def add(data, target=None):
        off=sum(len(b) for b in bufs); pad=(-len(data))%4; bufs.append(data+b'\0'*pad)
        v={'buffer':0,'byteOffset':off,'byteLength':len(data)}
        if target: v['target']=target
        views.append(v); return len(views)-1
    def acc(view, ctype, count, typ, mn=None, mx=None):
        a={'bufferView':view,'componentType':ctype,'count':count,'type':typ}
        if mn is not None: a['min']=mn; a['max']=mx
        accs.append(a); return len(accs)-1
    pa=acc(add(pack('<3f',P),34962),5126,len(P),'VEC3',[min(p[i] for p in P) for i in range(3)],[max(p[i] for p in P) for i in range(3)])
    ia=acc(add(pack('<H',idx),34963),5123,len(idx),'SCALAR')
    attrs={'POSITION':pa}
    g={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'materials':[{'pbrMetallicRoughness':{'baseColorFactor':[0.6,0.6,0.6,1]}}]}
    prim={'attributes':attrs,'indices':ia,'material':0}
    if not skinned:
        g['nodes']=[{'mesh':0,'name':'body'}]
    else:
        J=[(0 if p[1]<h/2 else 1,0,0,0) for p in P]; W=[(1.0,0,0,0) for p in P]
        attrs['JOINTS_0']=acc(add(pack('<4H',J),34962),5123,len(P),'VEC4')
        attrs['WEIGHTS_0']=acc(add(pack('<4f',W),34962),5126,len(P),'VEC4')
        ibm=[(1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1),(1,0,0,0, 0,1,0,0, 0,0,1,0, 0,-h/2,0,1)]
        ibma=acc(add(pack('<16f',ibm)),5126,2,'MAT4')
        # nodes: 0 root(scene) -> 1 mesh, 2 hips bone -> 3 spine bone
        g['nodes']=[{'name':'Armature','children':[1,2]},{'name':'body','mesh':0,'skin':0},{'name':'Hips','children':[3]},{'name':'Spine','translation':[0,h/2,0]}]
        g['skins']=[{'joints':[2,3],'inverseBindMatrices':ibma,'skeleton':2}]
        T=[0,0.5,1.0]; Q=[(0,0,0,1),(0,0,math.sin(0.2),math.cos(0.2)),(0,0,0,1)]
        ta=acc(add(pack('<f',T)),5126,3,'SCALAR',[0.0],[1.0]); qa=acc(add(pack('<4f',Q)),5126,3,'VEC4')
        g['animations']=[{'name':clipname,'samplers':[{'input':ta,'output':qa,'interpolation':'LINEAR'}],'channels':[{'sampler':0,'target':{'node':3,'path':'rotation'}}]}]
    g['meshes']=[{'primitives':[prim]}]
    g['bufferViews']=views; g['accessors']=accs
    bin_=b''.join(bufs); g['buffers']=[{'byteLength':len(bin_)}]
    js=json.dumps(g).encode(); js+=b' '*((-len(js))%4)
    out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(bin_))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(bin_),0x004E4942)+bin_
    open(path,'wb').write(out)
o=sys.argv[1]
write(o+'/human.glb',True,(0.5,2.0,0.3))
write(o+'/human_run.glb',True,(0.5,2.0,0.3),'Running')
write(o+'/dog.glb',False,(0.3,0.6,0.9))
write(o+'/car_sedan.glb',False,(1.7,1.4,4.0))
write(o+'/crate.glb',False,(1,1,1))
write(o+'/gun_pistol.glb',False,(0.03,0.12,0.2))
