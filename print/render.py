"""Path-traced studio renders of the print models (needs `pip install bpy`, Blender 4.2 or newer).
Usage: python print/render.py SCENE out.png [width height samples]     SCENE is a key in print/scenes.json
Run `npm run print:build` first: the scenes use the assembled meshes in print/.cache.
"""
import bpy, json, math, os, sys
from mathutils import Vector
a = sys.argv[1:]
D = json.load(open('print/scenes.json')); S = D['scenes'][a[0]]; out = os.path.abspath(a[1])
S['parts'] = [{**D['materials'][p['mat']], **p} for p in S['parts']]
W, H, N = (int(v) for v in (a[2:5] or (1600, 1000, 64)))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
K = 0.01  # 1 unit = 100 mm
def mat(c, rough=.5, metal=0., alpha=1.):
    m = bpy.data.materials.new('m'); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal; b.inputs['Alpha'].default_value = alpha
    return m
for p in S['parts']:
    bpy.ops.wm.stl_import(filepath='print/' + p['stl'])
    o = bpy.context.selected_objects[0]
    o.scale = (K,) * 3
    o.rotation_euler = [math.radians(v) for v in p.get('rot', (0, 0, 0))]
    o.location = [v * K for v in p.get('loc', (0, 0, 0))]
    o.data.materials.append(mat(p['color'], p.get('rough', .5), p.get('metal', 0), p.get('alpha', 1)))
    if p.get('smooth'):
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(p['smooth']))
bg = S.get('bg', [.80, .81, .83])
me = bpy.data.meshes.new('sweep'); vs = []; fs = []
prof = [(-60, 0), (14, 0)] + [(14 + 8 * math.sin(t * math.pi / 24), 8 - 8 * math.cos(t * math.pi / 24)) for t in range(1, 13)] + [(22, 60)]
ang = math.atan2(S['target'][1] - S['cam'][1], S['target'][0] - S['cam'][0])
for d, z in prof:
    for w in (-80, 80): vs.append((d * math.cos(ang) - w * math.sin(ang), d * math.sin(ang) + w * math.cos(ang), z + S.get('floor', 0) * K))
for i in range(len(prof) - 1): fs.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
me.from_pydata(vs, [], fs); fl = bpy.data.objects.new('sweep', me); sc.collection.objects.link(fl)
for q in me.polygons: q.use_smooth = True
me.materials.append(mat(bg, .75))
T = Vector([v * K for v in S['target']])
def area(d, dist, size, power, col=(1, 1, 1)):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = power; l.size = size; l.color = col
    o = bpy.data.objects.new('a', l); sc.collection.objects.link(o)
    v = Vector(d).normalized(); v = Vector((v.x * math.cos(ang) - v.y * math.sin(ang), v.x * math.sin(ang) + v.y * math.cos(ang), v.z))
    o.location = T + v * dist; o.rotation_euler = (T - o.location).to_track_quat('-Z', 'Y').to_euler()
g = S.get('light', 1)
area((-.35, .9, .9), 6, 2.5, 330 * g, S.get('key', (1, 1, 1))); area((.9, -.5, .55), 6, 2.0, 300 * g, S.get('rim', (1, .93, .85))); area((-.3, -.9, .5), 7, 4, 90 * g, (.85, .92, 1)); area((0, 0, 1), 7, 5, 110 * g)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (*S.get('sky', (.75, .8, .88)), 1); w.node_tree.nodes['Background'].inputs[1].default_value = .35 * g
c = bpy.data.cameras.new('c'); c.lens = S.get('lens', 70); co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co
co.location = [v * K for v in S['cam']]; co.rotation_euler = (T - co.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.engine = 'CYCLES'; sc.cycles.samples = N; sc.cycles.use_denoising = False
sc.cycles.use_adaptive_sampling = True; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
sc.render.resolution_x, sc.render.resolution_y, sc.render.filepath = W, H, out
sc.view_settings.view_transform = 'Filmic'; sc.view_settings.look = 'Medium High Contrast'
bpy.ops.render.render(write_still=True)
