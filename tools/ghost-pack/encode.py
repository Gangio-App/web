from PIL import Image,ImageDraw,ImageFilter
import json
from pathlib import Path
src=Path(__file__).parent
out=src.parents[1]/'packages/client/public/stickers/snow-day'
out.mkdir(parents=True,exist_ok=True)
sheet=Image.new("RGB",(576,384),"#262138")
for i,(name,anim) in enumerate(json.loads((src/'frames.json').read_text()).items()):
    frames=[]
    for layers in anim:
        img=Image.new("RGBA",(768,768))
        pen=ImageDraw.Draw(img)
        for c,l,poly in layers:
            p=[(round(x*3),round(y*3)) for x,y in poly]
            pen.polygon(p,fill='#'+c)
            if l:pen.line(p+[p[0]],fill='#2c194e',width=l*3,joint='curve')
        base=Image.new('RGBA',img.size,'white')
        base.putalpha(img.getchannel('A').filter(ImageFilter.MaxFilter(19)))
        base.alpha_composite(img)
        frames.append(base.resize((256,256),Image.Resampling.LANCZOS))
    frames[0].save(out/(name+'.webp'),save_all=True,append_images=frames[1:],loop=0,duration=[62,63]*12,quality=90,method=5)
    frames[0].save(out/(name+'-still.webp'),quality=92)
    t=frames[0].resize((192,192))
    sheet.paste(t,(i%3*192,i//3*192),t)
sheet.save(src/'preview.png')
