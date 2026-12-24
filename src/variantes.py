"""Build additional GLBs without writing to models/. Run with Blender 4.5."""
import importlib.util
import json
import math
from pathlib import Path
import sys

import bpy

SRC = Path(__file__).resolve().parent
ROOT = SRC.parent
sys.path.insert(0, str(SRC))
import lib as L
import _veiculos as V
import _transporte as T
import _movimento as motion
import _agua_animada as water

original = {k: getattr(L, k) for k in ('cilindro', 'esfera', 'placa', 'telhado')}
wheel = V.roda
gate = T.cancela
window_row = L.janelas
facades = ('residencial/', 'comercial/', 'publicos/', 'industrial/', 'transporte/')
boats = {'beira_rio/canoa': 1, 'beira_rio/barco_pesca': 1, 'beira_rio/boia_rio': 2}
trees = {'vegetacao/ipe_amarelo': 5, 'vegetacao/araucaria': 1, 'vegetacao/buriti': 3}


def cylinder(r, h, pos, cor, lados=8, *args, **kwargs):
    return original['cilindro'](r, h, pos, cor, lados * quality, *args, **kwargs)


def sphere(r, pos, cor, escala=(1, 1, 1), sub=1, nome='esfera'):
    return original['esfera'](r, pos, cor, escala, min(3, sub + int(quality > 1)), nome)


def barrier(x, y, comp, rz, z=0., cor_poste='parede'):
    start = len(L._objetos)
    gate(x, y, comp, rz, z, cor_poste)
    # Keep the post and its foot fixed. The counterweight shares the axle.
    L.animar(L._objetos[start+2:], f'cancela_{rz%360}_{start}', (x, y, z+.175))


def row(*args, **kwargs):
    global in_row
    in_row = True
    try:
        window_row(*args, **kwargs)
    finally:
        in_row = False


def shades():
    # Select a few intact windows per lot, favouring street-facing ones.
    ordered = sorted(windows, key=lambda w: w[3] != 'frente')
    for i, (width, height, pos, face, depth) in enumerate(ordered[:3]):
        x, y, z = pos
        sign = -1 if face == 'frente' else 1
        axis = 1 if face == 'frente' else 0
        top = z + height/2 - .014
        center = [x, y, top]
        center[axis] += sign*(depth+.01)
        w, h = width-.026, height-.028
        def strip(zc, thickness, color):
            px, py, _ = center
            return original['placa'](w, thickness, (px, py, zc), color, face, .006)
        start = len(L._objetos)
        strip(top-h/2, h, 'creme')
        if quality > 1:
            center[axis] += sign*.006
            for j in range(1, 7):
                strip(top-h*j/7, .003, 'concreto_escuro')
        L.animar(L._objetos[start:], f'persiana_{i}', (x, y, top))
        strip(top+.006, .013, 'metal_escuro')


def sliding_door(pos, width, height, depth):
    x, y, z = pos
    # Recess behind two independently sliding leaves.
    original['placa'](width, height, pos, 'escuro', 'frente', depth+.003)
    for side in [-1, 1]:
        cx = x+side*width/4
        start = len(L._objetos)
        original['placa'](width/2-.002, height, (cx,y-depth-.008,z), 'vidro_escuro', 'frente', .01)
        original['placa'](.009, height, (cx-side*(width/4-.006),y-depth-.018,z), 'metal', 'frente', .004)
        L.animar(L._objetos[start:], 'porta_'+('esq' if side<0 else 'dir'), (cx,y,z))


def window(larg, alt, pos, cor, face='frente', espessura=.04, nome='placa'):
    if key == 'comercial/mercado' and cor == 'vidro_escuro' and face == 'frente':
        return sliding_door(pos, larg, alt, espessura)
    if (in_row and key.startswith(facades) and not key.endswith(('precario', 'regular'))
            and face in ('frente', 'direita') and cor.startswith('vidro')
            and .13 <= larg <= .45 and .13 <= alt <= .36):
        windows.append((larg, alt, pos, face, espessura))
    panel = original['placa'](larg, alt, pos, cor, face, espessura, nome)
    if quality > 1 and cor.startswith('vidro') and face != 'topo' and min(larg, alt) > .11:
        x, y, z = pos
        d = espessura + .006
        original['placa'](.012, alt, pos, 'metal_escuro', face, d)
        horizontal = face in ('frente', 'tras')
        for side in [-1, 1]:
            p = x, y, z + side*(alt-.012)/2
            original['placa'](larg, .012, p, 'metal', face, d)
            shift = side*(larg-.012)/2
            p = x + shift*horizontal, y + shift*(not horizontal), z
            original['placa'](.012, alt, p, 'metal', face, d)
    return panel


def roof(larg, prof, alt, pos, cor, beiral=.12, eixo='X', nome='telhado'):
    panel = original['telhado'](larg, prof, alt, pos, cor, beiral, eixo, nome)
    if quality > 1 and alt > .05:
        x, y, z = pos
        u = larg/2 + beiral if eixo == 'X' else 0
        v = prof/2 + beiral if eixo != 'X' else 0
        L.cano((x-u, y-v, z+alt), (x+u, y+v, z+alt), .017, cor, lados=8)
    return panel


