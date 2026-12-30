"""The broken plans `cadPdf.test.ts` converts (José 29/12: a Civil 3D DWG failed to convert).

Each file has one family of faults that real DWG/DXF files carry, most of them what LibreDWG leaves when it maps a
Civil 3D or Map drawing. Run with the ezdxf venv: `~/.obrix-cad/bin/python3 -I make_cad_fixtures.py <folder>`.
"""
import sys
from pathlib import Path

import ezdxf

FOLDER = Path(sys.argv[1])


def floor_plan(msp, width=12000, depth=7000):
    """A small plan, wider than tall: it prints on a sideways A3."""
    msp.add_polyline2d([(0, 0), (width, 0), (width, depth), (0, depth)], close=True)
    msp.add_line((width / 2, 0), (width / 2, depth))
    msp.add_circle((width / 4, depth / 2), 600)


def tall_plan(msp):
    """Taller than wide: it prints on an upright A3, unless something stretches the extents sideways."""
    for step in range(60):
        msp.add_line((0, step * 500), (4000, step * 500))
    msp.add_lwpolyline([(0, 0), (4000, 0), (4000, 30000), (0, 30000)], close=True)


def broken_references():
    """Civil 3D through LibreDWG: DSTYLE handles that land on an XRECORD, and names of tables that are not there."""
    doc = ezdxf.new("R2018", setup=["styles", "dimstyles"])
    msp = doc.modelspace()
    floor_plan(msp)
    leftover = doc.objects.add_xrecord(doc.rootdict.dxf.handle)
    leftover.reset([(1, "civil3d-leftover")])
    bad_override = [(1000, "DSTYLE"), (1002, "{"), (1070, 340), (1005, leftover.dxf.handle), (1070, 341), (1005, leftover.dxf.handle), (1002, "}")]
    msp.add_leader([(3000, 3000), (4500, 4200), (6000, 4200)]).set_xdata("ACAD", bad_override)
    dimension = msp.add_linear_dim(base=(0, -900), p1=(0, 0), p2=(12000, 0))
    dimension.render()
    dimension.dimension.set_xdata("ACAD", bad_override)
    msp.add_text("SALA", dxfattribs={"height": 300, "style": "STYLE_NOT_THERE", "layer": "LAYER_NOT_THERE"}).set_placement((800, 6000))
    msp.add_line((0, 3500), (12000, 3500), dxfattribs={"linetype": "LTYPE_NOT_THERE"})
    second = msp.add_linear_dim(base=(-900, 0), p1=(0, 0), p2=(0, 7000), angle=90)
    second.render()
    second.dimension.dxf.dimstyle = "DIMSTYLE_NOT_THERE"
    doc.saveas(FOLDER / "civil3d-referencias.dxf")


def broken_entities():
    """Entities ezdxf cannot measure or draw: a SPLINE with too few points inside a block, a one-point LEADER."""
    doc = ezdxf.new("R2018")
    msp = doc.modelspace()
    floor_plan(msp)
    block = doc.blocks.new("MOBILIARIO")
    block.add_line((0, 0), (1500, 0))
    block.add_line((1500, 0), (1500, 800))
    spline = block.add_spline()
    spline.dxf.degree = 3
    spline.control_points = [(0, 0), (500, 500)]
    spline.knots = [0, 1]
    msp.add_blockref("MOBILIARIO", (8000, 2000))
    leader = msp.add_leader([(1000, 1000), (2000, 2000)])
    leader.vertices = [(1000, 1000)]
    doc.saveas(FOLDER / "entidades-rotas.dxf")


def fonts_and_scripts():
    """Fonts the machine does not have (SHX, bigfont, a TTF) and text in other scripts."""
    doc = ezdxf.new("R2018")
    doc.styles.add("ROMANS", font="romans.shx").dxf.bigfont = "chineset.shx"
    doc.styles.add("MISSING_TTF", font="NoSuchFont-Regular.ttf")
    msp = doc.modelspace()
    floor_plan(msp)
    lines = ["Ñandú y cañería", "建筑平面图", "مخطط الطابق", "План этажа", "Κάτοψη"]
    for row, words in enumerate(lines):
        style = "ROMANS" if row % 2 else "MISSING_TTF"
        msp.add_text(words, dxfattribs={"height": 300, "style": style}).set_placement((600, 6200 - row * 600))
    msp.add_mtext("Nota: 配筋 ≥ Ø12 @ 20 cm", dxfattribs={"char_height": 250, "style": "ROMANS"}).set_location((6500, 6000))
    doc.saveas(FOLDER / "fuentes.dxf")


