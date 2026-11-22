"""
Modela o quiosque Carioclassico Beach (Ilha 19) e arredores em estilo estilizado detalhado
e exporta um GLB para o three.

Uso (via npm run modelos):
  blender -b --factory-startup -P blender/quiosque.py -- public/models/quiosque.glb [previa.png]

Convenções
- Tudo é escrito em coordenadas do three (Y para cima, +Z para a câmera) relativas ao chão
  do quiosque e convertido para o Blender (Z para cima) por V(). O exportador glTF desfaz a
  conversão, então os números aqui são os mesmos que o three enxerga.
- As cores ficam nos vértices (atributo "Col"); os materiais só definem o acabamento
  (fosco, acetinado, metal, brasa, lâmpada). Assim tudo vira poucas malhas no export.
- Materiais *_face recebem no three a textura desenhada em canvas (placa, lousa, reservado,
  aviso das bebidas), com o texto vindo do config.js.
- Empties ancora_* marcam os pontos que o three usa (paradas da câmera, fumaça, bandeirinhas).
"""

import math
import random
import sys

import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SAIDA = args[0] if args else 'public/models/quiosque.glb'
PREVIA = args[1] if len(args) > 1 else None

random.seed(19)
bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene

# ---------------------------------------------------------------- conversões e cores
C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # three -> blender


def V(x, y, z):
    return Vector((x, -z, y))


def rot_b(rx=0.0, ry=0.0, rz=0.0):
    """Rotação em eixos do three aplicada na ordem: rz, depois rx (inclinações locais), por
    último ry (giro em torno do eixo vertical). Devolve o Euler equivalente no Blender."""
    rt = Matrix.Rotation(ry, 3, 'Y') @ Matrix.Rotation(rx, 3, 'X') @ Matrix.Rotation(rz, 3, 'Z')
    return (C @ rt @ C.inverted()).to_euler('XYZ')


def lin(hexa):
    hexa = hexa.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(hexa[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return out


COR = {
    'branco': '#fbf7ee',
    'caiado': '#efe6d3',
    'turquesa': '#19b5ad',
    'coral': '#ff6b4a',
    'amarelo': '#ffc93c',
    'madeira': '#9b6b43',
    'madeira_clara': '#c99a6b',
    'madeira_escura': '#5e3f27',
    'tabua': '#a8744a',
    'corda': '#d8c39a',
    'metal': '#4d545b',
    'oceano': '#0e3b43',
    # marca (gabrieldiniz_dev): placas e avisos
    'papel': '#fff4ee',
    'tinta': '#0f0f0f',
    'ferrugem': '#b8401a',
}
PALHA = ['#d9b26f', '#cfa35c', '#e2be7c', '#c4964f', '#d6ad66', '#e8c88c']

# ---------------------------------------------------------------- materiais
MATS = {}


def material(nome, rough=0.8, metal=0.0, emissao=None, forca=0.0):
    if nome in MATS:
        return MATS[nome]
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if not nome.endswith('_face'):
        # a cor vem dos vértices
        attr = nt.nodes.new('ShaderNodeVertexColor')
        attr.layer_name = 'Col'
        nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = (1, 1, 1, 1)
    if emissao:
        bsdf.inputs['Emission Color'].default_value = (*lin(emissao), 1)
        bsdf.inputs['Emission Strength'].default_value = forca
    MATS[nome] = m
    return m


FOSCO = material('fosco', 0.85)
ACETINADO = material('acetinado', 0.42)
METAL = material('metal', 0.45, 0.7)
BRASA = material('brasa', 0.9, 0.0, '#ff5a1a', 3.0)
LAMPADA = material('lampada', 0.3, 0.0, '#ffd27a', 6.0)

# ---------------------------------------------------------------- objetos e hierarquia
RAIZES = {}


def raiz(nome, pos=(0, 0, 0)):
    e = bpy.data.objects.new(nome, None)
    e.location = V(*pos)
    cena.collection.objects.link(e)
    RAIZES[nome] = e
    return e


def ancora(nome, pai, pos, ry=0.0):
    e = bpy.data.objects.new(nome, None)
    e.empty_display_size = 0.3
    e.location = V(*pos)
    e.rotation_euler = rot_b(0, ry, 0)
    cena.collection.objects.link(e)
    e.parent = pai
    return e


GRUPO = {'atual': None}


def pintar(obj, cor, var=0.0, cores_face=None):
    me = obj.data
    attr = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.active_color = attr
    base = lin(cor) if isinstance(cor, str) else cor
    k = 1 + random.uniform(-var, var)
    if cores_face is None:
        for d in attr.data:
            d.color = (base[0] * k, base[1] * k, base[2] * k, 1)
    else:
        for poly in me.polygons:
            c = cores_face(poly)
            for li in poly.loop_indices:
                attr.data[li].color = (*c, 1)


def finalizar(obj, mat, cor=None, var=0.0, chanfro=0.0, segs=2):
    """Aplica escala, chanfro, cor e material; registra no grupo atual."""
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if chanfro > 0:
        mod = obj.modifiers.new('chanfro', 'BEVEL')
        mod.width = chanfro
        mod.segments = segs
        mod.limit_method = 'ANGLE'
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if cor is not None:
        pintar(obj, cor, var)
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    obj['grupo'] = GRUPO['atual']
    return obj


def colocar(obj, pos, rot=(0, 0, 0)):
    obj.location = V(*pos)
    obj.rotation_euler = rot_b(*rot)
    return obj


def caixa(tam, pos, rot=(0, 0, 0), cor='#ffffff', mat=None, var=0.0, chanfro=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    o.scale = (tam[0], tam[2], tam[1])
    colocar(o, pos, rot)
    return finalizar(o, mat or FOSCO, cor, var, chanfro)


def cilindro(raio, altura, pos, rot=(0, 0, 0), cor='#ffffff', mat=None, lados=12, var=0.0, chanfro=0.0, raio_topo=None):
    if raio_topo is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=lados, radius=raio, depth=altura)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=lados, radius1=raio, radius2=raio_topo, depth=altura)
    o = bpy.context.active_object
    colocar(o, pos, rot)
    return finalizar(o, mat or FOSCO, cor, var, chanfro)


def esfera(raio, pos, escala=(1, 1, 1), cor='#ffffff', mat=None, segs=12, aneis=8, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=aneis, radius=raio)
    o = bpy.context.active_object
    o.scale = (escala[0], escala[2], escala[1])
    colocar(o, pos, rot)
    return finalizar(o, mat or FOSCO, cor)


def pedra(raio, pos, escala=(1, 1, 1), cor='#ffffff', mat=None):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=raio)
    o = bpy.context.active_object
    o.scale = (escala[0], escala[2], escala[1])
    colocar(o, pos, (random.random() * 3, random.random() * 3, random.random() * 3))
    return finalizar(o, mat or FOSCO, cor)


