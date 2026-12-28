"""Plot measured paired animation samples, using one common axis per metric."""
import json, statistics, sys
from pathlib import Path
from PIL import Image,ImageFont,ImageDraw
samples=json.loads(Path(sys.argv[1]).read_text())['samples']
img=Image.new("RGB",(1440,1010),"#17142c")
d=ImageDraw.Draw(img)
def label(x,y,s,size=32,c='#faf8ff',bold=True,anchor="lm"):
    d.text((x,y),s,font=ImageFont.truetype('arialbd.ttf' if bold else 'arial.ttf',size),fill=c,anchor=anchor)
label(76,80,"600 animated names, 20 on screen",57)
label(77,151,"Median of five runs per version   /   Headless Chromium 145",32,'#c7c2df',False)
for j,(key,title,cap) in enumerate([('writesPerSecond','Animation time updates per second',4500),('taskMsPerSecond','Main-thread task time per second (ms)',1000)]):
    y=257+j*349
    label(76,y,title,40)
    for k,(version,tag,color) in enumerate([('before','1.7.10','#bdaaff'),('after','1.7.11','#87f7cd')]):
        a=[s[key] for s in samples if s['version']==version]
        yy=y+96+88*k
        x=lambda value: 243+value/cap*921
        m=statistics.median(a)
        label(76,yy,tag,32,color)
        d.rounded_rectangle((243,yy-21,1164,yy+21),19,fill='#312c4a')
        d.rounded_rectangle((243,yy-21,x(m),yy+21),19,fill=color)
        for v in a:d.ellipse((x(v)-8,yy-8,x(v)+8,yy+8),fill='#17142c',outline='#fff',width=2)
        label(1360,yy,f'{m:,}',38,color,anchor='rm')
label(76,939,"Each dot marks one run. Some overlap. Lower is better.",33,'#c7c2df',False)
dest=Path(__file__).parent.parent/'public/blog/images'
dest.mkdir(exist_ok=True,parents=True)
img.save(dest/'desktop-performance.png')

