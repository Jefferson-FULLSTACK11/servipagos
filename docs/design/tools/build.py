"""Arma los .dc.html del canvas desde fragmentos y regenera canvas.json.
Uso: python -I build.py <dir_sp>
Fragmentos en <dir_sp>/frag/*.html separados por: <!--@ Nombre | Título | w | h | x | y -->
Marcadores: {{icono}} o {{icono:18}}, {{SB}} / {{SBD}} barra de estado, {{TAB:home|agent|hist|rules|me}}
"""
import json, re, sys, pathlib

SP = pathlib.Path(sys.argv[1])
PROJ = SP / "project"

I = {
 "home":'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
 "spark":'<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
 "clock":'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 "shield":'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
 "shieldx":'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>',
 "shieldok":'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
 "user":'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
 "bell":'<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
 "back":'<path d="M15 5l-7 7 7 7"/>',
 "check":'<path d="M5 12.5l4.5 4.5L19 7"/>',
 "x":'<path d="M6 6l12 12M18 6L6 18"/>',
 "lock":'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
 "arr":'<path d="M5 12h14M13 6l6 6-6 6"/>',
 "swap":'<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
 "up":'<path d="M12 19V5M5 12l7-7 7 7"/>',
 "down":'<path d="M12 5v14M5 12l7 7 7-7"/>',
 "plus":'<path d="M12 5v14M5 12h14"/>',
 "pause":'<path d="M9 5v14M15 5v14"/>',
 "finger":'<path d="M12 11v5"/><path d="M8.5 15V10a3.5 3.5 0 0 1 7 0v2"/><path d="M5.5 13v-3a6.5 6.5 0 0 1 13 0v4"/><path d="M15.5 16c0 2-.5 3.5-1.5 5M8.5 18c0 1-.3 2-.8 3"/>',
 "alert":'<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.5"/>',
 "cal":'<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
 "env":'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 8l9 6 9-6"/>',
 "wallet":'<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/>',
 "mic":'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
 "doc":'<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
 "dl":'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
 "phone":'<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
 "mail":'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
 "eye":'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 "link":'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
 "share":'<path d="M12 3v13M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
 "filter":'<path d="M4 6h16M7 12h10M10 18h4"/>',
 "more":'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
 "bolt":'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
 "android":'<path d="M5 10h14v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M7 10a5 5 0 0 1 10 0M8 4l1.5 2.5M16 4l-1.5 2.5"/>',
 "globe":'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
 "chev":'<path d="M9 6l6 6-6 6"/>',
}

def svg(name, size=22):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{I[name]}</svg>')

SB = '<div class="sb"><span class="num">9:41</span><i>{{bolt:14}}<b></b></i></div>'

def tabbar(active):
    items = [("home","Inicio","home","App-Inicio"),("hist","Historial","clock","App-Historial"),
             ("agent","Agentes","spark","App-Agentes"),("rules","Reglas","shield","App-Reglas"),("me","Perfil","user","App-Perfil")]
    out = ['<nav class="tabbar" aria-label="Navegación principal">']
    for key,label,ic,href in items:
        on = " on" if key == active else ""
        cur = ' aria-current="page"' if on else ""
        if key == "agent":
            out.append(f'<a class="tab fab{on}" href="{href}.dc.html"{cur}><span class="o" style="color:#fff">{{{{spark:26}}}}</span>{label}</a>')
        else:
            out.append(f'<a class="tab{on}" href="{href}.dc.html"{cur}>{{{{{ic}:24}}}}{label}</a>')
    out.append('</nav>')
    return "".join(out)

def expand(html):
    html = html.replace("{{SBD}}", SB.replace('class="sb"','class="sb" style="color:#fff"')).replace("{{SB}}", SB)
    html = re.sub(r"\{\{TAB:(\w+)\}\}", lambda m: tabbar(m.group(1)), html)
    html = re.sub(r"\{\{(\w+)(?::(\d+))?\}\}", lambda m: svg(m.group(1), int(m.group(2) or 22)) if m.group(1) in I else m.group(0), html)
    return html

WRAP = """<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Servipagos · {title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="./sp.css">
</helmet>
{html}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{ renderVals() {{ return {{}}; }} }}
</script>
</body>
</html>
"""

boards = []
for f in sorted((SP / "frag").glob("*.html")):
    parts = re.split(r"<!--@(.*?)-->", f.read_text(encoding="utf-8"))
    for meta, body in zip(parts[1::2], parts[2::2]):
        name, title, w, h, x, y = [p.strip() for p in meta.split("|")]
        w, h, x, y = int(w), int(h), int(x), int(y)
        (PROJ / f"{name}.dc.html").write_text(WRAP.format(title=title, html=expand(body.strip()), w=w, h=h), encoding="utf-8")
        boards.append((name, title, w, h, x, y))

canvas = json.loads((PROJ / "canvas.json").read_text(encoding="utf-8"))
keep = {k: v for k, v in canvas["boards"].items() if not k.startswith(("Producto-","Onb-ComoFunciona","Onb-Reglas"))}
keep = {k: v for k, v in keep.items() if k.split(".")[0] not in {b[0] for b in boards}}
for name, title, w, h, x, y in boards:
    keep[f"{name}.dc.html"] = {"x": x, "y": y, "w": w, "h": h, "title": title, "is_interactive": True}
canvas["boards"] = keep
canvas["order"] = list(keep.keys())
canvas["notes"] = json.loads((SP / "frag" / "notes.json").read_text(encoding="utf-8"))
(PROJ / "canvas.json").write_text(json.dumps(canvas, ensure_ascii=False, indent=0), encoding="utf-8")
print(len(boards), "boards;", [b[0] for b in boards])
