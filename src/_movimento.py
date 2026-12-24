"""Variant-only geometry for wind, woven flags and conveyor systems."""
import math

import bmesh
from mathutils import Vector

import lib as L
import lib_ruas as roads
import _agro as farm
import _residencial as homes


def plant(builder, kind):
    def build(*args, **kwargs):
        start = len(L._objetos)
        result = builder(*args, **kwargs)
        if model not in ('vegetacao/buriti', 'vegetacao/arbustos'):
            plants.append((kind, L._objetos[start:]))
        return result
    return build


def anchor(group):
    # Evaluate after farm and garden groups have been positioned.
    points = [ob.matrix_world @ v.co for ob in group for v in ob.data.vertices]
    low = min(p.z for p in points)
    root = [p for p in points if p.z < low+.002]
    return sum(root, Vector()) / len(root)


def vegetation():
    if model in ('agua/jardim_flutuante','agua/jardim_chuva','agro/viveiro_mudas',
                 'mobiliario/vaso_planta','parques/parede_verde'):
        objects = list(L._objetos)
        for i, ob in enumerate(objects):
            material = ob.data.materials[0].name
            if ob.name.startswith('cone') and material in ('verde','verde_escuro','folha'):
                plants.append(('folhagem', [ob]))
            if model == 'agro/viveiro_mudas' and ob.name.startswith('esfera') and material == 'verde_escuro':
                if objects[i-1].name.startswith('cano'):
                    plants.append(('vento', objects[i-1:i+1]))
            if material.startswith('flor_') and ob.name.startswith('esfera'):
                if model == 'agua/jardim_chuva':
                    plants.append(('folhagem', objects[i-1:i+1]))
                elif model == 'mobiliario/vaso_planta':
                    point = anchor([ob])
                    min(plants,key=lambda pair:(anchor(pair[1][:1])-point).length)[1].append(ob)
                elif model == 'parques/parede_verde':
                    plants.append(('folhagem', [ob]))
        if model == 'agua/jardim_flutuante':
            for i in range(4):
                L.animar(objects[1+i], f'onda_{i}', anchor([objects[1+i]]))
                parts = objects[-12+3*i:][:3]
                L.animar(parts, f'boia_{i}', anchor(parts[:1]))
    if model == 'vegetacao/arbustos':
        # Each flower moves with its own bush.
        bushes = [[ob] for ob in L._objetos[:5]]
        for flower in L._objetos[5:]:
            p = anchor([flower])
            min(bushes, key=lambda b: (anchor(b[:1])-p).length).append(flower)
        plants.extend(('folhagem', b) for b in bushes)
    if model == 'vegetacao/horta':
        leaves = [ob for ob in L._objetos if ob.data.materials[0].name in ('folha','verde','verde_escuro')]
        fruits = [ob for ob in L._objetos if ob.data.materials[0].name == 'vermelho']
        for leaf in leaves:
            plants.append(('folhagem', [leaf]+(fruits if leaf.data.materials[0].name == 'verde_escuro' else [])))
    for i, (kind, group) in enumerate(plants):
        if group and all(ob in L._objetos and not ob['animado'] for ob in group):
            L.animar(group, f'{kind}_{i+10}', anchor(group[:1]))


def flag(pos, width, height, color):
    # Local Y goes from the pole to the hem. Material boundaries share the
    # same deformation function so the emblems never slide off the cloth.
    nx, nz = [(10, 6), (18, 12), (32, 20)][quality-1]
    bm = bmesh.new()
    grid = [[bm.verts.new((0, width*i/nx, height*j/nz)) for j in range(nz+1)] for i in range(nx+1)]
    emblem = {'publicos/prefeitura':'amarelo', 'publicos/escola':'parede'}.get(model)
    # The PBR fabric has the emblem printed into the weave.
    if quality == 3:
        emblem = None
    for i in range(nx):
        for j in range(nz):
            face = bm.faces.new((grid[i][j], grid[i+1][j], grid[i+1][j+1], grid[i][j+1]))
            u, v = (i+.5)/nx-.5, (j+.5)/nz-.5
            if ((emblem == 'amarelo' and abs(u)+abs(v)<.34) or
                    (emblem == 'parede' and (u*width)**2+(v*height)**2<.05**2)):
                face.material_index = 1
    for tint in [color, emblem]:
        if tint:
            L.PALETA['tecido_'+tint] = L.PALETA[tint]
    ob = L._objeto(bm, 'tecido_'+color, nome='pano', local=pos, animado=True)
    if emblem:
        ob.data.materials.append(L.material('tecido_'+emblem))
    ob.name = f'bandeira_{len(L._objetos)}'


