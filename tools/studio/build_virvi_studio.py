"""Generate a lightweight Decentraland-ready Virvi design studio GLB.

Requires: trimesh, numpy, pillow
Coordinates: authored in Z-up, converted to glTF 2.0 Y-up on export.
Footprint: exactly 16 x 16 m; gallery frames intentionally blank.
"""
from __future__ import annotations
import math
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFont
from trimesh.visual.material import PBRMaterial
from trimesh.visual.texture import TextureVisuals

OUT = Path('/mnt/data')
OUT.mkdir(exist_ok=True)

# Colors are sRGB uint8 RGBA, with float emissive factors where needed.
MATS = {
    'white_concrete': PBRMaterial(name='Warm white architectural plaster', baseColorFactor=[215, 207, 204, 255], metallicFactor=0.02, roughnessFactor=0.88),
    'pale_concrete': PBRMaterial(name='Cream stone exterior', baseColorFactor=[234, 225, 219, 255], metallicFactor=0.02, roughnessFactor=0.77),
    'floor': PBRMaterial(name='Polished pale stone', baseColorFactor=[193, 179, 178, 255], metallicFactor=0.12, roughnessFactor=0.35),
    'gallery': PBRMaterial(name='Gallery wall lavender taupe', baseColorFactor=[184, 176, 188, 255], metallicFactor=0.03, roughnessFactor=0.91),
    'blank_panel': PBRMaterial(name='Blank gallery display panel NO ARTWORK', baseColorFactor=[226, 220, 225, 255], metallicFactor=0.0, roughnessFactor=0.66),
    'frame': PBRMaterial(name='Gallery thin metallic frame', baseColorFactor=[97, 83, 105, 255], metallicFactor=0.65, roughnessFactor=0.30),
    'dark_frame': PBRMaterial(name='Window aluminum mullion charcoal', baseColorFactor=[76, 72, 80, 255], metallicFactor=0.68, roughnessFactor=0.30),
    'glass': PBRMaterial(name='Tinted transparent architectural glass', baseColorFactor=[185, 204, 222, 45], metallicFactor=0.02, roughnessFactor=0.06, alphaMode='BLEND', doubleSided=True),
    'warm_light': PBRMaterial(name='Emissive warm white LED', baseColorFactor=[255, 232, 218, 255], emissiveFactor=[1.0, 0.75, 0.57], metallicFactor=0.0, roughnessFactor=0.38, doubleSided=True),
    'violet_light': PBRMaterial(name='Emissive lavender LED', baseColorFactor=[202, 153, 255, 255], emissiveFactor=[0.72, 0.34, 1.0], metallicFactor=0.0, roughnessFactor=0.30, doubleSided=True),
    'lilac_stone': PBRMaterial(name='Soft lilac reception stone', baseColorFactor=[204, 193, 204, 255], metallicFactor=0.12, roughnessFactor=0.55),
    'lounge': PBRMaterial(name='Pale taupe lounge upholstery', baseColorFactor=[219, 207, 204, 255], metallicFactor=0, roughnessFactor=0.96),
    'rug': PBRMaterial(name='Gray lilac woven rug', baseColorFactor=[142, 132, 146, 255], metallicFactor=0, roughnessFactor=1),
    'plant': PBRMaterial(name='Planter green foliage', baseColorFactor=[85, 120, 81, 255], metallicFactor=0, roughnessFactor=0.95),
    'petal': PBRMaterial(name='Low poly purple flowering canopy', baseColorFactor=[167, 103, 180, 255], metallicFactor=0, roughnessFactor=0.94),
    'petal_light': PBRMaterial(name='Low poly lilac blossoms', baseColorFactor=[211, 147, 212, 255], metallicFactor=0, roughnessFactor=0.94),
    'wood': PBRMaterial(name='Muted tree trunk', baseColorFactor=[125, 100, 96, 255], metallicFactor=0, roughnessFactor=1),
    'screen': PBRMaterial(name='Monitor display muted lilac', baseColorFactor=[68, 53, 87, 255], emissiveFactor=[0.17, 0.08, 0.30], metallicFactor=0.03, roughnessFactor=0.40),
}

FRONT = -7.78
BACK = 7.58
ROOF = 7.05
SCENES = {'full': trimesh.Scene(), 'shell': trimesh.Scene()}
counts = {'full': 0, 'shell': 0}


