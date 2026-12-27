import bpy as b, sys, math
from pathlib import Path
out=Path(sys.argv[-1]).resolve()
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene;s.render.engine="CYCLES";s.cycles.samples=6;s.cycles.use_denoising=True
s.render.film_transparent=True;s.render.resolution_x=2000;s.render.resolution_y=400;s.render.resolution_percentage=100
s.view_settings.view_transform="AgX";s.world=b.data.worlds.new("Sky");s.world.color=(.59,.48,.65)
b.ops.object.camera_add(location=(0,0,20));s.camera=b.context.object;s.camera.data.type="ORTHO";s.camera.data.ortho_scale=20
b.ops.object.light_add(type="AREA",location=(-1,6,6),rotation=(-.72,0,0));l=b.context.object;l.data.energy=1450;l.data.shape="RECTANGLE";l.data.size=23;l.data.size_y=3
def mat(c,wood=False):
 a=b.data.materials.new(str(c));a.use_nodes=True;p=a.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1);p.inputs["Roughness"].default_value=.31
 if wood:
  n=a.node_tree.nodes;link=a.node_tree.links.new
  coord=n.new('ShaderNodeTexCoord');scale=n.new('ShaderNodeVectorMath');scale.operation="MULTIPLY";scale.inputs[1].default_value=(.24,2.7,.3);link(coord.outputs['Object'],scale.inputs[0])
  noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=5;noise.inputs["Detail"].default_value=3;link(scale.outputs[0],noise.inputs[0])
  ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].color=(*[k*.39 for k in c],1);ramp.color_ramp.elements[1].color=(*c,1)
  link(noise.outputs[0],ramp.inputs[0]);link(ramp.outputs[0],p.inputs[0])
 return a
wood=mat((.55,.177,.063),True);rim=mat((.88,.37,.11),True);cap=mat((.107,.046,.255));gold=mat((1,.53,.094));pink=mat((.45,.19,.85))
def box(x,y,z,w,h,d,r,ma):
 b.ops.mesh.primitive_cube_add(size=1,location=(x,y,z));o=b.context.object;o.scale=(w,h,d);b.ops.object.transform_apply(location=False,rotation=False,scale=True)
 mod=o.modifiers.new("Soft","BEVEL");mod.width=r;mod.segments=8;o.modifiers.new("Normals","WEIGHTED_NORMAL");o.data.materials.append(ma)
box(0,0,0,19.65,3.8,.51,.23,wood)
for y in [-1.77,0,1.77]:box(0,y,.34,19.5,.2,.39,.093,rim)
for a in [-1,1]:
 box(a*9.67,0,.24,.63,3.92,.88,.25,cap)
 box(a*9.39,0,.49,.11,3.64,.21,.045,pink)
 for y in [-1.45,1.45]:
  b.ops.mesh.primitive_uv_sphere_add(radius=.105,location=(a*9.68,y,.67));b.context.object.data.materials.append(gold)
s.render.filepath=str(out/'rack.png');b.ops.render.render(write_still=True)