def missing_xref():
    """A block that is an XREF to a file that did not come with the plan."""
    doc = ezdxf.new("R2018")
    msp = doc.modelspace()
    floor_plan(msp)
    doc.blocks.new("TOPOGRAFIA", dxfattribs={"flags": 4, "xref_path": "C:/Proyectos/topografia.dwg"})
    msp.add_blockref("TOPOGRAFIA", (0, 0))
    doc.saveas(FOLDER / "xref-ausente.dxf")


def paper_space_only():
    """The model space is empty: the plan lives in a paper space layout."""
    doc = ezdxf.new("R2018")
    floor_plan(doc.layouts.get("Layout1"), width=400, depth=250)
    doc.saveas(FOLDER / "solo-presentacion.dxf")


def stray_and_hidden():
    """A tall plan with one line far to the side, one with a NaN point, and a frozen and an off layer whose lines stretch it sideways."""
    doc = ezdxf.new("R2018")
    msp = doc.modelspace()
    tall_plan(msp)
    msp.add_line((5_000_000, 0), (5_000_100, 0))
    doc.layers.add("FROZEN").freeze()
    doc.layers.add("OFF").off()
    msp.add_line((-90000, 0), (-80000, 0), dxfattribs={"layer": "FROZEN"})
    msp.add_line((90000, 0), (80000, 0), dxfattribs={"layer": "OFF"})
    msp.add_line((0, -5000), (90000, -5000), dxfattribs={"invisible": 1})
    msp.add_line((0, 0), (1, 1)).dxf.end = (float("nan"), 1, 0)  # a corrupt DWG maps a point to NaN
    doc.saveas(FOLDER / "lejanas-y-ocultas.dxf")


def heavy_geometry():
    """Solids, a hatch with a dense pattern, 3D faces, a mesh, a polyface and a long spline."""
    doc = ezdxf.new("R2018")
    msp = doc.modelspace()
    floor_plan(msp)
    msp.add_solid([(500, 500), (1500, 500), (500, 1500), (1500, 1500)])
    hatch = msp.add_hatch()
    hatch.set_pattern_fill("ANSI31", scale=0.001)
    hatch.paths.add_polyline_path([(2000, 500), (5000, 500), (5000, 3000), (2000, 3000)], is_closed=True)
    msp.add_3dface([(6500, 500, 0), (8000, 500, 100), (8000, 2000, 200), (6500, 2000, 0)])
    mesh = msp.add_mesh()
    with mesh.edit_data() as data:
        data.vertices = [(9000, 500, 0), (11000, 500, 0), (11000, 2500, 300), (9000, 2500, 300)]
        data.faces = [(0, 1, 2, 3)]
    polyface = msp.add_polyface()
    polyface.append_face([(500, 4000, 0), (2000, 4000, 0), (2000, 5500, 200)])
    msp.add_spline([(3000 + step * 90, 4000 + (step % 7) * 300) for step in range(80)])
    doc.saveas(FOLDER / "geometria-pesada.dxf")


def old_codepage_and_binary():
    """An R12 DXF in Windows-1252 (an old plan from Spain or Peru) and the same plan as binary DXF."""
    doc = ezdxf.new("R12")
    doc.header["$DWGCODEPAGE"] = "ANSI_1252"
    msp = doc.modelspace()
    floor_plan(msp)
    msp.add_text("Dormitorio niño, baño y señal", dxfattribs={"height": 300}).set_placement((600, 6000))
    doc.saveas(FOLDER / "r12-cp1252.dxf", encoding="cp1252")
    doc.saveas(FOLDER / "binario.dxf", fmt="bin")


CUSTOM_OBJECTS = """  0
AECC_ALIGNMENT
  5
{alignment}
330
{owner}
100
AcDbEntity
  8
C-ROAD-ALIGN
100
AeccDbAlignment
 10
2500.0
 20
2500.0
  0
ACAD_PROXY_ENTITY
  5
{proxy}
330
{owner}
100
AcDbEntity
  8
0
100
AcDbProxyEntity
 90
499
 91
600
 95
0
 70
1
"""