def rolling(xc, y, r=.085, larg=.06):
    start = len(L._objetos)
    wheel(xc, y, r, larg)
    if quality > 1:
        x = xc + math.copysign(larg/2+.011, xc)
        for j in range(5):
            a = j * math.tau/5
            L.cano((x, y, r), (x, y+.44*r*math.cos(a), r+.44*r*math.sin(a)),
                   .055*r, 'metal_escuro', lados=5)
    L.animar(L._objetos[start:], f'roda_{start}', (xc, y, r))


L.cilindro, L.esfera, L.placa, L.telhado = cylinder, sphere, window, roof
V.roda = rolling
T.cancela = barrier
L.janelas = row
motion.install()
water.install()


def pivots(key):
    if key == 'mobiliario/parquinho':
        seats = L._objetos[-6:]
        for i in range(2):
            L.animar(seats[i*3:i*3+3], f'balanco_{i}', (.26+i*.24, .05, .62))
    if key == 'residencial/condominio_guarita':
        bars = [ob for ob in L._objetos if abs(ob.data.vertices[0].co.y+1.62)<.014
                and len(ob.data.vertices)==8 and abs(max(v.co.z for v in ob.data.vertices)-.235)<.0001]
        assert len(bars) == 4
        L.animar(bars, 'cancela_0_1', (.87, -1.62, .2225))
    if key in ('anexos/piscina_pequena', 'anexos/piscina_media'):
        rings = [ob for ob in L._objetos if ob.name.startswith('anel')]
        assert len(rings) == 1
        L.animar(rings[0], 'boia_1', (0, 0, 0))
    if key in ('ruas/ponte', 'ruas/ponte_terra', 'terreno/margem_canto'):
        sites = [(-.72, -.63)] if key.startswith('terreno') else [(-.85, -.3), (.85, .38)]
        for i, (x,y) in enumerate(sites):
            ripple = L.caixa((.19, .018, .003), (x,y,-.12), 'agua_funda')
            L.animar(ripple, f'onda_{i}', (x,y,-.12))
    if key == 'terreno/margem_reta':
        ripple, = [ob for ob in L._objetos if ob.data.materials[0].name == 'agua_funda']
        L.animar(ripple, 'onda_0', (0,0,0))
    shades()
    if key == 'veiculos/bicicleta':
        for i, y in [(2, .2), (0, -.2)]:
            L.animar(L._objetos[i:i+2], f'roda_{i}', (0, y, .11))
    if key in boats:
        # Apply piece-specific bevels before joining the hull to the cabin.
        parts = L._objetos[boats[key]:]
        graph = bpy.context.evaluated_depsgraph_get()
        for ob in parts:
            if ob.modifiers:
                ob.modifiers[0].segments = quality
                graph.update()
                ob.data = bpy.data.meshes.new_from_object(ob.evaluated_get(graph))
                ob.modifiers.clear()
        L.animar(parts, 'barco_1', (0, 0, .02))
    if key in trees:
        L.animar(L._objetos[trees[key]:], 'vento_1', (0, 0, 0))
    if key == 'terreno/agua':
        for i, ob in enumerate(L._objetos[-2:]):
            L.animar(ob, f'onda_{i}', (0, 0, 0))


def project(mesh):
    # Box projection in kit units keeps grain density consistent across lots.
    layer = mesh.uv_layers.new(name='UVMap')
    for face in mesh.polygons:
        normal = face.normal
        axis = max(range(3), key=lambda i: abs(normal[i]))
        u, v = [(1, 2), (0, 2), (0, 1)][axis]
        for i in face.loop_indices:
            p = mesh.vertices[mesh.loops[i].vertex_index].co
            layer.data[i].uv = p[u], p[v]


def generate(key, module, style):
    global quality, windows, in_row
    windows, in_row = [], False
    quality = {'motion': 1, 'detail': 2, 'pbr': 3}[style]
    L.limpar()
    motion.begin(key, quality, module)
    module.construir()
    pivots(key)
    motion.vegetation()
    motion.conveyor_system()
    water.build(key, quality)
    if style == 'motion' and not any(ob['animado'] for ob in L._objetos):
        return
    if quality > 1:
        for ob in L._objetos:
            if ob.modifiers:
                ob.modifiers[0].segments = quality
            elif len(ob.data.vertices) == 8 and not ob['animado']:
                size = min(max(v.co[i] for v in ob.data.vertices) -
                           min(v.co[i] for v in ob.data.vertices) for i in range(3))
                if size > .022:
                    bevel = ob.modifiers.new('Borda', 'BEVEL')
                    bevel.width = min(.005, size*.085)
                    bevel.segments = quality-1
                    bevel.limit_method = 'ANGLE'
    objects = L._aplicar_e_juntar()
    if quality == 3:
        for ob in objects:
            project(ob.data)
    path = ROOT/'variants'/style/(key+'.glb')
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB',
        export_texcoords=quality == 3, export_animations=False, export_apply=True,
        export_cameras=False, export_lights=False, export_extras=False)
    print('VARIANT', style, key, L.triangulos(), flush=True)


keys = json.loads((ROOT/'models/catalogo.json').read_text(encoding='utf8'))
requested = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
for key in keys:
    if '--resume' in requested:
        if (ROOT/'variants/pbr'/(key+'.glb')).exists():
            continue
    elif requested and key not in requested and key.split('/')[0] not in requested:
        continue
    spec = importlib.util.spec_from_file_location(key.replace('/', '.'), SRC/(key+'.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    for style in ['motion', 'detail', 'pbr']:
        generate(key, module, style)
