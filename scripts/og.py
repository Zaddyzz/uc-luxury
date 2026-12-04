# Preview photo per product (img/og/<id>.jpg, 1200x630): the product on the lit walnut wall with the brass logo.
import json, os, numpy as np
from PIL import Image, ImageFilter
W,H=1200,630
os.makedirs("img/og",exist_ok=True)
def wall():
    x=np.arange(W)%31
    col=np.array([(94,59,36) if v<20 else (77,48,29) if v<25 else (38,23,13) if v<29 else (61,38,22) for v in x],float)
    img=np.broadcast_to(col,(H,W,3)).copy()
    Y,X=np.mgrid[0:H,0:W]
    for cx in (150,450,750,1050):
        g=np.exp(-(((X-cx)/120)**2+((Y+60)/300)**2));img+=g[...,None]*np.array([62,42,20])
    g=np.exp(-(((X-600)/430)**2+((Y-330)/220)**2));img+=g[...,None]*np.array([46,28,10])
    img*= (1-0.45*np.clip((Y-H*.55)/(H*.45),0,1))[...,None]
    return Image.fromarray(np.clip(img,0,255).astype(np.uint8))
bg=wall()
logo=Image.open("img/logo-gold.webp").convert("RGBA");lh=92;logo=logo.resize((round(logo.width*lh/logo.height),lh),Image.LANCZOS)
for p in json.load(open("scripts/pieces.json")):
    im=bg.copy().convert("RGBA")
    pr=Image.open(f"img/{p['img']}.webp").convert("RGBA");pr.thumbnail((760,470),Image.LANCZOS)
    x=(W-pr.width)//2;y=H-70-pr.height
    # shelf with warm under-glow
    shelf=Image.new("RGBA",(W,H),(0,0,0,0));sh=Image.new("RGBA",(W-160,16),(70,44,25,255));shelf.paste(sh,(80,H-70))
    glow=Image.new("RGBA",(W,H),(0,0,0,0));glow.paste(Image.new("RGBA",(W-200,30),(255,178,82,110)),(100,H-58));glow=glow.filter(ImageFilter.GaussianBlur(18))
    shadow=Image.new("RGBA",pr.size,(10,5,2,0));shadow.putalpha(pr.getchannel("A").point(lambda v:int(v*.55)));shadow=shadow.filter(ImageFilter.GaussianBlur(14))
    im.alpha_composite(glow);im.alpha_composite(shelf);im.alpha_composite(shadow,(x+10,y+18));im.alpha_composite(pr,(x,y))
    im.alpha_composite(logo,(W-logo.width-40,32))
    im.convert("RGB").save(f"img/og/{p['id']}.jpg",quality=84,optimize=True)
print("done")
