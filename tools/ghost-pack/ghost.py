"""Run in Blender. Editable 2D Bezier rigs, 24-frame seamless cycle."""
import bpy, math, json, os
from math import sin,cos,pi
from mathutils.geometry import interpolate_bezier
from pathlib import Path
out=Path(__file__).parent
scene=bpy.data.scenes.new("Gangio | Snow Day")
bpy.context.window.scene=scene
scene.frame_end=24
scene.render.fps=16
scene.render.film_transparent=True
scene.view_settings.view_transform="Standard"
cam=bpy.data.cameras.new('Sticker sheet')
cam.type='ORTHO'
cam.ortho_scale=780
cam.clip_end=2000
obj=bpy.data.objects.new('Front',cam)
obj.location=(260,-130,900)
scene.collection.objects.link(obj)
scene.camera=obj
scene.render.resolution_x=1536
scene.render.resolution_y=1024
ink='2c194e';milk='fffaff';shade='dcd2ff'; grape='8045eb';plum='46218a';mint='59e7c8';rose='ff629a';sun='ffcf53'
def rig(label,x=0,y=0,parent=None):
    o=bpy.data.objects.new(label,None)
    col.objects.link(o)
    o.parent=parent
    o.location=(x,-y,0)
    return o
def keys(o,fn):
    base=o.location.copy()
    for i in range(0,25,2):
        x,y,a,sx,sy=fn(i*pi/12)
        o.location.x=base.x+x;o.location.y=base.y-y
        o.rotation_euler.z=a;o.scale=(sx,sy,1)
        for k in ['location','rotation_euler','scale']:o.keyframe_insert(data_path=k,frame=i+1)
def shape(parent,c,pts,l=4,sharp=False):
    curve=bpy.data.curves.new('Cel','CURVE')
    curve.dimensions='2D'
    sp=curve.splines.new('BEZIER')
    sp.bezier_points.add(len(pts)-1)
    for p,(x,y) in zip(sp.bezier_points,pts):
        p.co=(x,-y,0)
        p.handle_left_type=p.handle_right_type='VECTOR' if sharp else 'AUTO'
    sp.use_cyclic_u=True
    o=bpy.data.objects.new('Ink '+c,curve)
    col.objects.link(o);o.parent=parent;o.location.z=len(parts)*.1
    mat=bpy.data.materials.get("Cel "+c)
    if not mat:
        mat=bpy.data.materials.new("Cel "+c)
        mat.use_nodes=True
        nodes=mat.node_tree.nodes
        e=nodes.new("ShaderNodeEmission")
        color=[(n/255)**2.2 for n in bytes.fromhex(c)]+[1]
        e.inputs[0].default_value=color; mat.diffuse_color=color
        mat.node_tree.links.new(e.outputs[0],next(n for n in nodes if n.type=='OUTPUT_MATERIAL').inputs[0])
    curve.materials.append(mat)
    parts.append((o,c,l))
def dot(p,c,x,y,w,h,l=0):
    shape(p,c,[(x-w,y),(x,y-h),(x+w,y),(x,y+h)],l)
def heart(p,x,y,r):
    shape(p,rose,[(x+r*a,y+r*b) for a,b in [(0,-.52),(-.6,-.85),(-1,-.28),(0,1), (1,-.28),(.6,-.85)]],3)
    dot(p,milk,x-r*.55,y-r*.38,r*.19,r*.12)
def shine(p,x,y,r,c=sun):
    shape(p,c,[(x+r*a,y+r*b) for a,b in [(0,-1),(.29,-.29),(.85,0),(.29,.29),(0,1),(-.29,.29),(-.85,0),(-.29,-.29)]],2,True)