def emit(mesh, name, material, level='both'):
    """Add a mesh into one or both scene variants, converting to GLB Y-up."""
    mesh = mesh.copy()
    mesh.visual = TextureVisuals(material=MATS[material] if isinstance(material, str) else material)
    # rotation maps the original Z-up height to glTF Y-up height.
    mesh.apply_transform(trimesh.transformations.rotation_matrix(-math.pi/2, [1, 0, 0]))
    variants = ['full', 'shell'] if level == 'both' else [level]
    for variant in variants:
        # Names are intentionally descriptive for downstream editing.
        SCENES[variant].add_geometry(mesh, geom_name=f'{name}__{variant}', node_name=f'{name}__{counts[variant]:04d}')
        counts[variant] += 1


def box(name, center, size, material, level='both'):
    mesh = trimesh.creation.box(extents=size)
    mesh.apply_translation(center)
    emit(mesh, name, material, level)


def cylinder(name, center, radius, height, material, sections=16, level='full'):
    mesh = trimesh.creation.cylinder(radius=radius, height=height, sections=sections)
    mesh.apply_translation(center)
    emit(mesh, name, material, level)


def rounded_rect_points(width, height, radius, center_x=0.0, center_z=0.0, steps=10):
    r = max(0.0001, min(radius, width * 0.49, height * 0.49))
    points = []
    corners = [
        (width/2-r, -height/2+r, -90, 0),
        (width/2-r, height/2-r, 0, 90),
        (-width/2+r, height/2-r, 90, 180),
        (-width/2+r, -height/2+r, 180, 270),
    ]
    for x,z,a0,a1 in corners:
        for a in np.linspace(a0, a1, steps, endpoint=False):
            a = math.radians(float(a))
            points.append((center_x+x+r*math.cos(a), center_z+z+r*math.sin(a)))
    return np.array(points)


def rounded_rect_ring(name, center_x, center_z, y, width, height, radius, band, depth, material, level='both'):
    """Closed rectangular annular arch, flush with vertical XZ facades."""
    outer = rounded_rect_points(width, height, radius, center_x, center_z)
    inner = rounded_rect_points(width-2*band, height-2*band, radius-band, center_x, center_z)
    N = len(outer)
    # Four contours: outer front, inner front, outer back, inner back.
    verts = np.vstack([
        np.column_stack([outer[:,0], np.full(N,y-depth/2), outer[:,1]]),
        np.column_stack([inner[:,0], np.full(N,y-depth/2), inner[:,1]]),
        np.column_stack([outer[:,0], np.full(N,y+depth/2), outer[:,1]]),
        np.column_stack([inner[:,0], np.full(N,y+depth/2), inner[:,1]]),
    ])
    faces=[]
    def join(a,b,flip=False):
        for i in range(N):
            j=(i+1)%N
            if flip:
                faces.extend([[a+i,a+j,b+j],[a+i,b+j,b+i]])
            else:
                faces.extend([[a+i,b+j,a+j],[a+i,b+i,b+j]])
    join(0,N); join(2*N,3*N,True); join(0,2*N,True); join(N,3*N)
    emit(trimesh.Trimesh(vertices=verts,faces=faces,process=False), name, material, level)


def led_strip(name, x1, y1, z1, x2, y2, z2, thickness=0.045, material='warm_light', level='both'):
    start = np.array([x1,y1,z1],float); end=np.array([x2,y2,z2],float)
    direction=end-start; length=np.linalg.norm(direction)
    if length < 1e-5: return
    mesh = trimesh.creation.box(extents=(thickness, thickness, length))
    T = trimesh.geometry.align_vectors([0,0,1], direction/length)
    if T is None: T = np.eye(4)
    mesh.apply_transform(T)
    mesh.apply_translation((start+end)/2)
    emit(mesh, name, material, level)


def plane(name, corners, material, level='both', uvs=None):
    # corners ordered bottom-left,bottom-right,top-right,top-left in intended view.
    vertices=np.asarray(corners,dtype=float)
    faces=np.array([[0,1,2],[0,2,3]])
    mesh=trimesh.Trimesh(vertices=vertices,faces=faces,process=False)
    if uvs is not None:
        mesh.visual=TextureVisuals(uv=np.asarray(uvs,float), material=material)
        mesh.apply_transform(trimesh.transformations.rotation_matrix(-math.pi/2, [1,0,0]))
        variants = ['full','shell'] if level=='both' else [level]
        for v in variants:
            SCENES[v].add_geometry(mesh,geom_name=f'{name}__{v}',node_name=f'{name}__{counts[v]:04d}')
            counts[v] += 1
    else:
        emit(mesh, name, material, level)