def anel(raio, espessura, pos, rot=(0, 0, 0), cor='#ffffff', mat=None, segs=16):
    bpy.ops.mesh.primitive_torus_add(major_radius=raio, minor_radius=espessura, major_segments=segs, minor_segments=6)
    o = bpy.context.active_object
    colocar(o, pos, rot)
    return finalizar(o, mat or FOSCO, cor)


def malha(nome, verts_three, faces, mat, cores_face, duplo=False):
    """Malha livre: vértices em coordenadas do three, cor por face."""
    verts = [V(*v) for v in verts_three]
    if duplo:
        faces = faces + [tuple(reversed(f)) for f in faces]
    me = bpy.data.meshes.new(nome)
    me.from_pydata(verts, [], faces)
    me.update()
    o = bpy.data.objects.new(nome, me)
    cena.collection.objects.link(o)
    pintar(o, '#ffffff', cores_face=cores_face)
    o.data.materials.append(mat)
    o['grupo'] = GRUPO['atual']
    return o


def viga(a, b, secao, cor, mat=None, var=0.0):
    """Caixa ligando dois pontos (three)."""
    a, b = Vector(a), Vector(b)
    meio = (a + b) / 2
    d = b - a
    comp = d.length
    # orientação: eixo x local ao longo de d
    yaw = math.atan2(-d.z, d.x)
    pitch = math.atan2(d.y, math.hypot(d.x, d.z))
    return caixa((comp, secao[1], secao[0]), tuple(meio), (0, yaw, pitch), cor, mat, var)


# ================================================================== QUIOSQUE
GRUPO['atual'] = 'quiosque'
quiosque = raiz('quiosque')

R_CANTO = 3.22  # raio até os cantos do octógono
ANG = [k * math.pi / 4 + math.pi / 8 for k in range(8)]  # cantos


def canto(k, r=R_CANTO):
    a = ANG[k % 8]
    return (math.cos(a) * r, math.sin(a) * r)


# núcleo escuro (atrás do revestimento)
cilindro(3.02, 1.1, (0, 0.55, 0), (0, math.pi / 8, 0), COR['madeira_escura'], lados=8)

# revestimento: tábuas verticais caiadas, uma a uma
for k in range(8):
    (x0, z0), (x1, z1) = canto(k), canto(k + 1)
    lado = math.hypot(x1 - x0, z1 - z0)
    n = 8
    larg = lado / n
    meio_ang = (ANG[k] + ANG[(k + 1) % 8]) / 2 + (math.pi if k == 7 else 0)
    ry = math.pi / 2 - meio_ang
    for i in range(n):
        t = (i + 0.5) / n
        x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
        h = 1.04 + random.uniform(-0.02, 0.02)
        caixa((larg - 0.014, h, 0.06), (x * 1.005, 0.06 + h / 2, z * 1.005), (0, ry, 0), COR['caiado'], var=0.05, chanfro=0.008)
    # faixa turquesa no alto e rodapé escuro
    for y, alt, cor in ((1.03, 0.15, COR['turquesa']), (0.07, 0.12, COR['madeira_escura'])):
        caixa((lado + 0.05, alt, 0.08), ((x0 + x1) / 2 * 1.03, y, (z0 + z1) / 2 * 1.03), (0, ry, 0), cor, chanfro=0.01)

