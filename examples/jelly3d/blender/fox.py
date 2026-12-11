import bpy, bmesh, math
from mathutils import Vector, Euler
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
for coll in (bpy.data.meshes, bpy.data.armatures, bpy.data.actions, bpy.data.lights):
    for b in list(coll): coll.remove(b)
def lin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return [x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4 for x in c]
def ss(a,b,x): t=max(0,min(1,(x-a)/(b-a))); return t*t*(3-2*t)
def mix(a,b,t): return [a[i]+(b[i]-a[i])*t for i in range(3)]
def pbr(name, col, rough=0.5, coat=0.0, emit=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes=True
    b = next(n for n in m.node_tree.nodes if n.type=="BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value=(*lin(col),1); b.inputs["Roughness"].default_value=rough
    if "Coat Weight" in b.inputs: b.inputs["Coat Weight"].default_value=coat
    if emit: b.inputs["Emission Color"].default_value=(*lin(col),1); b.inputs["Emission Strength"].default_value=emit
    return m
# review lighting (not exported)
w = bpy.context.scene.world or bpy.data.worlds.new("W"); bpy.context.scene.world = w; w.use_nodes = True
bg = next(n for n in w.node_tree.nodes if n.type=="BACKGROUND"); bg.inputs[0].default_value = (*lin('bfe3ff'),1); bg.inputs[1].default_value = 0.9
sun = bpy.data.objects.new("ReviewSun", bpy.data.lights.new("ReviewSun", 'SUN')); sun.data.energy = 3.5; sun.rotation_euler = (math.radians(50), 0, math.radians(-35)); bpy.context.collection.objects.link(sun)
P = PARAMS
blobs = []
def blob(c, s, rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=c, segments=32, ring_count=16)
    o = bpy.context.object; o.scale = s; o.rotation_euler = Euler([math.radians(a) for a in rot]); blobs.append(o)
blob((0,0,0.5), (0.3,0.27,0.36)); blob((0,-0.05,0.62), (0.23,0.2,0.22))
blob((0,0.02,1.12), (0.56,0.47,0.44)); blob((0,-0.33,1.0), (0.25,0.22,0.16))
for sx in (-1,1):
    blob((sx*0.47,-0.02,0.96), (0.22,0.14,0.12), (0,sx*-32,0))
    blob((sx*0.15,0.0,0.24), (0.13,0.13,0.2)); blob((sx*0.16,-0.08,0.07), (0.12,0.18,0.075))
    blob((sx*0.3,-0.05,0.56), (0.085,0.085,0.19), (0,sx*-28,0))
for c,r in P['tail']: blob(c, (r, r, r*0.95))
for o in blobs: o.select_set(True)
bpy.context.view_layer.objects.active = blobs[0]; bpy.ops.object.join()
body = bpy.context.object; body.name = "FoxBody"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
rm = body.modifiers.new("r","REMESH"); rm.mode='VOXEL'; rm.voxel_size=0.018
sm = body.modifiers.new("s","LAPLACIANSMOOTH"); sm.lambda_factor=1.2; sm.iterations=12
bpy.ops.object.modifier_apply(modifier="r"); bpy.ops.object.modifier_apply(modifier="s")
tx = bpy.data.textures.get("clayN") or bpy.data.textures.new("clayN", 'CLOUDS'); tx.noise_scale = P.get('clayScale', 0.09); tx.noise_depth = 1
dp = body.modifiers.new("c","DISPLACE"); dp.texture = tx; dp.strength = P.get('clay', 0.012); dp.mid_level = 0.5
sm2 = body.modifiers.new("s2","SMOOTH"); sm2.factor = 0.5; sm2.iterations = 2
bpy.ops.object.modifier_apply(modifier="c"); bpy.ops.object.modifier_apply(modifier="s2")
dc = body.modifiers.new("d","DECIMATE"); dc.ratio = P.get("dec", 0.3); bpy.ops.object.modifier_apply(modifier="d")
bpy.ops.object.shade_smooth()
me = body.data
OR, OR2, CR, DK, WH, PK = lin('ff8a3a'), lin('e2612a'), lin('fff2df'), lin('3b2a3a'), lin('fffaf2'), lin('ffc4bc')
ca = me.color_attributes.new("Col", 'BYTE_COLOR', 'POINT')
tipc = Vector(P['tail'][-1][0]); tip_r = P['tipR']
for v in me.vertices:
    x,y,z = v.co
    tail = ss(0.18, 0.3, y) * ss(0.25, 0.4, (Vector((x,y,z)) - Vector((0,0,0.6))).length)
    c = mix(OR, OR2, ss(0.0, 0.4, y) * 0.6)
    face = ss(-0.22, -0.36, y) * ss(1.16, 1.04, z) * ss(0.36, 0.2, abs(x)) * ss(0.84, 0.92, z)
    chest = ss(-0.12, -0.25, y) * ss(0.82, 0.7, z) * ss(0.22, 0.1, abs(x)) * ss(0.3, 0.42, z)
    cheek = ss(0.42, 0.58, abs(x)) * ss(1.08, 0.96, z) * ss(0.84, 0.92, z) * (1 - tail)
    c = mix(c, CR, max(face, chest, cheek))
    c = mix(c, WH, ss(tip_r, tip_r*0.55, (Vector((x,y,z)) - tipc).length))
    c = mix(c, DK, ss(0.13, 0.06, z) * 0.9)
    c = mix(c, DK, ss(0.33, 0.4, abs(x)) * ss(0.48, 0.4, z) * ss(0.28, 0.38, z) * 0.85 * (1 - tail))
    ca.data[v.index].color = (*c, 1)
me.color_attributes.active_color = ca
fur = bpy.data.materials.get("fur") or bpy.data.materials.new("fur"); fur.use_nodes=True; nt = fur.node_tree
b = next(n for n in nt.nodes if n.type=="BSDF_PRINCIPLED")
if not any(n.type=="VERTEX_COLOR" for n in nt.nodes):
    a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name="Col"; nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
b.inputs["Roughness"].default_value = 0.55
if "Sheen Weight" in b.inputs: b.inputs["Sheen Weight"].default_value = 0.3
me.materials.clear(); me.materials.append(fur)
HC = Vector((0, 0.02, 1.1))
def surf(x, z):
    o = Vector((x*2.5, -2.0, HC.z + (z-HC.z)*2.5)); d = (Vector((x, 0, z)) - o).normalized()
    ok, loc, n, i = body.ray_cast(o, d)
    if not ok: ok, loc, n, i = body.ray_cast(Vector((x, -2, z)), Vector((0, 1, 0)))
    return loc, n
parts = []
for sx in (-1, 1):
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=P['earR'], radius2=0.0, depth=P['earH'])
    e = bpy.context.object; e.name = "ear" + ("L" if sx>0 else "R"); e.scale = (1, 0.45, 1)
    sub = e.modifiers.new("s","SUBSURF"); sub.levels = 2; bpy.ops.object.modifier_apply(modifier="s")
    bpy.ops.object.transform_apply(scale=True)
    em = e.data; eca = em.color_attributes.new("Col",'BYTE_COLOR','POINT')
    for v in em.vertices:
        zt = (v.co.z + P['earH']/2) / P['earH']
        c = mix(OR, DK, ss(0.55, 0.78, zt))
        inner = ss(-0.02, -0.06, v.co.y) * ss(0.78, 0.4, zt) * ss(P['earR']*0.7, P['earR']*0.3, abs(v.co.x))
        ca2 = mix(c, PK, inner); eca.data[v.index].color = (*ca2, 1)
    em.materials.append(fur); bpy.ops.object.shade_smooth()
    e.location = (sx*0.3, 0.05, 1.48 + P['earH']*0.15); e.rotation_euler = (math.radians(-6), math.radians(sx*22), 0); parts.append(e)
eyeM = pbr("eye", '1c1424', 0.06, 1.0); glint = pbr("glint", 'ffffff', 0.3, 0, 5.0)
blushM = pbr("blush", 'ff8fa8', 0.8); noseM = pbr("nose", '231722', 0.15, 1.0)
def sph(name, loc, r, m, sc=(1,1,1), seg=24):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=seg, ring_count=seg//2)
    o = bpy.context.object; o.name = name; o.scale = sc; o.data.materials.append(m); bpy.ops.object.shade_smooth(); parts.append(o); return o
for sx in (-1, 1):
    p, n = surf(sx*0.2, 1.14)
    e = sph("eye", p - n*0.01, 0.1, eyeM, (0.8, 1.1, 0.42)); e.rotation_euler = n.to_track_quat('Z','Y').to_euler()
    sph("glint", p + n*0.032 + Vector((sx*0.03, 0, 0.04)), 0.028, glint, (1,1,1), 12)
    sph("glint2", p + n*0.03 + Vector((-sx*0.022, 0, -0.035)), 0.013, glint, (1,1,1), 10)
    pb, nb = surf(sx*0.33, 1.02)
    bl = sph("blush", pb, 0.075, blushM, (1, 0.6, 0.22)); bl.rotation_euler = nb.to_track_quat('Z','Y').to_euler()
pn, nn = surf(0, 1.05); sph("nose", pn + nn*0.012, 0.055, noseM, (1.25, 0.85, 0.9))
pm, nm = surf(0, 0.96)
bpy.ops.mesh.primitive_torus_add(major_radius=0.045, minor_radius=0.01, major_segments=24, minor_segments=6, location=(0,0,0))
mo = bpy.context.object; mo.name = "mouth"
bm = bmesh.new(); bm.from_mesh(mo.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y > 0.005], context='VERTS'); bm.to_mesh(mo.data); bm.free()
mo.rotation_euler = (math.radians(90), 0, 0); mo.location = pm + nm*0.005; mo.data.materials.append(noseM); bpy.ops.object.shade_smooth(); parts.append(mo)
print("ok tris", sum(len(p.vertices)-2 for p in me.polygons))