def create_sign_image():
    W,H=1024,320
    im=Image.new('RGBA',(W,H),(0,0,0,0))
    d=ImageDraw.Draw(im)
    font_candidates=['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf','/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf']
    font_path=next(p for p in font_candidates if Path(p).exists())
    large=ImageFont.truetype(font_path,89)
    small=ImageFont.truetype(font_path,29)
    glow=(255,243,249,255)
    # Minimal bespoke asymmetric V marque, matching the reference renders.
    d.line([(465,37),(496,78),(521,34)], fill=glow, width=14, joint='curve')
    d.line([(521,34),(541,19)],fill=(211,158,253,255),width=9,joint='curve')
    def letterspaced(t, font, spacing, y):
        widths=[d.textbbox((0,0),c,font=font)[2] for c in t]
        total=sum(widths)+spacing*(len(t)-1)
        x=(W-total)/2
        for c,cw in zip(t,widths):
            d.text((x,y),c,font=font,fill=glow,stroke_width=0)
            x+=cw+spacing
    letterspaced('VIRVI',large,26,99)
    letterspaced('DESIGN STUDIO',small,12,230)
    d.line([(130,253),(286,253)], fill=(236,207,241,226),width=3)
    d.line([(737,253),(892,253)], fill=(236,207,241,226),width=3)
    return im

SIGN_IMG = create_sign_image()
SIGN_MAT = PBRMaterial(name='Embedded Virvi sign text (transparent, not gallery art)',baseColorFactor=[255,255,255,255],baseColorTexture=SIGN_IMG, emissiveTexture=SIGN_IMG, emissiveFactor=[0.84,0.75,0.9],metallicFactor=0,roughnessFactor=0.9,alphaMode='BLEND',doubleSided=True)


def logo_billboard(name, width, height, xc, zc, y, level='both'):
    plane(name,[
        [xc-width/2,y,zc-height/2], [xc+width/2,y,zc-height/2],
        [xc+width/2,y,zc+height/2], [xc-width/2,y,zc+height/2],
    ],SIGN_MAT,level,uvs=[[0,0],[1,0],[1,1],[0,1]])

# ----------------------- Architectural shell ---------------------------
box('01_Polished_floor_slab', (0,0,0.105), (16.0,16.0,0.21), 'floor')
box('02_Parapet_roof_primary', (0,0,7.02), (16.0,16.0,0.26), 'pale_concrete')
box('03_Ceiling_soffit', (0,0,6.80), (15.7,15.7,0.085), 'white_concrete')
# Rear/gallery solid wall (occupies the very back of the parcel).
box('04_Rear_structural_wall', (0,7.73,3.53), (15.58,0.34,6.80), 'white_concrete')
# Front facade with a strong high solid header and thin corner piers.
box('05_Front_fascia_logo_header', (0,-7.69,6.17), (15.70,0.32,1.30), 'pale_concrete')
for side,x in [('left',-7.62),('right',7.62)]:
    box(f'06_Front_{side}_corner_pier',(x,-7.53,3.35),(.29,.53,6.55),'pale_concrete')
    box(f'07_Rear_{side}_corner_pier',(x,7.50,3.35),(.29,.53,6.55),'pale_concrete')
    box(f'08_Front_{side}_vertical_light',(x-0.12 if x>0 else x+0.12,-7.855,3.65),(.033,.025,4.98),'warm_light')

# High-ceilinged front portal: same rounded rectangle seen in the original render.
rounded_rect_ring('09_Main_entrance_stone_round_arch', 0, 3.02, -7.72, 8.55,5.44,0.78, 0.26,0.48,'pale_concrete')
rounded_rect_ring('10_Main_entrance_luminous_arch_inlay',0,3.02,-7.972,8.13,5.02,0.64,0.037,0.035,'warm_light')

# Transparent front glazing; leave the two central door leaves visually obvious.
for label,x0,x1 in [('wing_left',-7.48,-4.38),('wing_right',4.38,7.48)]:
    plane(f'11_Front_{label}_glazing', [[x0,-7.56,.22],[x1,-7.56,.22],[x1,-7.56,5.48],[x0,-7.56,5.48]], 'glass')
    box(f'12_Front_{label}_transom',( (x0+x1)/2,-7.58,5.39),(x1-x0,.075,.07),'dark_frame')
