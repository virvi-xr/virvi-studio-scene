"""Rebuild Virvi Studio v3 in Blender 3.6+.
Run: blender --background --factory-startup --python build_virvi_studio.py
Inputs are included in source/. Optional -- --render also makes the previews.
All paths resolve relative to this file. No Python packages or downloads required.
"""
from pathlib import Path
import bpy, bmesh, math, sys, json
from mathutils import Vector
ROOT=Path(__file__).resolve().parent
RENDER='--render' in sys.argv

def bbox(o):
    points=[o.matrix_world@Vector(p) for p in o.bound_box]
    return Vector([min(p[i] for p in points) for i in range(3)]),Vector([max(p[i] for p in points) for i in range(3)])
def span(o,axis,low,high):
    a,b=bbox(o)
    for v in o.data.vertices:v.co[axis]=low+(v.co[axis]-a[axis])*(high-low)/(b[axis]-a[axis])
    o.data.update()
def mat(label):return next(m for m in bpy.data.materials if label in m.name)
def make_mat(name,color,metal=0,rough=.5):
    m=bpy.data.materials.new(name);m.use_nodes=True
    p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    m.diffuse_color=(*color,1);return m
def box(name,loc,size,material,parent=None,bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(material)
    if parent:o.parent=parent
    if bevel:
        mod=o.modifiers.new('Small_edge_radius','BEVEL');mod.width=bevel;mod.segments=2
        bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=mod.name)
    return o

def arch(name,y,band,depth,material):
    # Continuous inverted U: feet embedded in slab, rounded upper corners.
    outer=[(-4.275,.16),(-4.275,4.96)]
    inner=[(-4.275+band,.16),(-4.275+band,4.96)]
    for center,start in [((-3.495,4.96),180),((3.495,4.96),90)]:
        for k in range(1 if start==180 else 0,13):
            a=math.radians(start-k*90/12)
            outer.append((center[0]+.78*math.cos(a),center[1]+.78*math.sin(a)))
            inner.append((center[0]+(.78-band)*math.cos(a),center[1]+(.78-band)*math.sin(a)))
    outer.append((4.275,.16));inner.append((4.275-band,.16))
    n=len(outer);vs=[]
    for yy,pts in [(y-depth/2,outer),(y-depth/2,inner),(y+depth/2,outer),(y+depth/2,inner)]:vs += [(x,yy,z) for x,z in pts]
    faces=[]
    for a,b in [(0,n),(2*n,3*n),(0,2*n),(n,3*n)]:
        for i in range(n-1):faces.append((a+i,a+i+1,b+i+1,b+i))
    faces.extend([(0,n,3*n,2*n),(n-1,2*n-1,4*n-1,3*n-1)])
    me=bpy.data.meshes.new(name);me.from_pydata(vs,[],faces);me.update()
    o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);o.data.materials.append(material)
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free()
    return o

def door(side,hinge_x,sign,dark,glass,metal):
    root=bpy.data.objects.new('Entrance_Door_'+side,None);bpy.context.collection.objects.link(root)
    root.location=(hinge_x,-7.48,.21)
    width=1.47;height=3.17
    # Local X runs from hinge to latch; local Y is depth.
    for label,x in [('hinge',0),('latch',sign*width)]:box('Door_'+side+'_'+label+'_stile',(x,0,height/2),(.075,.10,height),dark,root,.009)
    for label,z in [('bottom',.035),('top',height-.035)]:box('Door_'+side+'_'+label+'_rail',(sign*width/2,0,z),(width+.07,.10,.09),dark,root,.009)
    box('Door_'+side+'_glass',(sign*width/2,0,height/2),(width-.07,.016,height-.14),glass,root)
    # Handle mounts physically join the glass-side frame; no floating handles.
    x=sign*(width-.13)
    box('Door_'+side+'_handle',(x,-.105,1.45),(.035,.04,.65),metal,root,.009)
    for z in [1.145,1.755]:box('Door_'+side+'_handle_mount',(x,-.055,z),(.04,.12,.04),metal,root,.005)
    for z in [.35,2.80]:box('Door_'+side+'_hinge_block',(0,0,z),(.12,.14,.15),metal,root,.008)
    root.rotation_euler.z=sign*math.radians(82)
    root['closed_rotation_z_degrees']=0;root['open_rotation_z_degrees']=sign*82
    return root