# tampo do balcão
cilindro(3.6, 0.1, (0, 1.2, 0), (0, math.pi / 8, 0), COR['madeira_clara'], lados=8, chanfro=0.025)

# postes roliços com amarração de corda
for k in range(8):
    x, z = canto(k, 3.1)
    cilindro(0.085, 1.78, (x, 1.25 + 0.89, z), cor=COR['madeira'], lados=10, var=0.06)
    for y in (1.42, 2.86):
        anel(0.1, 0.022, (x, y, z), cor=COR['corda'])

# vigas do beiral
for k in range(8):
    (x0, z0), (x1, z1) = canto(k, 3.1), canto(k + 1, 3.1)
    viga((x0, 3.0, z0), (x1, 3.0, z1), (0.12, 0.16), COR['madeira'], var=0.05)

# caibros: do beiral ao topo
for k in range(8):
    x, z = canto(k, 4.6)
    viga((x, 2.86, z), (0, 4.72, 0), (0.1, 0.12), COR['madeira'], var=0.05)

# telhado de palha em camadas com franja


def perfil(r):
    return 2.8 + (4.85 - r) * 0.4635


def camada_palha(nome, r_base, r_topo, off, aneis=5, segs=72, franjas=150, comp=(0.18, 0.42)):
    verts, faces, cores = [], [], []
    for i in range(aneis + 1):
        r = r_base + (r_topo - r_base) * i / aneis
        for j in range(segs):
            a = j / segs * math.tau
            rr = r + random.uniform(-0.03, 0.03)
            verts.append((math.cos(a) * rr, perfil(r) + off + random.uniform(-0.025, 0.025), math.sin(a) * rr))
    tons = [lin(random.choice(PALHA)) for _ in range(segs)]
    for i in range(aneis):
        for j in range(segs):
            a, b = i * segs + j, i * segs + (j + 1) % segs
            c, d = (i + 1) * segs + (j + 1) % segs, (i + 1) * segs + j
            faces.append((a, d, c, b))
            cores.append(tons[j])
    # franja: fios pendurados na borda, com comprimentos diferentes
    for f in range(franjas):
        a0 = f / franjas * math.tau
        a1 = (f + 1.2) / franjas * math.tau
        y0 = perfil(r_base) + off
        L = random.uniform(*comp)
        base = len(verts)
        rb = r_base + 0.02
        verts += [
            (math.cos(a0) * rb, y0 + 0.04, math.sin(a0) * rb),
            (math.cos(a1) * rb, y0 + 0.04, math.sin(a1) * rb),
            (math.cos(a1) * (rb + 0.13), y0 - L, math.sin(a1) * (rb + 0.13)),
            (math.cos(a0) * (rb + 0.13), y0 - L * random.uniform(0.85, 1.0), math.sin(a0) * (rb + 0.13)),
        ]
        faces.append((base, base + 3, base + 2, base + 1))
        cores.append(lin(random.choice(PALHA)))
    faces_duplas = faces + [tuple(reversed(f)) for f in faces]
    cores_duplas = cores + cores
    o = malha(nome, verts, faces_duplas, FOSCO, lambda poly: cores_duplas[poly.index])
    return o


camada_palha('palha_1', 4.85, 0.55, 0.0)
camada_palha('palha_2', 3.45, 0.45, 0.14, franjas=110, comp=(0.15, 0.32))
camada_palha('palha_3', 2.0, 0.25, 0.27, aneis=3, franjas=70, comp=(0.12, 0.26))
cilindro(0.42, 0.55, (0, perfil(0.3) + 0.55, 0), cor=COR['madeira'], lados=8, raio_topo=0.12, chanfro=0.02)
esfera(0.11, (0, perfil(0.3) + 0.88, 0), cor=COR['coral'], mat=ACETINADO)

# cordão de lâmpadas entre os postes, sob o telhado
for k in range(8):
    (x0, z0), (x1, z1) = canto(k, 3.1), canto(k + 1, 3.1)
    pts = []
    for i in range(9):
        t = i / 8
        pts.append((x0 + (x1 - x0) * t, 2.9 - math.sin(math.pi * t) * 0.28, z0 + (z1 - z0) * t))
    for a, b in zip(pts, pts[1:]):
        viga(a, b, (0.012, 0.012), '#2b2b2b', var=0)
    for p in pts[1:-1:2]:
        cilindro(0.018, 0.04, (p[0], p[1] - 0.03, p[2]), cor='#2b2b2b', lados=6)
        esfera(0.045, (p[0], p[1] - 0.08, p[2]), (1, 1.25, 1), '#fff1c9', LAMPADA, segs=8, aneis=6)

