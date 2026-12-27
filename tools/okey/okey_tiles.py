import bpy as b, sys, math
from pathlib import Path
out=Path(sys.argv[-1]).resolve()
b.ops.wm.read_factory_settings(use_empty=True)
b.ops.import_scene.gltf(filepath=str(out.parent/'starcade-tiles.glb'))
s=b.context.scene;s.render.engine="CYCLES";s.cycles.samples=4;s.cycles.use_denoising=True
s.render.film_transparent=True;s.render.resolution_x=13*152;s.render.resolution_y=4*196;s.render.resolution_percentage=100
s.view_settings.view_transform="Standard";s.world=b.data.worlds.new("Sky");s.world.color=(.85,.81,.76)
b.ops.object.camera_add(location=(0,0,2));s.camera=b.context.object;s.camera.data.type="ORTHO";s.camera.data.ortho_scale=.064*13
b.ops.object.light_add(type='SUN',rotation=(.33,.26,.1));s.objects.get("Sun").data.energy=.8
for j,col in enumerate([(0.62,.006,.035,1),(.001,.12,.58,1),(.015,.006,.032,1),(.64,.12,.001,1)]):
 mat=b.data.materials.new(str(j));mat.use_nodes=True;p=mat.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=col;p.inputs['Specular IOR Level'].default_value=.06
 for i in range(13):
  obj=b.data.objects["Tile_"+str(i+1)]
  obj=obj if j==3 else obj.copy()
  if j!=3:s.collection.objects.link(obj)
  obj.location=((i-6)*.064,(1.5-j)*.064*196/152,0)
  for slot in obj.material_slots:
   if slot.material.name=='c_ruby':slot.link="OBJECT";slot.material=mat
b.data.objects["Tile_0"].hide_render=True
s.render.filepath=str(out/'tiles.png')
b.ops.render.render(write_still=True)