#!/usr/bin/env python3
"""Genera admin/s35-night-admin.css: la noche de administración a partir de la cascada de día, sin tocarla.
Uso: python3 tools/build-s35-night-admin.py   (repetir si cambia algún CSS de administración)"""
import colorsys, pathlib, re
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHEETS = ['assets/operational-ui.css', 'admin/admin.css', 'admin/app-shell.css', 'admin/premium-pages.css', 'admin/light-app.css']
PRE = 'html[data-s33-theme=dark]'
COLOR = re.compile(r'#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b')
PROP = re.compile(r'^(color|fill|stroke|caret-color|accent-color|-webkit-text-fill-color|background|background-color|background-image|border(-(top|right|bottom|left))?(-color)?|outline(-color)?)$')

def split(text, sep):
    out, depth, start = [], 0, 0
    for i, c in enumerate(text):
        depth += (c in '([') - (c in ')]')
        if c == sep and not depth: out.append(text[start:i]); start = i + 1
    return [x.strip() for x in out + [text[start:]] if x.strip()]

def rules(css, media=()):
    i = 0
    while (j := css.find('{', i)) >= 0:
        head, depth, k = css[i:j].strip(), 1, j + 1
        while depth: depth += (css[k] == '{') - (css[k] == '}'); k += 1
        body = css[j + 1:k - 1]; i = k
        if head.startswith('@media') or head.startswith('@supports'):
            if 'print' not in head: yield from rules(body, media + (head,))
        elif not head.startswith('@'): yield media, head.split(';')[-1].strip(), body

def rgba(c):
    if c in ('white', 'black'): return (255,) * 3 + (1.0,) if c == 'white' else (0, 0, 0, 1.0)
    if c[0] == '#':
        h = c[1:]; h = ''.join(x * 2 for x in h) if len(h) < 5 else h
        return tuple(int(h[n:n + 2], 16) for n in (0, 2, 4)) + (int(h[6:8], 16) / 255 if len(h) == 8 else 1.0,)
    n = [x for x in re.split(r'[\s,/]+', c[c.index('(') + 1:-1]) if x]
    a = (float(n[3].rstrip('%')) / (100 if '%' in n[3] else 1)) if len(n) > 3 else 1.0
    return tuple(int(float(x)) for x in n[:3]) + (a,)

def family(r, g, b):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255); h *= 360
    if max(r, g, b) - min(r, g, b) < 14: return 'gris', l
    if h < 20 or h > 330: return 'rojo', l
    if h < 70: return 'ambar', l
    if h < 170: return 'verde', l
    return ('gris' if s < .3 and l < .5 or s < .35 and l > .8 else 'azul'), l

TEXT = {'azul': '#86cce9', 'verde': '#9ae1bb', 'rojo': '#ffbcbe', 'ambar': '#ffd192'}
PALE = {'azul': '#1f4055', 'verde': '#244b3e', 'rojo': '#4c2632', 'ambar': '#493721'}
def night(c, role):
    r, g, b, a = rgba(c); f, l = family(r, g, b)
    if a < .5: return c
    if role == 'text':
        if l > .62: return c
        return TEXT.get(f) or ('#edf5fb' if l < .24 else '#b4c6d6')
    if role == 'line':
        if f == 'gris' or l > .75: return '#35536b' if f in ('gris', 'azul') else TEXT[f] + '66'
        return c if l > .62 else TEXT[f]
    if l < .7: return c
    if f == 'gris': return '#152435' if l > .985 else '#1c3044'
    return PALE[f]

def main():
    sheets = [(n, re.sub(r'/\*.*?\*/', '', (ROOT / n).read_text(), flags=re.S)) for n in SHEETS]
    day = {}
    for name, css in sheets:
        for _, sel, body in rules(css):
            if re.search(r'(^|,)\s*(:root|body[.\w-]*|\.prive-operational|\.prive-admin|\.s29-admin|\.s29-admin #deliveriesSection)\s*(,|$)', sel):
                for d in split(body, ';'):
                    if d.startswith('--'): k, v = d.split(':', 1); day[k.strip()] = v.replace('!important', '').strip()
    def inline(v):
        for _ in range(5): v = re.sub(r'var\((--[\w-]+)(?:\s*,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)', lambda m: day.get(m[1]) or m[2] or m[0], v)
        return v
    out, last = ['/* Generado por tools/build-s35-night-admin.py. No editar a mano: el modo día queda intacto. */'], ()
    for name, css in sheets:
        for media, sel, body in rules(css):
            keep = []
            for d in split(body, ';'):
                k, _, v = d.partition(':'); k = k.strip().lower(); v = inline(v.strip())
                if not PROP.match(k) or not (COLOR.search(v) or v.split()[0] in ('none', 'transparent', 'inherit', 'currentColor', '0')): continue
                role = 'text' if k in ('color', 'fill', 'stroke', 'caret-color', 'accent-color', '-webkit-text-fill-color') else 'line' if k.startswith(('border', 'outline')) else 'bg'
                keep.append(k + ':' + COLOR.sub(lambda m: night(m[0], role), v))
            if not keep: continue
            sels = [re.sub(r'^(:root|html)', PRE, s) if re.match(r':root|html', s) else PRE + ' ' + s for s in split(sel, ',')]
            if media != last:
                if last: out.append('}' * len(last))
                out += [m + '{' for m in media]; last = media
            out.append(','.join(sels) + '{' + ';'.join(keep) + '}')
    if last: out.append('}' * len(last))
    p = PRE + ' '
    out.append(f'''{PRE}:has(body.s29-admin){{background:#0b1420!important;color-scheme:dark!important}}
{p}body.s29-admin{{background:#0b1420!important;color:#edf5fb!important;color-scheme:dark!important;--bg:#0b1420;--panel:#152435;--panel2:#1c3044;--panel-2:#1c3044;--line:#35536b;--text:#edf5fb;--muted:#b4c6d6}}
{p}.s29-admin .s29-dock{{background:#101d2c!important}}
{p}.s29-admin :is(.s29-topbar,.section-heading){{background:transparent!important}}
{p}.s29-admin :is(input,select,textarea){{color-scheme:dark}}
{p}.s29-admin .search-box::before{{filter:brightness(0) invert(.8)!important}}
{p}.s29-admin #deliveriesSection{{--delivery-pending:#ffd192;--delivery-pending-border:#7d6234;--delivery-done:#9ae1bb;--delivery-done-border:#3f7a63;--delivery-neutral:#b4c6d6}}
{p}.s29-admin .s29-hero{{background:linear-gradient(90deg,#1f4055,#152435)!important}}
{p}.s29-admin :is(input,textarea,select)::placeholder{{color:#a4b9ca!important;opacity:1}}''')
    (ROOT / 'admin/s35-night-admin.css').write_text('\n'.join(out) + '\n')
main()