# placa elevada virada para a câmera da parada "Onde"
dir_cam = Vector((-18.5, 0, 17)).normalized()
ry_placa = math.atan2(dir_cam.x, dir_cam.z)
lateral = Vector((dir_cam.z, 0, -dir_cam.x))
centro_placa = Vector((dir_cam.x * 1.2, 5.7, dir_cam.z * 1.2))
caixa((4.75, 1.3, 0.1), tuple(centro_placa - dir_cam * 0.05), (0, ry_placa, 0), COR['papel'], chanfro=0.03)
for dy, h in ((0.62, 0.08), (-0.62, 0.08)):
    caixa((4.8, h, 0.14), tuple(centro_placa + Vector((0, dy, 0))), (0, ry_placa, 0), COR['tinta'], chanfro=0.015)
for lado in (-1, 1):
    caixa((0.08, 1.38, 0.14), tuple(centro_placa + lateral * lado * 2.38), (0, ry_placa, 0), COR['tinta'], chanfro=0.015)
    p = centro_placa + lateral * lado * 1.7 - dir_cam * 0.12
    cilindro(0.06, 1.4, (p.x, 4.75, p.z), cor=COR['madeira'], lados=8)
# face que recebe a textura da placa (UV 0..1 ocupando a face)
bpy.ops.mesh.primitive_plane_add(size=1)
face = bpy.context.active_object
face.name = 'placa_face'
face.scale = (4.55, 1.12, 1)
face.location = V(*(centro_placa + dir_cam * 0.004))
face.rotation_euler = rot_b(math.pi / 2, 0, 0)
face.rotation_euler.rotate(Euler((0, 0, ry_placa)))
finalizar(face, material('placa_face', 0.6))
ancora('ancora_placa', quiosque, tuple(centro_placa))

# prancha de surfe encostada no quiosque
a = math.pi * 0.56
pr = Vector((math.cos(a) * 3.55, 1.05, math.sin(a) * 3.55))
prancha = esfera(1.0, tuple(pr), (0.3, 1.05, 0.06), COR['coral'], ACETINADO, segs=20, aneis=12, rot=(-0.25, math.pi / 2 - a, 0.0))
bpy.context.view_layer.update()
pintar(prancha, COR['coral'], cores_face=lambda poly: lin(COR['branco']) if abs((prancha.matrix_world @ poly.center).z - 1.2) < 0.08 else lin(COR['coral']))

# banquetas com assento de palhinha
for i in range(4):
    a = math.pi * 0.72 + i * 0.32
    x, z = math.cos(a) * 3.95, math.sin(a) * 3.95
    cilindro(0.21, 0.07, (x, 0.82, z), cor='#d7b77d', lados=16, chanfro=0.02)
    anel(0.2, 0.025, (x, 0.82, z), cor=COR['madeira_escura'], segs=16)
    for p in range(3):
        b = p * math.tau / 3
        viga((x + math.cos(b) * 0.16, 0.78, z + math.sin(b) * 0.16), (x + math.cos(b) * 0.22, 0.0, z + math.sin(b) * 0.22), (0.035, 0.035), COR['madeira'])
    anel(0.18, 0.015, (x, 0.32, z), cor=COR['madeira'], segs=12)

# garrafas, cocos e abacaxi sobre o balcão (lado do mar)
TOPO = 1.25
for i in range(9):
    a = math.pi * (1.06 + i * 0.045)
    x, z = math.cos(a) * 2.75, math.sin(a) * 2.75
    cor = random.choice(['#2e7d32', '#6d4c41', '#8fb9a8', '#1b5e20'])
    h = random.uniform(0.24, 0.3)
    cilindro(0.045, h, (x, TOPO + h / 2, z), cor=cor, mat=ACETINADO, lados=10)
    cilindro(0.045, 0.08, (x, TOPO + h + 0.04, z), cor=cor, mat=ACETINADO, lados=10, raio_topo=0.016)
    cilindro(0.018, 0.04, (x, TOPO + h + 0.1, z), cor=COR['amarelo'] if i % 2 else COR['coral'], lados=8)
for i, a in enumerate((math.pi * 0.78, math.pi * 0.815)):
    x, z = math.cos(a) * 3.1, math.sin(a) * 3.1
    esfera(0.13, (x, TOPO + 0.12, z), (1, 1.1, 1), '#6f9a2c', segs=12, aneis=8)
    cilindro(0.07, 0.02, (x, TOPO + 0.255, z), cor='#f1ecd8', lados=10)
    viga((x, TOPO + 0.24, z), (x + 0.05, TOPO + 0.45, z + 0.02), (0.012, 0.012), COR['coral'] if i else COR['turquesa'])