def make(k):
    body=rig('Bounce',ox,oy)
    keys(body,lambda t:(3*sin(t),6*cos(t)+ (3*sin(6*t) if k==4 else 0),.09*sin(t)-.07,.98+.018*cos(t*2),.98-.018*cos(t*2)))
    shape(body,grape,[(-83,-12),(-76,-63),(-46,-92),(0,-102),(50,-92),(80,-60),(83,-12),(68,-40),(38,-70),(-38,-70),(-65,-40)])
    shape(body,'d4b8ff',[(-63,-74),(-30,-94),(20,-96),(-27,-88)],0)
    shape(body,shade,[(-72,-29),(-42,-64),(0,-54),(37,-65),(70,-35),(74,29),(47,71),(0,85),(-46,90),(-96,84),(-112,60),(-70,62),(-78,14)])
    shape(body,milk,[(-69,-27),(-42,-61),(0,-51),(37,-62),(67,-32),(69,21),(43,61),(3,74),(-50,82),(-95,76),(-105,62),(-65,58),(-69,21)],0)
    for j in [-1,1]:
        dot(body,mint,72*j,-7,21,39,4)
        dot(body,plum,85*j,-8,20,36,4)
        dot(body,grape,88*j,-12,16,28)
        dot(body,'b994ff',90*j,-24,10,11)
        dot(body,milk,92*j,-28,6,4)
        dot(body,'ffb6cf',39*j,12,11,6)
        face=rig('Eye',j*28,-9,body)
        keys(face,lambda t:(0,0,0,1,1-.93*max(0,cos(t-4.2))**44 if k in [0,5] else 1))
        if k==1:heart(face,0,0,14)
        elif k==2 or k==3 or (k==0 and j==1):
            v=1 if k!=3 else -1
            shape(face,ink,[(-11,3*v),(0,-8*v),(11,3*v),(0,-1*v)],0)
        elif k==5:shine(face,0,0,15)
        else:
            dot(face,ink,0,0,8,14)
            dot(face,milk,2,-6,3,4)
            dot(face,'9974fa',-2,7,3,2)
        if k==4: shape(face,ink,[(-j*13,-11),(j*12,-22),(j*9,-15),(-j*11,-5)],0,True)
        if k==2:
            tear=rig('Tear',43*j,-4,body)
            keys(tear,lambda t,j=j:(j*(8+9*sin(2*t)),13-10*cos(2*t),j*.6,1,1))
            dot(tear,'6fdbff',0,0,5,9,2)
    if k==3: dot(body,ink,0,17,6,7)
    elif k==4:shape(body,ink,[(-14,21),(0,9),(14,21),(0,16)],0)
    else:
        shape(body,'651b49',[(-14,10),(0,12),(14,10),(9,26),(0,31),(-10,26)],3)
        dot(body,'ff799b',0,24,8,5)
    shape(body,plum,[(-86,12),(-68,32),(-30,36),(-29,42),(-69,40),(-90,23)],2)
    dot(body,grape,-30,39,12,8,3)
    if k==1:
        h=rig("Big love",0,63,body)
        keys(h,lambda t:(0,-4*cos(2*t),0,1+.12*cos(2*t),1+.12*cos(2*t)))
        heart(h,0,0,31)
    for j in [-1,1]:
        hand=rig('Paw',j*(33 if k==1 else 64),60 if k==1 else 46,body)
        if k==0 and j==1:
            keys(hand,lambda t:(6*sin(3*t),-17,.4*sin(3*t),1,1))
            shape(hand,milk,[(-14,6),(-16,-11),(-11,-37),(0,-14),(13,-35),(19,-31),(16,-8),(15,6),(0,14)])
            dot(hand,shade,-3,-5,9,5,2)
        else:
            keys(hand,lambda t,j=j:(0,6*sin(2*t+j),.24*j,1,1))
            dot(hand,milk,0,0,15,13,3)
            dot(hand,shade,1,7,9,3)
    for j in [-1,1]:
        spark=rig("Spark",88*j,-71,body)
        keys(spark,lambda t,j=j:(3*sin(t),6*j*sin(t),.16*j*sin(t),.84+j*.2*cos(2*t),.84+j*.2*cos(2*t)))
        if k==1:heart(spark,0,0,12)
        elif k==3:shape(spark,'8ae6ff',[(-11,-13),(12,-13),(0,6),(11,6),(11,13),(-12,13),(0,-6),(-11,-6)],2,True)
        elif k==4:shape(spark,'ff7768',[(-3,-16),(13,-16),(4,-3),(12,-3),(-7,17),(-3,4),(-12,4)],3,True)
        else:shine(spark,0,0,15)
        shine(spark,-j*19,-15,6,mint)
    return body
rigs={}
for k,name in enumerate(['wave','love','laugh','sleep','rage','wow']):
    ox=k%3*260;oy=k//3*260
    col=bpy.data.collections.new(name)
    scene.collection.children.link(col)
    parts=[]
    make(k)
    rigs[name]=(ox,oy,parts)
frames={n:[] for n in rigs}
for i in range(1,25):
    scene.frame_set(i)
    for name,(ox,oy,parts) in rigs.items():
        layers=[]
        for o,c,l in parts:
            points=[]
            ps=list(o.data.splines[0].bezier_points)
            for a,b in zip(ps,ps[1:]+ps[:1]):
                for v in interpolate_bezier(a.co,a.handle_right,b.handle_left,b.co,12)[:-1]:
                    x,y,_=o.matrix_world@v
                    points.append([round(x-ox+128,2),round(-y-oy+128,2)])
            layers.append((c,l,points))
        frames[name].append(layers)
scene.frame_set(1)
(out/'frames.json').write_text(json.dumps(frames))
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Snow-Day.blend'),copy=True)
print('Exported',list(frames))