def belt(a, b, width, colors, count, height=.045):
    # The static deck is part of the building. Each travelling cleat carries
    # one load. Encode the travel vector in glTF millimetres, including the
    # half turn applied by lib.py before exporting.
    a, b = Vector(a), Vector(b)
    delta = b-a
    dx, dy, dz = delta
    rotation = (math.degrees(math.atan2(dz, math.hypot(dx,dy))), 0, -math.degrees(math.atan2(dx,dy)))
    normal = L._rotacao(rotation).to_3x3() @ Vector((0,0,1))
    step = delta.length/count
    for i in range(count):
        start = len(L._objetos)
        L.caixa((width, step*.86, .009), a, 'escuro', rot=rotation)
        L.caixa((width, .012, .02), a+normal*.009-delta.normalized()*step*.36, 'metal', rot=rotation)
        L.caixa((width*.71, step*.59, height), a+normal*.009, colors[i%len(colors)], rot=rotation)
        code = '_'.join(str(round(v*1000)) for v in (-dx, dz, dy))
        L.animar(L._objetos[start:], f'esteira_{code}_{i}_{count}', a)


def conveyor_system():
    if model == 'energia/usina_biomassa':
        belt((-.85,-.438,.396), (-.85,.462,1.596), .185, ['cavaco','madeira'], 8)
    if model == 'energia/usina_cana':
        belt((-1.3,-.94,.318), (-1.3,.41,.864), .268, ['cana','cana_seca'], 8)
        v = L._rotacao((25,0,-45)).to_3x3()
        mid = Vector((.6,1.05,.43))+v @ Vector((0,0,.05))
        span = v @ Vector((0,.35,0))
        belt(mid-span, mid+span, .198, ['bagaco','cana_seca'], 5)
    if model == 'energia/usina_carvao':
        belt((-.4,-.15,.499), (0,.6,1.629), .19, ['escuro','metal_escuro'], 8, .041)
    if model == 'residuos/cooperativa_reciclagem':
        belt((-1.36,.45,.5), (.34,.45,.5), .31,
             ['telhado_azul','vermelho','amarelo','verde_garrafa','metal'], 7, .082)
    if model == 'parques/ecoparque':
        belt((.5,-1.68,.38), (.5,-.92,.38), .23, ['telhado_azul','vermelho','amarelo'], 4, .13)
    for p, q, color in quarry:
        lift = Vector((0,0,.028))
        a, b = Vector(p)+lift, Vector(q)+lift
        inset = (b-a).normalized()*.06
        belt(a+inset, b-inset, .133, [color,'pedra'], max(3, round((b-a).length/.18)), .033)


def box(tam, pos, cor, *args, **kwargs):
    # Replace the flat flag and its original relief decoration as one sheet.
    if ((model == 'publicos/prefeitura' and tam == (.04,.5,.32)) or
            (model == 'publicos/escola' and tam == (.04,.4,.26)) or
            (model == 'comercial/hotel' and tam == (.01,.12,.08))):
        return flag((pos[0],pos[1]-tam[1]/2,pos[2]), tam[1], tam[2], cor)
    if model == 'publicos/prefeitura' and tam == (.05,.26,.18) and cor == 'amarelo':
        return
    if model == 'residuos/cooperativa_reciclagem' and tam == (.12,.13,.08) and abs(pos[1]-.45)<.06:
        return
    if model == 'energia/usina_cana' and tam in ((.24,1.45,.04),(.3,1.5,.06)):
        if cor == 'cana':
            return
        kwargs['rot'] = (22,0,0)
    if model == 'energia/usina_carvao' and tam[0] == .26 and tam[2] == .03 and cor == 'metal_escuro':
        pos = (pos[0],pos[1],pos[2]+.079)
    if model == 'energia/usina_carvao' and tam[0] == .22 and tam[2] == .16 and cor == 'metal':
        # Leave the inspection gap under the fixed roof visible.
        tam = (tam[0],tam[1],.045)
    if model == 'agro/pedreira' and tam[0] == .1 and tam[2] == .02 and pos == (0,0,.02):
        return
    return original_box(tam, pos, cor, *args, **kwargs)


def pipe(p1,p2,r,cor='cano',lados=6,nome='cano'):
    if model == 'energia/usina_biomassa' and cor == 'cavaco' and r == .06:
        return
    return original_pipe(p1,p2,r,cor,lados,nome)


def sphere(r,pos,cor,*args,**kwargs):
    if model == 'publicos/escola' and r == .05 and pos[:2] == (-1.7,-1.4):
        return
    return original_sphere(r,pos,cor,*args,**kwargs)


def install():
    global original_box, original_pipe, original_sphere
    original_box, original_pipe, original_sphere = L.caixa, L.cano, L.esfera
    L.caixa, L.cano, L.esfera = box, pipe, sphere
    for lib, name, kind in [(L,'arvore','vento'),(L,'arbusto','folhagem'),
                            (farm,'arvore','vento'),(farm,'fruteira','vento'),
                            (farm,'moita','folhagem'),(homes,'palmeira','vento'),
                            (roads,'capim','folhagem')]:
        setattr(lib, name, plant(getattr(lib, name), kind))


def begin(key, level, module):
    global model, quality, plants, quarry
    model, quality, plants, quarry = key, level, [], []
    if level != 1:
        return
    if hasattr(module, 'palmeira'):
        module.palmeira = plant(module.palmeira, 'vento')
    if key == 'agro/pedreira':
        original = module.esteira
        def record(a,b,carga='pedra'):
            quarry.append((a,b,carga))
            original(a,b,carga)
        module.esteira = record
