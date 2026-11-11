"""Run with Blender: blender -b --factory-startup --python verify_models.py"""
from pathlib import Path
import bpy,json,math,hashlib
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parent
report={}
for variant in ['Furnished','Empty_Gallery']:
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
    path=ROOT/f'Virvi_Studio_16x16_{variant}.glb'
    bpy.ops.import_scene.gltf(filepath=str(path))
    objs=[o for o in bpy.context.scene.objects if o.type=='MESH'];dg=bpy.context.evaluated_depsgraph_get()
    trees={o:BVHTree.FromObject(o,dg) for o in objs}
    def inside(o,p):
        loc=o.matrix_world.inverted()@p;direction=Vector((.371,.529,.763)).normalized();hits=0
        for _ in range(100):
            hit,normal,idx,dist=trees[o].ray_cast(loc,direction)
            if hit is None:break
            hits+=1;loc=hit+direction*.00001
        return hits%2==1
    def endpoints(o):
        # Long dimension is local Z for every vertical support, including hinged door parts.
        b=[Vector(p) for p in o.bound_box];lo=Vector([min(v[i] for v in b) for i in range(3)]);hi=Vector([max(v[i] for v in b) for i in range(3)])
        for z in [lo.z+.005,hi.z-.005]:
            p=(lo+hi)*.5;p.z=z;yield o.matrix_world@p
    bars=[o for o in objs if o.name.startswith(('17_','24_','55_','58_','61_','08_','Entry_outer_mullion','Entry_upper_mullion','Entry_portal_jamb','Entry_arch_light')) or (o.name.startswith('Door_') and (o.name.endswith('_stile') or o.name.endswith('_handle')))]
    errors=[]
    for bar in bars:
        for p in endpoints(bar):
            if not any(inside(o,p) for o in objs if o!=bar):errors.append(bar.name)
    assert not errors,('Detached bar ends',errors)
    doors=[o for o in bpy.context.scene.objects if o.name in ['Entrance_Door_Left','Entrance_Door_Right']]
    assert len(doors)==2 and all(len(o.children)==10 for o in doors),'Door hierarchy incomplete'
    assert all(abs(abs(o.matrix_world.to_euler().z)-math.radians(82))<.001 for o in doors),'Doors not open'
    # Test a 2 m-wide, 2.4 m-high path through the doorway from outside to inside.
    passage=[]
    for x in [-1,-.5,0,.5,1]:
        for y in [-8,-7.8,-7.6,-7.4,-7.2,-7,-6.8,-6.6,-6.4,-6.2,-6,-5.8]:
            for z in [.30,1,1.8,2.6]:
                p=Vector((x,y,z))
                passage.extend(o.name for o in objs if inside(o,p))
    assert not passage,('Blocked doorway',set(passage))
    pts=[o.matrix_world@Vector(p) for o in objs for p in o.bound_box]
    dims=[max(p[i] for p in pts)-min(p[i] for p in pts) for i in range(3)]
    assert abs(dims[0]-16)<.001 and abs(dims[1]-16)<.001 and abs(dims[2]-7.15)<.001,dims
    assert len([o for o in objs if 'EMPTY_display_surface' in o.name])==4
    assert not any(o.name.startswith('Preview_') for o in objs)
    for o in objs:
        assert all(math.isfinite(v) for vert in o.data.vertices for v in vert.co)
    triangles=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in objs)
    report[variant]={'size_bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'triangles':triangles,'dimensions_m':dims,'bar_endpoints_checked':len(bars)*2,'door_leaf_count':2,'doorway_clear_width_tested_m':2,'doorway_clear_height_tested_m':2.4,'gallery_panels':4,'result':'PASS'}
    print(variant,report[variant])
(ROOT/'VERIFICATION.json').write_text(json.dumps(report,indent=2))
print('ALL MODEL CHECKS PASSED')
