import bpy as b, sys, math
from pathlib import Path
out=Path(sys.argv[-1]).resolve()
b.ops.object.empty_add();obj=b.context.object
css=['@keyframes ok-reveal{']
for f,angle,y,z in [(0,180,0,1),(3,173,-8,1.04),(7,90,-18,1.1),(12,-9,-5,1.05),(14,0,2,.95),(18,0,0,1)]:
 obj.rotation_euler.y=math.radians(angle);obj.location.y=y;obj.scale.y=z
 for k in ['rotation_euler','location','scale']:obj.keyframe_insert(data_path=k,frame=f)
for i in range(19):
 b.context.scene.frame_set(i)
 css.append(f'{i*100/18:.3f}%{{transform:perspective(300px) translateY({obj.location.y:.2f}px) rotateY({math.degrees(obj.rotation_euler.y):.1f}deg) scaleY({obj.scale.y:.3f})}}')
css.append('}')
(out/'flip.css').write_text('\n'.join(css))