ab = Vector((math.cos(math.pi * 0.98) * 3.05, TOPO, math.sin(math.pi * 0.98) * 3.05))
corpo = esfera(0.12, (ab.x, TOPO + 0.14, ab.z), (1, 1.35, 1), '#e0a526', segs=10, aneis=8)
pintar(corpo, '#e0a526', cores_face=lambda poly: lin('#b07a18') if poly.index % 2 else lin('#e8b13a'))
for f in range(7):
    b = f / 7 * math.tau
    viga((ab.x, TOPO + 0.28, ab.z), (ab.x + math.cos(b) * 0.1, TOPO + 0.48, ab.z + math.sin(b) * 0.1), (0.025, 0.012), '#4f8a2b')

# isopor, latinhas e aviso das bebidas (parada "Comes & bebes")
beb = Vector((math.cos(math.pi * 0.9) * 3.05, TOPO, math.sin(math.pi * 0.9) * 3.05))
ry_beb = math.atan2(-6.5, -3.4)


def local_beb(x, y, z):
    v = Vector((x, y, z))
    v.rotate(Euler((0, ry_beb, 0)))
    return tuple(beb + v)


caixa((0.62, 0.38, 0.42), local_beb(-0.5, 0.19, 0.05), (0, ry_beb, 0), '#f4f6f7', chanfro=0.03)
caixa((0.65, 0.06, 0.45), local_beb(-0.5, 0.41, 0.05), (0, ry_beb, 0), '#2f6fd6', chanfro=0.02)
for i, cor in enumerate(['#d7263d', '#2f6fd6', '#f7b32b', '#1b998b', '#d7263d']):
    cilindro(0.035, 0.13, local_beb(0.08 + (i % 3) * 0.1, 0.065, 0.2 - (i // 3) * 0.1), cor=cor, mat=METAL, lados=12)
caixa((0.86, 0.56, 0.04), local_beb(0.2, 0.36, -0.14), (-0.1, ry_beb, 0), COR['ferrugem'], chanfro=0.015)
bpy.ops.mesh.primitive_plane_add(size=1)
face = bpy.context.active_object
face.name = 'aviso_face'
face.scale = (0.8, 0.5, 1)
face.location = V(*local_beb(0.2, 0.36, -0.115))
face.rotation_euler = rot_b(math.pi / 2 - 0.1, 0, 0)
face.rotation_euler.rotate(Euler((0, 0, ry_beb)))
finalizar(face, material('aviso_face', 0.5))
ancora('ancora_bebidas', quiosque, tuple(beb), ry_beb)

# ================================================================== DECK
DECK = Vector((-7.7, 0.30, 2.5))
LX, LZ = 9.6, 9.2
n = 30
passo = LZ / n
for i in range(n):
    z = DECK.z - LZ / 2 + passo * (i + 0.5)
    comp = LX + random.uniform(-0.06, 0.06)
    caixa((comp, 0.06, passo - 0.025), (DECK.x + random.uniform(-0.03, 0.03), DECK.y - 0.03 + random.uniform(-0.004, 0.004), z), cor=COR['tabua'], var=0.09, chanfro=0.008)
for x in (-12.1, -9.9, -7.7, -5.5, -3.3):
    caixa((0.1, 0.16, LZ - 0.1), (x, DECK.y - 0.14, DECK.z), cor=COR['madeira_escura'])
for x in (-12.3, -7.7, -3.1):
    for z in (DECK.z - LZ / 2 + 0.3, DECK.z, DECK.z + LZ / 2 - 0.3):
        caixa((0.15, 1.3, 0.15), (x, DECK.y - 0.75, z), cor=COR['madeira_escura'], chanfro=0.01)
for (cx, cz, sx, sz) in ((DECK.x, DECK.z - LZ / 2, LX, 0.05), (DECK.x, DECK.z + LZ / 2, LX, 0.05), (DECK.x - LX / 2, DECK.z, 0.05, LZ), (DECK.x + LX / 2, DECK.z, 0.05, LZ)):
    caixa((sx + 0.04, 0.22, sz + 0.04), (cx, DECK.y - 0.12, cz), cor=COR['madeira'], chanfro=0.01)
# degraus do lado do mar
caixa((0.36, 0.1, 1.7), (DECK.x - LX / 2 - 0.2, DECK.y - 0.16, DECK.z), cor=COR['tabua'], var=0.05, chanfro=0.01)
caixa((0.36, 0.1, 1.7), (DECK.x - LX / 2 - 0.55, DECK.y - 0.36, DECK.z), cor=COR['tabua'], var=0.05, chanfro=0.01)
ancora('ancora_deck', quiosque, tuple(DECK))

# ---------------------------------------------------------------- mesas, cadeiras e guarda-sóis


def mesa(p):
    cilindro(0.62, 0.05, (p.x, p.y + 0.75, p.z), cor=COR['madeira_clara'], lados=24, chanfro=0.015, var=0.04)
    anel(0.6, 0.02, (p.x, p.y + 0.75, p.z), cor=COR['madeira_escura'], segs=24)
    cilindro(0.045, 0.72, (p.x, p.y + 0.37, p.z), cor=COR['metal'], mat=METAL, lados=10)
    for b in (0, math.pi / 2):
        caixa((0.7, 0.04, 0.07), (p.x, p.y + 0.02, p.z), (0, b, 0), COR['metal'], METAL, chanfro=0.01)


def cadeira(p, ry, cor):
    def L(x, y, z):
        v = Vector((x, y, z))
        v.rotate(Euler((0, ry, 0)))
        return tuple(p + v)

    for i in range(4):
        caixa((0.46, 0.03, 0.1), L(0, 0.45, -0.17 + i * 0.115), (0, ry, 0), cor, var=0.04, chanfro=0.008)
    for i in range(3):
        caixa((0.46, 0.08, 0.025), L(0, 0.62 + i * 0.13, -0.24 - i * 0.02), (-0.15, ry, 0), cor, var=0.04, chanfro=0.008)
    for sx in (-0.2, 0.2):
        caixa((0.04, 0.45, 0.04), L(sx, 0.225, 0.18), (0, ry, 0), cor, var=0.03)
        caixa((0.04, 0.86, 0.04), L(sx, 0.43, -0.22), (-0.15, ry, 0), cor, var=0.03)


def guarda_sol(p, cor_a, cor_b, raio=1.9, altura=2.55):
    cilindro(0.035, altura, (p.x, p.y + altura / 2, p.z), cor=COR['madeira'], lados=8)
    segs = 16
    verts = [(p.x, p.y + altura + raio * 0.33, p.z)]
    for j in range(segs):
        a = j / segs * math.tau
        verts.append((p.x + math.cos(a) * raio, p.y + altura, p.z + math.sin(a) * raio))
    faces = [(0, 1 + (j + 1) % segs, 1 + j) for j in range(segs)]
    ca, cb = lin(cor_a), lin(cor_b)
    cores = [ca if j % 2 == 0 else cb for j in range(segs)]
    # babado: abas penduradas na borda
    for j in range(segs):
        for s in range(2):
            a0 = (j + s * 0.5) / segs * math.tau
            a1 = (j + s * 0.5 + 0.5) / segs * math.tau
            am = (a0 + a1) / 2
            b = len(verts)
            verts += [
                (p.x + math.cos(a0) * raio, p.y + altura, p.z + math.sin(a0) * raio),
                (p.x + math.cos(a1) * raio, p.y + altura, p.z + math.sin(a1) * raio),
                (p.x + math.cos(am) * raio * 1.01, p.y + altura - 0.16, p.z + math.sin(am) * raio * 1.01),
            ]
            faces.append((b, b + 1, b + 2))
            cores.append(cb if j % 2 == 0 else ca)
    faces_d = faces + [tuple(reversed(f)) for f in faces]
    cores_d = cores + cores
    malha('lona', verts, faces_d, FOSCO, lambda poly: cores_d[poly.index])
    esfera(0.06, (p.x, p.y + altura + raio * 0.33 + 0.04, p.z), cor=COR['branco'])


def sobre_deck(x, z):
    return Vector((DECK.x + x, DECK.y, DECK.z + z))


MESAS = [((-1.4, -0.6), None), ((2.3, 2.4), (COR['turquesa'], COR['branco'])), ((-2.6, 3.0), (COR['amarelo'], COR['branco']))]
for i, ((mx, mz), cores_gs) in enumerate(MESAS):
    p = sobre_deck(mx, mz)
    mesa(p)
    if cores_gs:
        guarda_sol(p, *cores_gs)
    for k in range(4):
        a = k / 4 * math.tau + i * 0.4
        pc = p + Vector((math.cos(a) * 0.95, 0, math.sin(a) * 0.95))
        cadeira(pc, math.atan2(-math.cos(a), -math.sin(a)), COR['branco'] if k % 2 else COR['madeira_clara'])

mesa_principal = sobre_deck(-1.4, -0.6)
ancora('ancora_mesa', quiosque, tuple(mesa_principal))
# copos e plaquinha "Reservado" na mesa principal
for i, cor in enumerate([COR['coral'], COR['turquesa'], COR['amarelo'], COR['coral']]):
    a = i * math.tau / 4 + 0.4
    cilindro(0.04, 0.11, (mesa_principal.x + math.cos(a) * 0.38, mesa_principal.y + 0.83, mesa_principal.z + math.sin(a) * 0.38), cor=cor, mat=ACETINADO, lados=10, raio_topo=0.048)
ry_res = math.atan2(-17.5 - mesa_principal.x, 18 - mesa_principal.z)
pres = mesa_principal + Vector((0.1, 0.78, 0.15))
for s in (-1, 1):
    v = Vector((0, 0, s * 0.05))
    v.rotate(Euler((0, ry_res, 0)))
    caixa((0.5, 0.26, 0.015), tuple(pres + v + Vector((0, 0.12, 0))), (s * -0.32, ry_res, 0), COR['tinta'], ACETINADO)
bpy.ops.mesh.primitive_plane_add(size=1)
face = bpy.context.active_object
face.name = 'reservado_face'
face.scale = (0.46, 0.22, 1)
v = Vector((0, 0, 0.055))
v.rotate(Euler((0, ry_res, 0)))
face.location = V(*(pres + v + Vector((0, 0.12, 0))))
face.rotation_euler = rot_b(math.pi / 2 - 0.32, 0, 0)
face.rotation_euler.rotate(Euler((0, 0, ry_res)))
finalizar(face, material('reservado_face', 0.4))

# ================================================================== CHURRASQUEIRA
pc = sobre_deck(3.5, -3.5)
RY_C = 0.5


def Lc(x, y, z):
    v = Vector((x, y, z))
    v.rotate(Euler((0, RY_C, 0)))
    return tuple(pc + v)


rc = (0, RY_C, 0)
# caixa aberta em cima: fundo + 4 paredes
caixa((1.4, 0.04, 0.58), Lc(0, 0.78, 0), rc, COR['metal'], METAL, chanfro=0.008)
for (x, z, sx, sz) in ((0, -0.29, 1.4, 0.035), (0, 0.29, 1.4, 0.035), (-0.7, 0, 0.035, 0.58), (0.7, 0, 0.035, 0.58)):
    caixa((sx, 0.34, sz), Lc(x, 0.95, z), rc, COR['metal'], METAL, chanfro=0.006)
caixa((1.48, 0.04, 0.66), Lc(0, 1.12, 0), rc, '#24282c', METAL, chanfro=0.008)  # borda
# pernas com travessa
for sx in (-0.62, 0.62):
    for sz in (-0.22, 0.22):
        caixa((0.045, 0.78, 0.045), Lc(sx, 0.39, sz), rc, COR['metal'], METAL)
    caixa((0.04, 0.04, 0.48), Lc(sx, 0.2, 0), rc, COR['metal'], METAL)
# bancada lateral de madeira com tábua de corte e faca
caixa((0.42, 0.035, 0.56), Lc(0.95, 1.02, 0), rc, COR['madeira_clara'], var=0.05, chanfro=0.008)
caixa((0.3, 0.025, 0.2), Lc(0.95, 1.05, 0.08), (0, RY_C + 0.2, 0), '#d9b98c', chanfro=0.006)
caixa((0.2, 0.008, 0.025), Lc(0.95, 1.07, -0.12), (0, RY_C - 0.4, 0), '#c9ccd0', METAL)
cilindro(0.04, 0.09, Lc(1.08, 1.085, -0.18), rc, '#f4f1e8', ACETINADO, lados=10)  # sal grosso
# carvão e brasa
for i in range(64):
    x, z = random.uniform(-0.62, 0.62), random.uniform(-0.24, 0.24)
    quente = random.random() < 0.55
    pedra(random.uniform(0.045, 0.075), Lc(x, 0.84 + random.uniform(0, 0.05), z), (1, 0.7, 1), '#3a1208' if quente else '#1d1a19', BRASA if quente else FOSCO)
# grelha
for i in range(15):
    x = -0.66 + i * (1.32 / 14)
    cilindro(0.007, 0.56, Lc(x, 1.1, 0), (math.pi / 2, RY_C, 0), '#8a8f94', METAL, lados=6)
# espetos: picanha (com capa de gordura) e linguiça
for i in range(5):
    x = -0.5 + i * 0.25
    cilindro(0.01, 0.9, Lc(x, 1.19, 0.05), (math.pi / 2, RY_C, 0), '#b9bec4', METAL, lados=6)
    if i % 2 == 0:
        for k in range(3):
            z = -0.2 + k * 0.17
            caixa((0.14, 0.11, 0.075), Lc(x, 1.19, z), (0, RY_C + 0.1, 0.15), '#8c3a22', var=0.08, chanfro=0.02)
            caixa((0.15, 0.03, 0.08), Lc(x - 0.01, 1.26, z), (0, RY_C + 0.1, 0.15), '#efd9a7', chanfro=0.01)
    else:
        for k in range(3):
            z = -0.2 + k * 0.17
            cilindro(0.04, 0.13, Lc(x, 1.19, z), (math.pi / 2, RY_C, 0), '#8e3b2b', lados=10, var=0.05, chanfro=0.02)
ancora('ancora_churrasqueira', quiosque, tuple(pc), RY_C)

# ================================================================== LOUSA (raiz própria: o three a apoia na areia)
GRUPO['atual'] = 'lousa'
lousa = raiz('lousa')
INC = 0.2
for lado, frente in ((1, True), (-1, False)):
    # quadro com moldura, articulado no topo (y=1.38)
    zc = lado * (0.69 * math.sin(INC) + 0.03)
    yc = 1.38 - 0.69 * math.cos(INC)
    rx = -INC * lado
    caixa((1.06, 1.38, 0.045), (0, yc, zc), (rx, 0, 0), '#26332f' if frente else COR['madeira'], chanfro=0.006)
    for dx, sx in ((-0.55, 0.07), (0.55, 0.07)):
        caixa((sx, 1.44, 0.07), (dx, yc, zc + lado * 0.01), (rx, 0, 0), COR['madeira'], var=0.05, chanfro=0.01)
    for dy in (-0.69, 0.69):
        caixa((1.16, 0.07, 0.07), (0, yc + dy * math.cos(INC), zc + lado * (0.01 - dy * math.sin(INC))), (rx, 0, 0), COR['madeira'], var=0.05, chanfro=0.01)
# bandeja de giz
caixa((0.98, 0.03, 0.08), (0, 0.06, 0.34), (0, 0, 0), COR['madeira'], chanfro=0.006)
for i in range(3):
    cilindro(0.008, 0.07, (-0.2 + i * 0.12, 0.085, 0.34), (0, 0, math.pi / 2), '#f4f1e8', lados=6)
bpy.ops.mesh.primitive_plane_add(size=1)
face = bpy.context.active_object
face.name = 'lousa_face'
face.scale = (0.96, 1.26, 1)
face.location = V(0, 1.38 - 0.69 * math.cos(INC), 0.69 * math.sin(INC) + 0.03 + 0.025)
face.rotation_euler = rot_b(math.pi / 2 - INC, 0, 0)
finalizar(face, material('lousa_face', 0.95))

# ================================================================== juntar por material e exportar


def juntar(grupo, pai):
    por_mat = {}
    for o in list(cena.objects):
        if o.type == 'MESH' and o.get('grupo') == grupo and not o.name.endswith('_face'):
            por_mat.setdefault(o.data.materials[0].name, []).append(o)
    for nome, objs in por_mat.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        j = bpy.context.active_object
        j.name = f'{grupo}_{nome}'
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        j.parent = pai
    for o in list(cena.objects):
        if o.type == 'MESH' and o.get('grupo') == grupo and o.name.endswith('_face'):
            m = o.matrix_world.copy()
            o.parent = pai
            o.matrix_world = m


juntar('quiosque', quiosque)
juntar('lousa', lousa)

total = sum(len(o.data.polygons) for o in cena.objects if o.type == 'MESH')
print(f'[quiosque] malhas: {sum(1 for o in cena.objects if o.type == "MESH")}  faces: {total}')

bpy.ops.object.select_all(action='DESELECT')
for r in RAIZES.values():
    r.select_set(True)
    for c in r.children_recursive:
        c.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=SAIDA,
    export_format='GLB',
    use_selection=True,
    export_yup=True,
    export_apply=True,
    export_vertex_color='ACTIVE',
    export_normals=True,
    export_texcoords=True,
    export_materials='EXPORT',
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
    export_draco_color_quantization=8,
    export_cameras=False,
    export_lights=False,
)
print(f'[quiosque] exportado: {SAIDA}')

# ================================================================== prévia (Cycles, só para revisão)
if PREVIA:
    lousa.location = V(-11.9, -0.3, 9.8)
    lousa.rotation_euler = rot_b(0, math.atan2(-18.5 + 11.9, 17 - 9.8), 0)
    bpy.ops.mesh.primitive_plane_add(size=80, location=V(-6, -0.02, 2))
    chao = bpy.context.active_object
    pintar(chao, '#e8cf9f')
    chao.data.materials.append(FOSCO)
    mundo = bpy.data.worlds.new('ceu')
    mundo.use_nodes = True
    mundo.node_tree.nodes['Background'].inputs['Color'].default_value = (*lin('#a9d8ee'), 1)
    mundo.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    cena.world = mundo
    sol = bpy.data.lights.new('sol', 'SUN')
    sol.energy = 4.0
    sol.angle = math.radians(3)
    so = bpy.data.objects.new('sol', sol)
    so.rotation_euler = Euler((math.radians(35), math.radians(10), math.radians(-150)))
    cena.collection.objects.link(so)
    cam = bpy.data.cameras.new('cam')
    cam.lens = 30
    co = bpy.data.objects.new('cam', cam)
    cena.collection.objects.link(co)
    co.location = V(-17.5, 3.4, 15.5)
    alvo = V(-5.5, 1.8, 1.0)
    co.rotation_euler = (alvo - co.location).to_track_quat('-Z', 'Y').to_euler()
    cena.camera = co
    cena.render.engine = 'CYCLES'
    cena.cycles.device = 'CPU'
    cena.cycles.samples = 40
    cena.cycles.use_denoising = True
    cena.render.resolution_x = 1280
    cena.render.resolution_y = 720
    cena.view_settings.view_transform = 'AgX'
    cena.render.filepath = PREVIA
    bpy.ops.render.render(write_still=True)
    print(f'[quiosque] prévia: {PREVIA}')