def custom_objects():
    """Civil 3D and Map objects that only their own program draws: an AECC_ALIGNMENT and an ACAD_PROXY_ENTITY."""
    doc = ezdxf.new("R2018")
    msp = doc.modelspace()
    floor_plan(msp)
    handles = {"alignment": doc.entitydb.next_handle(), "proxy": doc.entitydb.next_handle(), "owner": msp.layout_key}
    path = FOLDER / "objetos-civil3d.dxf"
    doc.saveas(path)
    text = path.read_text(encoding="utf-8")
    entities_end = text.index("ENDSEC", text.index("ENTITIES"))
    entities_end = text.rindex("  0\n", 0, entities_end)
    path.write_text(text[:entities_end] + CUSTOM_OBJECTS.format(**handles) + text[entities_end:], encoding="utf-8")


def broken_xdata():
    """A LEADER whose DSTYLE list never closes: ezdxf refuses the whole file, so the plan is read again without XDATA."""
    doc = ezdxf.new("R2018")
    msp = doc.modelspace()
    floor_plan(msp)
    msp.add_leader([(3000, 3000), (4500, 4200), (6000, 4200)]).set_xdata("ACAD", [(1000, "DSTYLE"), (1002, "{"), (1070, 40), (1040, 2.0)])
    doc.saveas(FOLDER / "xdata-rota.dxf")


def utm_plan_with_mirrored_labels():
    """José's Civil 3D sheet through LibreDWG (29/12): the plan at UTM coordinates (Peru), and more labels than the
    plan has entities, copied by LibreDWG to mirrored and doubled positions millions of units away."""
    doc = ezdxf.new("R2018")
    doc.blocks.new("COTA").add_circle((0, 0), 2)
    msp = doc.modelspace()
    east, north = 266_000.0, 8_720_000.0
    for step in range(40):
        msp.add_line((east + step * 20, north), (east + step * 20, north + 400))
        msp.add_line((east, north + step * 10), (east + 800, north + step * 10))
        msp.add_arc((east + step * 20, north + 200), 8, 0, 180)
    for label in range(30):
        msp.add_mtext(f"Lote {label}", dxfattribs={"char_height": 4}).set_location((east + label * 25, north + 380))
        msp.add_blockref("COTA", (east + label * 25, north + 20))
    for copies, (x_sign, y_offset) in ((2, (-1, -2 * north)), (1, (1, -3 * north))):
        for label in range(150 * copies):
            x, y = x_sign * (east + label * 5), north + y_offset + (label % 30) * 12
            msp.add_mtext(f"Lote {label}", dxfattribs={"char_height": 4}).set_location((x, y))
            if label % 2 == 0:
                msp.add_blockref("COTA", (x, y))
    doc.saveas(FOLDER / "utm-etiquetas-espejo.dxf")


def plan_with_lone_marks():
    """A plan view and its profile side by side, and two lone marks far to each side (José's sheet, 29/12): the marks
    stretched the fit twice as wide and the plan printed small."""
    doc = ezdxf.new("R2018")
    msp = doc.modelspace()
    for left in (0, 6000):
        for step in range(40):
            msp.add_line((left + step * 100, 0), (left + step * 100, 2000))
        msp.add_lwpolyline([(left, 0), (left + 4000, 0), (left + 4000, 2000), (left, 2000)], close=True)
        msp.add_text("PERFIL" if left else "PLANTA", dxfattribs={"height": 150}).set_placement((left + 200, 2200))
    msp.add_circle((-5000, 1000), 20)
    msp.add_line((15000, 1000), (15030, 1030))
    doc.saveas(FOLDER / "marcas-sueltas.dxf")


def lot_sheet(msp, width, height, east=0.0, north=0.0):
    """A subdivision sheet: street lines from edge to edge, lots, their labels and posts (~600 entities)."""
    for step in range(41):
        msp.add_line((east + width * step / 40, north), (east + width * step / 40, north + height))
    for step in range(31):
        msp.add_line((east, north + height * step / 30), (east + width, north + height * step / 30))
    for column in range(20):
        for row in range(12):
            x, y = east + 200 + column * 560, north + 300 + row * 640
            msp.add_lwpolyline([(x, y), (x + 400, y), (x + 400, y + 400), (x, y + 400)], close=True)
            msp.add_text(f"Lote {column * 12 + row}", dxfattribs={"height": 60}).set_placement((x + 40, y + 170))
    for post in range(50):
        msp.add_blockref("POSTE", (east + 230 * post, north + height / 2))


