# Run inside Blender (MCP execute_blender_code: exec(open(r'<this folder>/build.py').read())) to rebuild fox.glb from scratch.
import bpy, os
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)) if '__file__' in dir() else r'C:/repo/vibers-league-workspace/vibers-league/examples/jelly3d/blender'
if bpy.context.object and bpy.context.object.mode != 'OBJECT': bpy.ops.object.mode_set(mode='OBJECT')
K = [((0.06,0.26,0.38),0.12),((0.15,0.38,0.46),0.16),((0.29,0.5,0.6),0.2),((0.42,0.56,0.8),0.23),((0.49,0.54,1.0),0.21),((0.49,0.46,1.16),0.16),((0.44,0.38,1.26),0.1)]
T = []
for i in range(len(K)-1):
    for j in range(4):
        t = j/4; a, b = K[i], K[i+1]; T.append((tuple(Vector(a[0]).lerp(Vector(b[0]), t)), a[1]+(b[1]-a[1])*t))
T.append(K[-1])
PARAMS = dict(earR=0.24, earH=0.62, tipR=0.24, tail=T, clay=0.012, clayScale=0.08, dec=0.22)
exec(open(os.path.join(HERE, 'fox.py')).read(), {'PARAMS': PARAMS})
exec(open(os.path.join(HERE, 'rig.py')).read(), {'PARAMS': PARAMS, 'bpy': bpy})
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type in ('MESH', 'ARMATURE'): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, '..', 'models', 'fox.glb'), export_format='GLB', use_selection=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True)
