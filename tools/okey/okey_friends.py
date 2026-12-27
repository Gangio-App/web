import bpy as b,math as m,sys
from pathlib import Path
out=Path(sys.argv[-1]).resolve();out.mkdir(exist_ok=True,parents=True)
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene;s.render.engine="CYCLES";s.cycles.samples=6;s.cycles.use_denoising=True
s.render.film_transparent=True;s.render.resolution_x=1024;s.render.resolution_y=768;s.render.resolution_percentage=100
s.view_settings.view_transform="Standard"
s.world=b.data.worlds.new("Peach");s.world.color=(.52,.46,.61)
b.ops.object.camera_add(location=(0,0,20));s.camera=b.context.object;s.camera.data.type="ORTHO";s.camera.data.ortho_scale=16
def light(x,y,z,e,c):
 b.ops.object.light_add(type="AREA",location=(x,y,z));l=b.context.object;l.data.energy=e;l.data.color=c;l.data.size=11;l.rotation_euler=(-l.location).to_track_quat("-Z","Y").to_euler()
light(-5,9,13,1700,(1,.89,.84));light(6,5,-2,1600,(.72,.8,1))
cache={}
def paint(o,col):
 if col not in cache:
  mat=b.data.materials.new(col);mat.use_nodes=True;p=mat.node_tree.nodes.get("Principled BSDF")
  p.inputs["Base Color"].default_value=tuple((int(col[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,)
  p.inputs["Roughness"].default_value=.31;cache[col]=mat
 o.data.materials.append(cache[col])
 for p in o.data.polygons:p.use_smooth=True
 return o
def ball(x,y,z,w,h,d,c):
 b.ops.mesh.primitive_uv_sphere_add(segments=40,ring_count=24,location=(X+x,Y+y,z));o=b.context.object;o.scale=(w,h,d);return paint(o,c)
def box(x,y,z,w,h,d,c,r=.16):
 b.ops.mesh.primitive_cube_add(size=1,location=(X+x,Y+y,z));o=b.context.object;o.scale=(w,h,d);b.ops.object.transform_apply(location=False,rotation=False,scale=True)
 mod=o.modifiers.new("Soft","BEVEL");mod.width=r;mod.segments=6;o.modifiers.new("Normals","WEIGHTED_NORMAL");return paint(o,c)
def gem(x,y,z,r,c,n=5,inner=.55):
 v=[(X+x+m.sin(a*m.pi/n)*r*(inner if a%2 else 1),Y+y+m.cos(a*m.pi/n)*r*(inner if a%2 else 1),z+k*.32) for k in [0,1] for a in range(2*n)]
 mesh=b.data.meshes.new("Sugar");N=2*n;mesh.from_pydata(v,[],[list(range(N)),list(reversed(range(N,N*2)))]+[[i,i+N,(i+1)%N+N,(i+1)%N] for i in range(N)])
 o=b.data.objects.new("Candy",mesh);s.collection.objects.link(o);mod=o.modifiers.new("Puff","BEVEL");mod.width=.105*r;mod.segments=6;o.modifiers.new("Normals","WEIGHTED_NORMAL");return paint(o,c)
white="fff4dc";ink="391638";rose="ff4a85";mint="23d7ab";gold="ffad15";purple="8051ff";blue="3797ff"
def face(y,z,k=1):
 for a in [-1,1]:
  ball(.47*a*k,y,z,.135*k,.185*k,.085,ink)
  ball(.47*a*k-.036,y+.063*k,z+.07,.04*k,.04*k,.03,"ffffff")
  ball(.72*a*k,y-.25*k,z-.06,.17*k,.092*k,.05,rose)
 ball(0,y-.16*k,z,.15*k,.15*k,.06,ink);ball(0,y-.23*k,z+.05,.09*k,.06*k,.03,rose)
for i in range(12):
 X=i%4*4-6;Y=4-i//4*4
 if i<4:
  c=[purple,mint,blue,rose][i]
  for j in range(2 if i in [0,2] else 1):
   box(-.22+j*.58,.07-j*.24,j*.56,1.94,2.52,.54,c,.24)
   box(-.22+j*.58,.16-j*.24,.13+j*.56,1.9,2.46,.51,white,.21)
  face(.26,1 if i in [0,2] else .44,.8)
  a=[m.pi,1.57,0,-1.57][i]
  if i==2:
   box(.92,-.87,1.47,.37,1.42,.36,c);box(.92,-.87,1.46,1.42,.37,.36,c)
  else:
   box(.84,-.81,1.37,.43,1.62,.37,c).rotation_euler.z=a
   for q in [-1,1]:
    dx=q*.33;dy=.48
    box(.84+dx*m.cos(a)-dy*m.sin(a),-.81+dx*m.sin(a)+dy*m.cos(a),1.37,.44,1.34,.4,c).rotation_euler.z=a+q*.79
 elif i<8:
  c=[gold,"ff93ce","61dfa4","aa89ff"][i-4]
  for a in [-1,1]:
   if i==7:box(.94*a,.49,0,1.12,1.18,.79,c,.24).rotation_euler.z=a*.27
   else:
    h=[.53,1.04,.55][i-4]
    ball(.86*a,.82,0,.49,h,.44,c).rotation_euler.z=-a*.25
    ball(.86*a,.82,.29,.31,h*.8,.18,white if i==6 else rose).rotation_euler.z=-a*.25
    if i==6:ball(.86*a,.95,.46,.17,.19,.09,ink)
  box(0,-.29,0,2.95,2.24,1.69,c,.81)
  ball(0,-.43,.68,1.21,.86,.27,white);face(-.35,.96)
  for a in [-1,1]:ball(.89*a,-1.22,.77,.39,.33,.32,c)
 elif i==8:
  gem(0,0,0,1.74,gold);face(0,.35,.72)
 elif i==9:
  box(0,-.67,0,2.7,.66,.72,gold,.27)
  for a in [-1,0,1]:
   box(a*.84,.03,0,.93,1.69,.67,gold,.3).rotation_euler.z=-a*.42
   ball(a*1.22,1.24-abs(a)*.37,0,.29,.29,.29,rose if not a else gold)
  gem(0,-.35,.41,.69,rose,4,.65)
 else:
  for j in range(2 if i==10 else 3):
   x=j*1.23-.61 if i==10 else (j-1)*1.03
   box(x,0,0,1.15 if i==10 else .99,2.14,.44,white)
   gem(x,.14,.24,.52,rose if i==10 else [blue,gold,mint][j],4,.56)
   ball(x,-.58,.26,.115,.115,.06,purple)
s.render.filepath=str(out/'friends.png')
b.ops.object.empty_add();o=b.context.object
css=[]
for name,keys in {'pop':[(0,.3,.2,-8,40),(6,1.12,.96,4,-6),(10,.98,1.06,-2,2),(15,1,1,0,0)],'tap':[(0,1,1,0,0),(3,1.15,.85,-5,2),(7,.92,1.13,5,-6),(13,1,1,0,0)],'burst':[(0,.15,.15,0,0),(8,1.1,1.1,42,-61),(18,.85,.85,120,-80),(32,.01,.01,224,-24)],'win':[(0,.1,.1,-23,95),(7,1.32,1.22,11,-18),(13,.93,1.09,-7,7),(22,1,1,0,0)]}.items():
 o.animation_data_clear()
 for f,a,d,r,y in keys:
  o.scale=(a,d,1);o.rotation_euler.z=m.radians(r);o.location.y=y
  for k in ['scale','rotation_euler','location']:o.keyframe_insert(data_path=k,frame=f)
 css.append('@keyframes ok-'+name+'{')
 for i in range(f+1):
  s.frame_set(i);css.append(f'{100*i/f:.2f}%{{transform:translateY({o.location.y:.2f}px) rotate({m.degrees(o.rotation_euler.z):.2f}deg) scale({o.scale.x:.3f},{o.scale.y:.3f})}}')
 css.append('}')
(out/'motion.css').write_text('\n'.join(css))
(Path(__file__).parent/'out').mkdir(exist_ok=True)
b.ops.wm.save_as_mainfile(filepath=str(Path(__file__).parent/'out'/'okey-friends.blend'))
b.ops.render.render(write_still=True)