def lot_sheet_with_strays(doc, east=0.0, north=0.0):
    """José's sheet (30/12): 11,550 wide; two lot lines and two dimension stubs on C-PROP-LOTS 3,003 to the right
    (26% of the width), and two MTEXT and two INSERT 441 to the left."""
    doc.blocks.new("POSTE").add_circle((0, 0), 50)
    doc.layers.add("C-PROP-LOTS")
    msp = doc.modelspace()
    width, height = 11550, 8000
    lot_sheet(msp, width, height, east, north)
    lots = {"layer": "C-PROP-LOTS"}
    right = east + width
    msp.add_line((right + 2903, north + 3000), (right + 3103, north + 3200), dxfattribs=lots)
    msp.add_line((right + 3050, north + 5000), (right + 3250, north + 5100), dxfattribs=lots)
    for y in (north + 1000, north + 6500):
        msp.add_linear_dim(base=(right + 3010, y - 100), p1=(right + 3010, y), p2=(right + 3210, y), dxfattribs=lots).render()
    msp.add_blockref("POSTE", (east - 441, north + 2000))
    msp.add_blockref("POSTE", (east - 600, north + 6000))
    for x, y in ((east - 500, north + 4000), (east - 700, north + 7000)):
        msp.add_mtext("Nota", dxfattribs={"char_height": 80, "attachment_point": 5}).set_location((x, y))
    return msp


def sheet_with_far_lot_lines():
    """José's sheet as measured on his DWG (30/12): the right group made the plan print small."""
    doc = ezdxf.new("R2018", setup=["dimstyles"])
    lot_sheet_with_strays(doc)
    doc.saveas(FOLDER / "lotes-lejanos.dxf")


def utm_sheet_with_lot_lines_and_mirrored_labels():
    """José's real DWG (30/12, run step by step on the server): the sheet at UTM coordinates with its lone lot lines,
    and labels LibreDWG mirrored across y −8.7M…−17.4M and x −562k…−259k. The mirrored labels spread so wide that
    no empty gap splits them off; only the cut around the line work drops them, and before that they made the lone
    lot lines look close to the plan."""
    doc = ezdxf.new("R2018", setup=["dimstyles"])
    east, north = 259_146.0, 8_720_000.0
    msp = lot_sheet_with_strays(doc, east, north)
    for label in range(400):
        x = -east - (label % 40) * 7_600
        y = north - 2 * north - label * 21_800
        msp.add_mtext(f"Lote {label}", dxfattribs={"char_height": 60}).set_location((x, y))
        if label % 2 == 0:
            msp.add_blockref("POSTE", (x, y))
    doc.saveas(FOLDER / "utm-lotes-y-espejos.dxf")


def title_block_beside_plan():
    """A plan with its title block drawn beside it in model space as one INSERT, 200 units clear: it is part of the
    sheet and must stay, though its center lies 17% of the plan's width away."""
    doc = ezdxf.new("R2018")
    block = doc.blocks.new("CAJETIN")
    block.add_lwpolyline([(0, 0), (3000, 0), (3000, 7000), (0, 7000)], close=True)
    for row in range(6):
        block.add_line((0, row * 800), (3000, row * 800))
        block.add_text(f"Campo {row}", dxfattribs={"height": 120}).set_placement((150, row * 800 + 300))
    msp = doc.modelspace()
    for step in range(60):
        msp.add_line((step * 10000 / 59, 0), (step * 10000 / 59, 7000))
    msp.add_lwpolyline([(0, 0), (10000, 0), (10000, 7000), (0, 7000)], close=True)
    msp.add_blockref("CAJETIN", (10200, 0))
    doc.saveas(FOLDER / "cajetin-al-lado.dxf")