for label,x0,x1 in [('glass_left',-3.90,-1.42),('door_left',-1.42,0),('door_right',0,1.42),('glass_right',1.42,3.90)]:
    plane(f'13_Entry_{label}',[[x0,-7.49,.24],[x1,-7.49,.24],[x1,-7.49,5.14],[x0,-7.49,5.14]],'glass')
for x in [-3.94,-1.42,0,1.42,3.94]:
    box(f'14_Door_mullion_{x:.2f}',(x,-7.50,2.65),(.048,.075,4.96),'dark_frame')
for x in [-.30,.30]:
    box(f'15_Door_pull_handle_{x:.2f}',(x,-7.58,1.72),(.05,.11,1.0),'warm_light')

# Continuous full-height side curtain walls, with fine minimalist mullions.
for side,x in [('left',-7.75),('right',7.75)]:
    for j in range(5):
        ya=-7.27+j*2.92
        yb=min(7.36,ya+2.92)
        # Side glazing as plane x=const, no wall behind it.
        plane(f'16_{side}_glass_bay_{j}',[[x,ya,.21],[x,yb,.21],[x,yb,6.63],[x,ya,6.63]],'glass')
    for j in range(6):
        y=-7.27+j*2.92
        y=min(y,7.35)
        box(f'17_{side}_vertical_mullion_{j}',(x,y,3.42),(.070,.085,6.44),'dark_frame')
    box(f'18_{side}_upper_transom',(x,.02,5.28),(.075,14.67,.065),'dark_frame')
    box(f'19_{side}_base_glazing_rail',(x,.02,.25),(.073,14.67,.084),'dark_frame')

# Roof and interior light outlining the square ceiling.
for side,val in [('south',-7.86),('north',7.86)]:
    box(f'20_Roofline_LED_{side}',(0,val,6.97),(15.80,.045,.04),'warm_light')
for side,val in [('west',-7.86),('east',7.86)]:
    box(f'21_Roofline_LED_{side}',(val,0,6.97),(.045,15.80,.04),'warm_light')
for y in [-4.3,4.3]:
    box(f'22_Suspended_ceiling_light_horizontal_{y:.1f}',(0,y,6.48),(9.2,.065,.060),'warm_light')
for x in [-4.6,4.6]:
    box(f'23_Suspended_ceiling_light_vertical_{x:.1f}',(x,0,6.48),(.060,8.60,.060),'warm_light')
for x,y in [(-4.6,-4.3),(-4.6,4.3),(4.6,-4.3),(4.6,4.3)]:
    box(f'24_Suspended_light_hanger_{x:.1f}_{y:.1f}',(x,y,6.63),(.025,.025,.34),'dark_frame')

# The *empty* gallery wall, designed for adding user-provided artwork later.
box('25_Gallery_feature_wall_background',(0,7.486,3.32),(13.92,.095,5.52),'gallery')
rounded_rect_ring('26_Gallery_niche_cream_arch',0,3.35,7.365,14.25,5.82,.71,.13,.12,'pale_concrete')
rounded_rect_ring('27_Gallery_niche_warm_LED',0,3.35,7.275,14.02,5.59,.64,.033,.035,'warm_light')
for i,x in enumerate([-5.10,-1.70,1.70,5.10],start=1):
    # No image textures here: plain blank, replaceable solid-color panels.
    box(f'28_Gallery_blank_frame_{i}',(x,7.240,2.96),(2.87,.11,3.38),'frame')
    box(f'29_Gallery_EMPTY_display_surface_{i}',(x,7.157,2.96),(2.66,.055,3.18),'blank_panel')
    box(f'30_Gallery_panel_top_spot_{i}',(x,7.085,4.65),(2.60,.038,.038),'warm_light')
box('31_Gallery_low_bench',(0,6.96,.45),(12.1,.72,.40),'lilac_stone')
box('32_Gallery_bench_led',(0,6.575,.248),(11.8,.045,.03),'violet_light')
logo_billboard('33_Exterior_front_VIRVI_brand',4.5,1.34,0,6.15,-7.870)
logo_billboard('34_Interior_gallery_VIRVI_brand',3.45,.99,0,5.52,7.149)

# Long, subtle floor accent grooves at interior perimeter.
for x in [-7.12,7.12]:
    box(f'35_Floor_accents_side_{x:.2f}',(x,0,.218),(.028,13.95,.012),'warm_light')
for y in [-6.93,6.93]:
    box(f'36_Floor_accents_front_rear_{y:.2f}',(0,y,.218),(14.15,.028,.012),'warm_light')

