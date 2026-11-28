import pathlib,re,sys
sp=pathlib.Path(sys.argv[1]); out=sp/"preview"; out.mkdir(exist_ok=True)
names=[]
for f in sorted((sp/"project").glob("*.dc.html")):
    if f.name.startswith(("Main","Empatizar","Definir","Idear","Prototipo","Testear","Producto")): continue
    t=f.read_text(encoding="utf-8"); body=t.split("</helmet>")[1].split("</x-dc>")[0]
    n=f.name.replace(".dc.html","")
    names.append(n)
    (out/f"{n}.html").write_text('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="../project/sp.css"><body style="margin:0;background:#ccc">'+body.replace('.dc.html"','.html"'),encoding="utf-8")
# contact sheet of phones
ph=[n for n in names if n.startswith(("Onb","App","Landing-Movil"))]
(out/"_sheet.html").write_text('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#bbb;display:flex;flex-wrap:wrap;gap:10px;padding:10px;width:2050px">'+"".join(f'<iframe src="{n}.html" style="width:390px;height:844px;border:0"></iframe>' for n in ph),encoding="utf-8")
print(ph)
