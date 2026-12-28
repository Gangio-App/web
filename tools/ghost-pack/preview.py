"""Playback proof using the exact six shipped WebP cycles."""
from pathlib import Path
from PIL import Image
here=Path(__file__).parent
files=here.parents[1]/'packages/client/public/stickers/snow-day'
clips=[Image.open(files/(key+'.webp')) for key in ('wave','love','laugh','sleep','rage','wow')]
reel=[]
for t in range(24):
    page=Image.new("RGB",(576,384),"#262138")
    for i,clip in enumerate(clips):
        clip.seek(t)
        tile=clip.convert('RGBA').resize((192,192),Image.Resampling.LANCZOS)
        page.paste(tile,(i%3*192,i//3*192),tile)
    reel.append(page)
reel[0].save(here/'preview.gif',save_all=True,append_images=reel[1:],loop=0,duration=[60,60,60,70]*6)
