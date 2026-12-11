import bpy, math
from mathutils import Vector
D = math.radians
body = bpy.data.objects["FoxBody"]
for o in [o for o in bpy.data.objects if o.type == 'ARMATURE']: bpy.data.objects.remove(o, do_unlink=True)
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
arm_d = bpy.data.armatures.new("FoxRig"); arm = bpy.data.objects.new("Fox", arm_d); bpy.context.collection.objects.link(arm)
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = arm; arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); E = arm_d.edit_bones
def bone(n, h, t, parent=None, connect=False):
    b = E.new(n); b.head = h; b.tail = t; b.roll = 0
    if parent: b.parent = E[parent]; b.use_connect = connect
bone("hips", (0,0,0.32), (0,0,0.72)); bone("head", (0,0,0.76), (0,0,1.45), "hips")
for s,sx in (("L",1),("R",-1)):
    bone("leg"+s, (sx*0.15,0,0.38), (sx*0.15,-0.02,0.03), "hips")
    bone("arm"+s, (sx*0.25,-0.04,0.72), (sx*0.37,-0.06,0.4), "hips")
    bone("ear"+s, (sx*0.3,0.05,1.52), (sx*0.42,0.05,1.9), "head")
T = PARAMS['tail']
bone("tail1", (0.04,0.22,0.4), T[8][0], "hips"); bone("tail2", T[8][0], T[16][0], "tail1", True); bone("tail3", T[16][0], T[-1][0], "tail2", True)
bpy.ops.object.mode_set(mode='OBJECT')
# skin the body with automatic weights
bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
# rigid parts follow bones
def to_bone(o, bn):
    mw = o.matrix_world.copy(); o.parent = arm; o.parent_type = 'BONE'; o.parent_bone = bn; o.matrix_world = mw
for o in bpy.data.objects:
    if o.type != 'MESH' or o is body: continue
    to_bone(o, "earL" if o.name == "earL" else "earR" if o.name == "earR" else "head")
# ---- animations ----
pb = arm.pose.bones
for p in pb: p.rotation_mode = 'XYZ'
ad = arm.animation_data_create()
def act(name, frames, keys, loop=True):
    a = bpy.data.actions.new(name); a.use_fake_user = True; ad.action = a
    for p in pb: p.location = (0,0,0); p.rotation_euler = (0,0,0); p.scale = (1,1,1)
    for f, poses in keys:
        for bn, prop, val in poses:
            setattr(pb[bn], prop, val); pb[bn].keyframe_insert(prop, frame=f)
    tr = ad.nla_tracks.new(); tr.name = name; st = tr.strips.new(name, 1, a); ad.action = None
    return a
def runpose(ph):   # ph 0..1 around the cycle
    s = math.sin(ph * 2 * math.pi); c = math.cos(ph * 2 * math.pi); b = abs(math.sin(ph * 2 * math.pi))
    return [("legL","rotation_euler",(D(-55*s),0,0)), ("legR","rotation_euler",(D(55*s),0,0)),
            ("armL","rotation_euler",(D(50*s),0,0)), ("armR","rotation_euler",(D(-50*s),0,0)),
            ("hips","location",(0, 0.07*b, 0)), ("hips","rotation_euler",(D(14),D(5*s),0)),
            ("head","rotation_euler",(D(-10 + 4*b),0,D(-4*s))),
            ("earL","rotation_euler",(D(-14 - 10*b),0,0)), ("earR","rotation_euler",(D(-14 - 10*b),0,0)),
            ("tail1","rotation_euler",(D(-10 + 6*c),0,D(12*s))), ("tail2","rotation_euler",(0,0,D(14*math.sin(ph*2*math.pi - 0.8)))), ("tail3","rotation_euler",(0,0,D(16*math.sin(ph*2*math.pi - 1.6))))]
N = 12
act("Run", N, [(1 + i, runpose(i / N)) for i in range(N + 1)])
def idlepose(ph):
    s = math.sin(ph * 2 * math.pi)
    return [("hips","scale",(1 - 0.02*s, 1, 1 + 0.03*s)), ("head","rotation_euler",(D(2*s),0,D(5*math.sin(ph*2*math.pi*0.5)))),
            ("armL","rotation_euler",(0,0,D(4*s))), ("armR","rotation_euler",(0,0,D(-4*s))),
            ("earL","rotation_euler",(D(-6 - 8*max(0, math.sin(ph*2*math.pi*2))),0,0)), ("earR","rotation_euler",(D(-4*s),0,0)),
            ("tail1","rotation_euler",(0,0,D(14*s))), ("tail2","rotation_euler",(0,0,D(16*math.sin(ph*2*math.pi - 0.9)))), ("tail3","rotation_euler",(0,0,D(18*math.sin(ph*2*math.pi - 1.8))))]
act("Idle", 48, [(1 + i*4, idlepose(i / 12)) for i in range(13)])
jump = [("legL","rotation_euler",(D(-50),0,0)), ("legR","rotation_euler",(D(-25),0,0)), ("hips","rotation_euler",(D(6),0,0)),
        ("armL","rotation_euler",(D(-30),0,D(-70))), ("armR","rotation_euler",(D(-30),0,D(70))), ("head","rotation_euler",(D(-12),0,0)),
        ("earL","rotation_euler",(D(-35),0,0)), ("earR","rotation_euler",(D(-35),0,0)), ("tail1","rotation_euler",(D(-30),0,0)), ("tail2","rotation_euler",(D(-20),0,0))]
act("Jump", 8, [(1, jump), (9, jump)])
print("bones", len(arm_d.bones), "actions", [a.name for a in bpy.data.actions], "vgroups", len(body.vertex_groups))