def viewer_entities():
    """One of each entity the plan viewer's detail card knows (José 29/12: «si toco un elemento, ¿no tengo detalle de
    él?»), in meters, with an off layer and a layer with its own color."""
    doc = ezdxf.new("R2018", setup=True)
    doc.header["$INSUNITS"] = 6
    doc.layers.add("MUROS", color=7)
    doc.layers.add("EJES", color=1)
    doc.layers.add("MOBILIARIO", color=5).off()
    doc.layers.add("COTAS", color=3)
    msp = doc.modelspace()
    msp.add_line((0, 0), (12, 0), dxfattribs={"layer": "MUROS"})
    msp.add_lwpolyline([(0, 0, 0), (12, 0, 0), (12, 9, 0), (0, 9, 0)], format="xyb", close=True, dxfattribs={"layer": "MUROS"})
    msp.add_lwpolyline([(20, 0, 1), (22, 0, 0)], format="xyb", dxfattribs={"layer": "MUROS"})
    msp.add_arc((6, 4.5), 1.5, 0, 90, dxfattribs={"layer": "EJES"})
    msp.add_circle((3, 3), 0.5, dxfattribs={"layer": "EJES"})
    msp.add_ellipse((9, 6), major_axis=(1, 0), ratio=0.5, dxfattribs={"layer": "EJES"})
    msp.add_spline([(1, 7), (2, 8), (3, 7), (4, 8)], dxfattribs={"layer": "EJES"})
    msp.add_text("SALA COMEDOR", dxfattribs={"height": 0.3, "layer": "MUROS"}).set_placement((1, 5))
    msp.add_mtext("Dormitorio 1\\PPiso de madera", dxfattribs={"char_height": 0.25, "layer": "MUROS"}).set_location((7, 8))
    block = doc.blocks.new("MESA")
    block.add_circle((0, 0), 0.6)
    block.add_attdef("CODIGO", (0, -0.9), dxfattribs={"height": 0.15})
    msp.add_blockref("MESA", (4, 6), dxfattribs={"layer": "MOBILIARIO"}).add_auto_attribs({"CODIGO": "M-01"})
    msp.add_linear_dim(base=(0, -1), p1=(0, 0), p2=(12, 0), dxfattribs={"layer": "COTAS"}).render()
    hatch = msp.add_hatch(color=2, dxfattribs={"layer": "MUROS"})
    hatch.set_pattern_fill("ANSI31", scale=0.05)
    hatch.paths.add_polyline_path([(14, 0), (16, 0), (16, 3), (14, 3)], is_closed=True)
    solid = msp.add_hatch(color=4, dxfattribs={"layer": "MUROS"})
    solid.paths.add_polyline_path([(17, 0), (18, 0), (18, 1), (17, 1)], is_closed=True)
    leader = msp.add_leader([(10, 10), (11, 11), (12, 11)], dxfattribs={"layer": "COTAS"})
    note = msp.add_mtext("Ver detalle A", dxfattribs={"char_height": 0.2, "layer": "COTAS"}).set_location((12.2, 11.1))
    leader.dxf.annotation_handle = note.dxf.handle
    msp.add_point((5, 5), dxfattribs={"layer": "EJES"})
    doc.saveas(FOLDER / "visor-entidades.dxf")


def empty_plan():
    """A DXF with nothing to draw in any layout: the viewer shows its empty state."""
    ezdxf.new("R2018").saveas(FOLDER / "vacio.dxf")


def scale_plan(entity_count):
    """A plan the size of a Civil 3D sheet (José's had 35,560 entities): lines, polylines, texts, blocks, hatches, dims."""
    doc = ezdxf.new("R2018", setup=True)
    msp = doc.modelspace()
    block = doc.blocks.new("POSTE")
    block.add_circle((0, 0), 150)
    block.add_line((-200, 0), (200, 0))
    block.add_text("P", dxfattribs={"height": 80})
    for index in range(entity_count):
        x, y = (index % 200) * 1000.0, (index // 200) * 700.0
        kind = index % 20
        if kind < 8:
            msp.add_line((x, y), (x + 800, y + 300))
        elif kind < 12:
            msp.add_lwpolyline([(x + step * 40, y + (step % 3) * 90) for step in range(16)])
        elif kind < 15:
            msp.add_text(f"Cota {index}", dxfattribs={"height": 120}).set_placement((x, y))
        elif kind == 15:
            msp.add_mtext(f"Lote {index}\\PMz. {index // 40}", dxfattribs={"char_height": 100}).set_location((x, y))
        elif kind < 18:
            msp.add_blockref("POSTE", (x, y))
        elif kind == 18:
            hatch = msp.add_hatch(color=3)
            hatch.set_pattern_fill("ANSI31", scale=10)
            hatch.paths.add_polyline_path([(x, y), (x + 600, y), (x + 600, y + 400), (x, y + 400)], is_closed=True)
        else:
            msp.add_linear_dim(base=(x, y - 150), p1=(x, y), p2=(x + 900, y)).render()
    doc.saveas(FOLDER / "escala.dxf")


if len(sys.argv) > 2:
    scale_plan(int(sys.argv[2]))
    sys.exit(0)
for make in (empty_plan, viewer_entities, plan_with_lone_marks, sheet_with_far_lot_lines, utm_sheet_with_lot_lines_and_mirrored_labels, title_block_beside_plan, utm_plan_with_mirrored_labels, custom_objects, broken_xdata, broken_references, broken_entities, fonts_and_scripts, missing_xref, paper_space_only, stray_and_hidden, heavy_geometry, old_codepage_and_binary):
    make()