def render_views():
    s=bpy.context.scene;s.render.engine='BLENDER_EEVEE'
    s.eevee.use_gtao=True;s.eevee.gtao_distance=2;s.eevee.gtao_factor=1.15;s.eevee.use_soft_shadows=True
    s.eevee.use_bloom=True;s.eevee.bloom_intensity=.08;s.eevee.taa_render_samples=96
    s.world.use_nodes=True
    bg=next(n for n in s.world.node_tree.nodes if n.type=='BACKGROUND');bg.inputs['Color'].default_value=(.65,.68,.75,1);bg.inputs['Strength'].default_value=.7
    floor=make_mat('Preview_ground',(.16,.19,.23),rough=.85)
    box('Preview_ground',(0,0,-.16),(200,200,.2),floor)
    for name,pos,power,size,target in [('Key',(-9,-14,19),2200,12,(0,0,2)),('Fill',(14,-5,12),1700,10,(0,0,3)),('Roof_fill',(1,10,20),2500,12,(0,0,0)),('Inside',(0,-.5,6.5),600,9,(0,0,0))]:
        bpy.ops.object.light_add(type='AREA',location=pos);o=bpy.context.object;o.name='Preview_'+name;o.data.energy=power;o.data.shape='DISK';o.data.size=size;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.camera_add();cam=bpy.context.object;cam.name='Preview_Camera';s.camera=cam;cam.data.lens=45
    s.render.resolution_x=1600;s.render.resolution_y=1200;s.render.resolution_percentage=100;s.render.image_settings.file_format='PNG'
    s.view_settings.view_transform='Filmic';s.view_settings.look='Medium High Contrast';s.view_settings.exposure=.4
    for name,pos,target,scale in [('Exterior',(20,-26,13),(0,0,2.8),24),('Entrance',(7,-20,7),(0,-6,2.8),13),('Interior',(0,-6.5,3.2),(0,5,2.7),None)]:
        cam.location=pos;cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.type='ORTHO' if scale else 'PERSP'
        if scale:cam.data.ortho_scale=scale
        else:cam.data.lens=22
        s.render.filepath=str(ROOT/f'Preview_{name}.png');bpy.ops.render.render(write_still=True)
    cam.location=(20,-26,13);cam.rotation_euler=(Vector((0,0,2.8))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=24

for variant in ['Empty_Gallery','Furnished']:
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
    # Clear unused materials so each import/edit has an independent material set.
    for m in list(bpy.data.materials):
        if m.users==0:bpy.data.materials.remove(m)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'source'/f'Base_{variant}.glb'))
    # Original generator incorrectly exported smooth normals on flat box faces.
    for o in list(bpy.context.scene.objects):
        if o.type!='MESH':continue
        bpy.context.view_layer.objects.active=o
        if o.data.has_custom_normals:bpy.ops.mesh.customdata_custom_splitnormals_clear()
        for p in o.data.polygons:p.use_smooth=False
        n=o.name
        if n.startswith(('09_','10_','13_','14_','15_')):bpy.data.objects.remove(o,do_unlink=True);continue
        if n.startswith('17_'):span(o,2,.16,6.83)
        elif n.startswith(('06_','07_')):span(o,2,.16,6.85)
        elif n.startswith('08_'):span(o,1,-7.83,-7.73)
        elif n.startswith('11_'):
            a,b=bbox(o);span(o,0,-7.48,-4.22) if 'left' in n else span(o,0,4.22,7.48)
        elif n.startswith('55_'):span(o,0,5.17,5.23);span(o,2,.90,1.40)
        elif n.startswith('58_'):span(o,2,.18,.70)
        elif n.startswith('22_'):span(o,0,-4.66,4.66)
        elif n.startswith('23_'):span(o,1,-4.36,4.36)
        elif n.startswith('24_'):span(o,2,6.46,6.81)
    dark=mat('Window aluminum');stone=mat('Cream stone');light=mat('Emissive warm');glass=mat('Tinted transparent')
    # Restore the intended sRGB palette to glTF's linear color factors.
    for m in bpy.data.materials:
        if not m.use_nodes or any(k in m.name for k in ['Emissive','Embedded','Tinted']):continue
        p=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if p:
            c=p.inputs['Base Color'].default_value[:]
            p.inputs['Base Color'].default_value=tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in c[:3])+(c[3],)
    # A charcoal sign backing gives the replaceable white logo adequate contrast.
    bpy.data.objects['05_Front_fascia_logo_header__0004'].data.materials.clear()
    bpy.data.objects['05_Front_fascia_logo_header__0004'].data.materials.append(dark)
    # Transparent glass must not cast opaque shadows in the preview renderer.
    glass.blend_method='BLEND';glass.use_screen_refraction=False;glass.show_transparent_back=False;glass.use_backface_culling=False;glass.shadow_method='NONE'
    glass_bsdf=next(n for n in glass.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    glass_bsdf.inputs['Roughness'].default_value=.16
    metal=make_mat('Satin champagne door hardware',(.45,.35,.24),.75,.26)
    for side,x in [('left',-7.75),('right',7.75)]:box('Connected_upper_glazing_rail_'+side,(x,.02,6.70),(.11,14.75,.18),dark)
    arch('Main_entrance_open_bottom_stone_arch',-7.72,.26,.48,stone)
    # Light sits on the stone, runs down to the floor, and never crosses the passage.
    for side,x in [('left',-4.10),('right',4.10)]:box('Entry_arch_light_'+side,(x,-7.955,2.48),(.035,.025,4.64),light)
    box('Entry_arch_top_light',(0,-7.955,5.57),(6.99,.025,.035),light)
    # Upper and lower rails end inside the arch's side uprights.
    for z in [.235,5.21]:box('Entry_sidelight_horizontal_rail_'+str(z),(0,-7.50,z),(8.25,.10,.09),dark)
    # Remove center of floor rail so nothing crosses the walking opening.
    rail=bpy.data.objects.get('Entry_sidelight_horizontal_rail_0.235');bpy.data.objects.remove(rail,do_unlink=True)
    for side,sg in [('Left',-1),('Right',1)]:
        box('Entry_sidelight_'+side,(sg*2.79,-7.50,2.73),(2.54,.018,4.88),glass)
        box('Entry_sidelight_bottom_'+side,(sg*2.80,-7.50,.23),(2.65,.10,.10),dark)
        box('Entry_outer_mullion_'+side,(sg*4.08,-7.50,2.80),(.07,.10,5.26),dark)
        box('Entry_portal_jamb_'+side,(sg*1.55,-7.50,1.86),(.18,.24,3.40),dark,bevel=.015)
        box('Entry_upper_mullion_'+side,(sg*1.55,-7.50,4.51),(.07,.10,2.13),dark)
    box('Entry_portal_header',(0,-7.50,3.54),(3.28,.24,.25),dark,bevel=.015)
    box('Entry_header_light',(0,-7.625,3.47),(2.91,.02,.035),light)
    box('Entry_fixed_transom',(0,-7.50,4.42),(3.00,.018,1.56),glass)
    # Restrained label on a solid plaque, attached to the header.
    box('Entry_label_plaque',(0,-7.632,3.57),(.72,.018,.16),dark)
    bpy.ops.object.text_add(location=(0,-7.648,3.52),rotation=(math.pi/2,0,0));o=bpy.context.object;o.name='ENTRY_sign';o.data.body='ENTRY';o.data.align_x='CENTER';o.data.size=.12;o.data.space_character=1.3;o.data.extrude=.001;o.data.materials.append(light);bpy.ops.object.convert(target='MESH')
    door('Left',-1.46,1,dark,glass,metal);door('Right',1.46,-1,dark,glass,metal)
    box('Entry_inset_welcome_mat',(0,-6.65,.218),(2.70,.90,.015),dark,bevel=.006)
    # Replaceable sign texture retains the material names from the original pack.
    img=bpy.data.images.load(str(ROOT/'virvi_brand_texture.png'),check_existing=True)
    for material in bpy.data.materials:
        if 'Embedded Virvi sign' in material.name:
            for n in material.node_tree.nodes:
                if n.type=='TEX_IMAGE':n.image=img
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
    for o in meshes:o['Virvi_revision']='3.0'
    bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.context.scene.objects:o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(ROOT/f'Virvi_Studio_16x16_{variant}.glb'),export_format='GLB',use_selection=True,export_yup=True,export_extras=True)
    if variant=='Furnished':
        if RENDER:render_views()
        bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Virvi_Studio.blend'))
print('BUILD COMPLETE: Virvi Studio v3')