# -------------------- Furnishings (full version) -----------------------
# Left reception counter, angled profile suggested with a minimalist stack.
box('40_Reception_counter_base',(-5.25,-4.25,.68),(3.2,.93,.91),'pale_concrete','full')
box('41_Reception_counter_top',(-5.25,-4.25,1.16),(3.45,1.15,.12),'lilac_stone','full')
box('42_Reception_counter_lit_edge',(-5.25,-4.85,.85),(3.25,.045,.037),'warm_light','full')
box('43_Reception_counter_light_plinth',(-5.25,-4.25,.24),(3.10,.76,.035),'violet_light','full')
# Central circular lounge, no photos or graphics.
box('44_Lounge_rug',(0,.15,.226),(6.6,5.25,.022),'rug','full')
cylinder('45_Round_lounge_table',(0,.15,.53),1.10,.57,'lilac_stone',40,'full')
cylinder('46_Lounge_table_glowing_lower_ring',(0,.15,.277),1.145,.048,'violet_light',40,'full')
for i,(x,y) in enumerate([(-2.1,1.2),(2.13,1.15),(0,-1.85)],1):
    cylinder(f'47_Lounge_pouf_{i}',(x,y,.48),.59,.52,'lounge',24,'full')
# Right creative workstations, screens blank but tinted softly luminous.
box('50_Creator_workbench_top',(5.53,-.75,.89),(2.15,5.20,.13),'pale_concrete','full')
for y in [-2.74,1.23]:
    box(f'51_Workbench_leg_{y:.2f}',(5.53,y,.50),(1.77,.12,.77),'dark_frame','full')
box('52_Workbench_underside_LED',(4.45,-.75,.84),(.043,5.03,.04),'violet_light','full')
for idx,y in enumerate([-2.3,-.75,.80],1):
    # Screen faces toward center from the right-side workbench. No displayed images.
    box(f'53_Computer_monitor_{idx}',(5.2,y,1.59),(.07,1.01,.63),'frame','full')
    box(f'54_Computer_monitor_blank_screen_{idx}',(5.157,y,1.59),(.018,.91,.53),'screen','full')
    box(f'55_Computer_monitor_stand_{idx}',(5.30,y,1.14),(.065,.065,.38),'dark_frame','full')
    cylinder(f'56_Workchair_seat_{idx}',(3.95,y,.69),.41,.14,'lounge',16,'full')
    # back on the far side of the seat from the desk, so a sitter faces the monitor (was 4.35, the desk side)
    box(f'57_Workchair_back_{idx}',(3.55,y,1.13),(.12,.78,.74),'lounge','full')
    cylinder(f'58_Workchair_base_{idx}',(3.95,y,.45),.08,.38,'dark_frame',12,'full')

# Two low polygon decorative blossom trees, kept *inside* the parcel.
for side,x in [('left',-6.05),('right',6.08)]:
    y=4.35
    box(f'60_Planter_{side}',(x,y,.50),(1.02,1.02,.82),'lilac_stone','full')
    cylinder(f'61_Tree_trunk_{side}',(x,y,1.82),.09,1.84,'wood',7,'full')
    for j,(dx,dy,dz,r) in enumerate([(-.46,.1,2.6,.56),(.46,.1,2.68,.57),(0,-.31,2.94,.61),(0,.43,2.91,.58),(0,0,3.36,.54)]):
        m=trimesh.creation.icosphere(subdivisions=0,radius=r)
        m.apply_translation((x+dx,y+dy,dz))
        emit(m,f'62_{side}_Lavender_canopy_cluster_{j}','petal' if j%2 else 'petal_light','full')

for variant in SCENES:
    SCENES[variant].metadata={
        'model':'Virvi Design Studio 16x16m',
        'units':'meters',
        'coordinate_system':'glTF Y-up',
        'footprint_m':[16,16],
        'height_m':7.15,
        'gallery_panels':'FOUR EMPTY non-photographic plain panels. User may add art.',
        'version':variant,
        'target':'Decentraland SDK7',
    }
    path=OUT/('virvi_design_studio_16x16.glb' if variant=='full' else 'virvi_design_studio_shell_16x16.glb')
    path.write_bytes(SCENES[variant].export(file_type='glb', include_normals=True))
    print(variant,path,'size_kb',round(path.stat().st_size/1024,1), 'nodes',counts[variant], 'bounds',SCENES[variant].bounds.tolist())

SIGN_IMG.save(OUT/'virvi_brand_texture.png')
print('done')
