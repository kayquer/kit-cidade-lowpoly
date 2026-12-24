"""Extract free surfaces from the authored solids. Never move their side walls."""
import math
import bmesh
import bpy
from mathutils import Vector
import lib as L

# These models have dedicated water solids in addition to generic tanks.
profiles = {
    'rio': ['agro/areal_rio','industrial/porto','residencial/palafitas','parques/parque_linear',
            'terreno/agua','terreno/margem_reta','terreno/margem_canto','ruas/ponte','ruas/ponte_terra',
            'beira_rio/barco_pesca','beira_rio/canoa','beira_rio/trapiche','beira_rio/garca',
            'beira_rio/boia_rio','energia/hidreletrica','agua/barragem_subterranea'],
    'mar': ['energia/usina_mare'],
    'lago': ['agro/piscicultura','agro/pedreira','agua/jardim_chuva','agua/jardim_flutuante',
             'agua/piscinao','parques/parque'],
    'piscina': ['anexos/piscina_pequena','anexos/piscina_media','anexos/piscina_grande',
                'residencial/casa_alto_padrao','residencial/condominio_guarita','comercial/hotel','lazer/clube'],
    'tanque': ['agro/curral_leiteria','agro/sede_sitio','agua/estacao_filtragem','mobiliario/bebedouro']
}
by_model = {key: profile for profile, keys in profiles.items() for key in keys}
palette = {'rio':'#259ca7', 'mar':'#167995','lago':'#398f85','piscina':'#34c6cf',
           'tanque':'#4ea6ba','queda':'#75cedb','turva':'#839260','funda':'#166687'}


def tank(builder):
    def mark(*args, **kwargs):
        result = builder(*args, **kwargs)
        L._objetos[-1]['tank'] = True
        return result
    return mark


def install():
    L.tanque = tank(L.tanque)
    L.tanque_redondo = tank(L.tanque_redondo)


def classify(key, ob, color):
    if color not in ('agua','agua_funda','agua_suja','agua_piscicultura'):
        return
    if ob.get('tank'):
        return 'piscina' if by_model.get(key)=='piscina' else 'tanque'
    if key not in by_model or ob['animado']:
        return
    shape = ob.name.split('.')[0]
    points = [v.co for v in ob.data.vertices]
    sx, sy, sz = [max(p[i] for p in points)-min(p[i] for p in points) for i in range(3)]
    if shape in ('placa','cano','esfera','anel','cone') or min(sx,sy)<.105:
        return
    if key=='agua/barragem_subterranea' and sz>.04:
        return
    if key=='agua/jardim_chuva' and min(sx,sy)<.1:
        return
    if key=='agro/pedreira' and color!='agua_suja':
        return
    if key=='mobiliario/bebedouro' and color!='agua':
        return
    if key.startswith('anexos/') and color=='agua_funda':
        return
    if key in ('energia/hidreletrica','agua/piscinao') and shape=='prisma':
        return 'queda'
    if key=='energia/hidreletrica' and color=='agua_funda':
        return 'lago'
    return by_model[key]


def tessellate(points, level):
    mesh = bmesh.new()
    if len(points)==4:
        a,b,c,d = points
        def steps(length):
            return max(4, min((9,17,32)[level-1],math.ceil(length*(5,9,15)[level-1])))
        nx, ny = steps((b-a).length), steps((d-a).length)
        grid = [[mesh.verts.new(a.lerp(b,i/nx).lerp(d.lerp(c,i/nx),j/ny))
                 for j in range(ny+1)] for i in range(nx+1)]
        for i in range(nx):
            for j in range(ny):
                mesh.faces.new((grid[i][j],grid[i+1][j],grid[i+1][j+1],grid[i][j+1]))
    else:
        # Tank rims and the curved pool are star-shaped about their center.
        center = sum(points,Vector())/len(points)
        hub = mesh.verts.new(center)
        rounds = (3,5,9)[level-1]
        for i in range(1,rounds+1):
            ring = [mesh.verts.new(center.lerp(p,i/rounds)) for p in points]
            for j in range(len(ring)):
                corners = [hub] if i==1 else [prev[j],prev[j-1]]
                mesh.faces.new([ring[j-1],ring[j]]+corners)
            prev = ring
    mesh.normal_update()
    return mesh


def remove(ob):
    L._objetos.remove(ob)
    bpy.data.objects.remove(ob,do_unlink=True)


def build(key,level):
    number = 0
    for ob in list(L._objetos):
        color = ob.data.materials[0].name
        if key=='energia/hidreletrica' and ob.name.startswith('esfera') and color=='parede':
            # Low foam at the toe, without the original boulder-shaped spray.
            for v in ob.data.vertices:
                v.co.z = .127+(v.co.z-.12)*.24
                v.co.y += .11
            ob.data.update()
        # Old painted ripples and the pool's opaque depth markers would clip the new surface.
        if ob.name.startswith('onda_') or (key.startswith('anexos/piscina') and color=='agua_funda'):
            remove(ob)
            continue
        profile = classify(key,ob,color)
        if not profile:
            continue
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bm.normal_update()
        if profile=='queda':
            face = max((f for f in bm.faces if f.normal.z>.1),key=lambda f:f.calc_area())
        else:
            face = max(bm.faces,key=lambda f:f.normal.z)
            assert face.normal.z>.999, (key,ob.name)
        points = [ob.matrix_world @ v.co for v in face.verts]
        bm.faces.remove(face)
        bm.to_mesh(ob.data)
        bm.free()
        ob.modifiers.clear()
        tint = 'turva' if color in ('agua_suja','agua_piscicultura') else 'funda' if color=='agua_funda' else profile
        name = 'liquido_'+tint
        L.PALETA[name] = palette[tint]
        ob.data.materials[0] = L.material(name)
        patch = tessellate(points,level)
        L._objeto(patch,name,nome=f'agua_{profile}_{number}',animado=True)
        number += 1
    if key in by_model:
        assert number, key
