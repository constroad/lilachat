import { CAD_PLAN_GEOMETRY } from './cadPlanGeometry.js';
import { CAD_READ_SCRIPT } from './cadReadScript.js';

/**
 * The plan model the viewer draws (José 29/12), as gzipped JSON: the shared reading, repair and fit
 * (`cadReadScript.ts`), the geometry (`cadPlanGeometry.ts`) and, here, what the detail card shows of each top-level
 * entity (in drawing units; `shared/src/plan/planDetail.ts` writes it in Spanish), the layers and the caps that keep
 * the file small: 50 000 hits, 30 000 texts and 60 000 snap points, the ones nearest the fit box's center.
 * The last stderr line is `obrix-cad {counts}`, as for the PDF, with `hits`, `texts` and `snaps` added.
 */
export const CAD_PLAN_SCRIPT = CAD_READ_SCRIPT + CAD_PLAN_GEOMETRY + String.raw`

from ezdxf import path as ezpath
from ezdxf.tools.text import plain_mtext

PLAN_VERSION = 1
DXF_HEAD_BYTES = 4096
# Curves are measured by flattening them this close (share of the fit box's side).
FLATTEN_SHARE = 1e-5
SIGNIFICANT = 7
KIND_BY_TYPE = {
    "LINE": "line", "XLINE": "line", "RAY": "line", "LWPOLYLINE": "polyline", "POLYLINE": "polyline", "ARC": "arc",
    "CIRCLE": "circle", "ELLIPSE": "ellipse", "SPLINE": "spline", "TEXT": "text", "MTEXT": "mtext", "INSERT": "insert",
    "DIMENSION": "dimension", "ARC_DIMENSION": "dimension", "LARGE_RADIAL_DIMENSION": "dimension", "HATCH": "hatch",
    "MPOLYGON": "hatch", "LEADER": "leader", "MULTILEADER": "mleader", "MLEADER": "mleader", "POINT": "point",
    "SOLID": "solid", "TRACE": "solid", "3DFACE": "solid",
}
DIMENSION_KINDS = {0: "linear", 1: "aligned", 2: "angular", 3: "diameter", 4: "radius", 5: "angular", 6: "ordinate"}


def rounded(value):
    return float(f"{value:.{SIGNIFICANT}g}")


def bulge_segment(start, end, bulge):
    """Length and signed extra area of one polyline segment, straight or an arc by its bulge."""
    chord = math.dist(start, end)
    if not bulge or not chord:
        return chord, 0.0
    angle = 4 * math.atan(abs(bulge))
    radius = chord / (2 * math.sin(angle / 2))
    extra = radius * radius / 2 * (angle - math.sin(angle))
    return angle * radius, extra if bulge > 0 else -extra


def ring_measures(points, closed):
    """(length, area or None) of vertices (x, y, bulge); the area only when the ring is closed."""
    length, shoelace, arcs = 0.0, 0.0, 0.0
    pairs = list(zip(points, points[1:])) + ([(points[-1], points[0])] if closed and len(points) > 2 else [])
    for (x0, y0, bulge), (x1, y1, _) in pairs:
        piece, extra = bulge_segment((x0, y0), (x1, y1), bulge)
        length += piece
        shoelace += x0 * y1 - x1 * y0
        arcs += extra
    return length, (abs(shoelace / 2 + arcs) if closed and len(points) > 2 else None)


def polyline_points(entity):
    if entity.dxftype() == "LWPOLYLINE":
        return [(x, y, bulge) for x, y, bulge in entity.get_points("xyb")], bool(entity.closed)
    vertices = [(vertex.dxf.location.x, vertex.dxf.location.y, vertex.dxf.get("bulge", 0)) for vertex in entity.vertices]
    return vertices, bool(entity.is_closed)


def polyline_props(entity):
    points, closed = polyline_points(entity)
    length, area = ring_measures(points, closed)
    props = {"length": rounded(length), "vertices": len(points), "closed": closed}
    if area is not None:
        props["area"] = rounded(area)
    return props


def curve_length(entity, side):
    vertices = list(ezpath.make_path(entity).flattening(side * FLATTEN_SHARE))
    return sum(math.dist((a.x, a.y), (b.x, b.y)) for a, b in zip(vertices, vertices[1:]))


def arc_props(entity):
    span = (entity.dxf.end_angle - entity.dxf.start_angle) % 360 or 360
    return {"radius": rounded(entity.dxf.radius), "length": rounded(math.radians(span) * entity.dxf.radius), "angle": rounded(span)}


def hatch_area(entity, side):
    """The outer boundaries less the holes, in the hatch's own plane."""
    total = 0.0
    for boundary in entity.paths:
        flattened = [(v.x, v.y, 0) for v in ezpath.from_hatch_boundary_path(boundary).flattening(side * FLATTEN_SHARE)]
        _, area = ring_measures(flattened, True)
        outer = boundary.path_type_flags & 17
        total += (area or 0.0) if outer or total == 0 else -(area or 0.0)
    return abs(total)


def dimension_props(entity):
    measurement = entity.get_measurement()
    value = measurement if isinstance(measurement, (int, float)) else math.hypot(measurement.x, measurement.y)
    kind = DIMENSION_KINDS.get(entity.dimtype & 7, "linear") if entity.dxftype() == "DIMENSION" else "linear"
    override = (entity.dxf.get("text", "") or "").strip()
    props = {"measurement": rounded(value), "dimension": kind}
    if override and override != "<>":
        props["text"] = plain_mtext(override.replace("<>", f"{value:g}"))
    return props


def leader_text(entity):
    if entity.dxftype() == "LEADER":
        note = entity.doc.entitydb.get(entity.dxf.get("annotation_handle", "")) if entity.doc else None
        return note.plain_text() if note is not None and note.dxftype() == "MTEXT" else ""
    return plain_mtext(entity.get_mtext_content() or "") if entity.has_mtext_content else ""


def insert_props(entity):
    attribs = [[attrib.dxf.tag, attrib.dxf.text] for attrib in entity.attribs if attrib.dxf.text]
    return {"block": entity.dxf.name, "attribs": attribs}


def props_of(entity, side):
    """What the detail card shows, in drawing units; Spanish labels and units come later, in shared/."""
    kind = entity.dxftype()
    if kind == "LINE":
        start, end = entity.dxf.start, entity.dxf.end
        return {"length": rounded(math.dist((start.x, start.y), (end.x, end.y)))}
    if kind in ("LWPOLYLINE", "POLYLINE"):
        return polyline_props(entity)
    if kind == "ARC":
        return arc_props(entity)
    if kind == "CIRCLE":
        radius = entity.dxf.radius
        return {"radius": rounded(radius), "area": rounded(math.pi * radius * radius), "length": rounded(2 * math.pi * radius)}
    if kind in ("ELLIPSE", "SPLINE"):
        return {"length": rounded(curve_length(entity, side))}
    if kind in ("TEXT", "MTEXT"):
        return {"text": entity.plain_text(), "height": rounded(entity.dxf.get("height" if kind == "TEXT" else "char_height", 0))}
    if kind == "INSERT":
        return insert_props(entity)
    if kind in ("DIMENSION", "ARC_DIMENSION", "LARGE_RADIAL_DIMENSION"):
        return dimension_props(entity)
    if kind in ("HATCH", "MPOLYGON"):
        return {"area": rounded(hatch_area(entity, side)), "pattern": entity.dxf.get("pattern_name", ""), "solid": bool(entity.dxf.get("solid_fill", 0))}
    if kind in ("LEADER", "MULTILEADER", "MLEADER"):
        return {"text": leader_text(entity)}
    if kind == "POINT":
        location = entity.dxf.location
        return {"x": rounded(location.x), "y": rounded(location.y)}
    return {}


def safe_props(entity, side):
    try:
        return props_of(entity, side)
    except Exception:
        COUNTS["unmeasured"] += 1
        return {}


def hit_of(entity, box, collector, side):
    kind = entity.dxftype()
    hit = {"k": KIND_BY_TYPE.get(kind, "other"), "l": collector.layer_of_name(entity.dxf.get("layer", "0")), "b": box, "p": safe_props(entity, side)}
    if hit["k"] == "other":
        hit["t"] = kind
    if kind == "LINE":
        hit["s"] = [*collector.q.point(entity.dxf.start.x, entity.dxf.start.y), *collector.q.point(entity.dxf.end.x, entity.dxf.end.y)]
    return hit


def nearest(items, center, key, limit):
    """At most limit items, the closest to the fit box's center first."""
    if len(items) <= limit:
        return items
    return sorted(items, key=lambda item: (key(item)[0] - center[0]) ** 2 + (key(item)[1] - center[1]) ** 2)[:limit]


def hits_of(collector, side):
    center = (QUANT_STEPS / 2, QUANT_STEPS / 2)
    boxed = [(collector.entities[top], box) for top, box in collector.boxes.items()]
    kept = nearest(boxed, center, lambda pair: ((pair[1][0] + pair[1][2]) / 2, (pair[1][1] + pair[1][3]) / 2), MAX_HITS)
    COUNTS["hits"], COUNTS["hits_kept"] = len(boxed), len(kept)
    return [hit_of(entity, box, collector, side) for entity, box in kept]


def layers_of(collector, ctx, doc):
    """Each layer with its color (as drawn on a dark background), its count and whether the file shows it."""
    out = []
    for layer in collector.layers:
        table = doc.layers.get(layer["name"]) if doc.layers.has_entry(layer["name"]) else None
        drawn = ctx.layers.get(layer["name"].lower())
        shown = table is None or not (table.is_off() or table.is_frozen())
        out.append({"name": table.dxf.name if table is not None else layer["name"], "color": (drawn.color if drawn else "#ffffff")[:7], "count": layer["count"], "on": shown})
    return out


def grouped(buckets, with_opacity):
    groups = []
    for (layer, color, opacity), bucket in buckets.items():
        bucket.close()
        group = {"l": layer, "c": color, "d": bucket.chunks}
        if with_opacity:
            group["o"] = opacity
        groups.append(group)
    return groups


def texts_of(collector):
    center = (QUANT_STEPS / 2, QUANT_STEPS / 2)
    kept = nearest(collector.texts, center, lambda text: (text[2], text[3]), MAX_TEXTS)
    COUNTS["texts"], COUNTS["texts_kept"] = len(collector.texts), len(kept)
    return [list(text) for text in kept]


def snaps_of(collector):
    center = (QUANT_STEPS / 2, QUANT_STEPS / 2)
    kept = nearest(collector.snaps, center, lambda point: point, MAX_SNAPS)
    COUNTS["snaps"] = len(kept)
    return [value for point in kept for value in point]


def units_of(doc, space):
    """$INSUNITS of the model space (0 = none); a paper space plan is read as unitless."""
    return int(doc.header.get("$INSUNITS", 0) or 0) if space.is_modelspace else 0


def collect(doc, space, extents, left_out):
    quantizer = Quantizer(extents)
    collector = PlanCollector(quantizer, doc.layers)
    settings = config.Configuration(
        background_policy=config.BackgroundPolicy.BLACK,
        color_policy=config.ColorPolicy.COLOR,
        line_policy=config.LinePolicy.SOLID,
        hatch_policy=config.HatchPolicy.SHOW_SOLID,
    )
    ctx = RenderContext(doc)
    ctx.set_current_layout(space)
    for layer in ctx.layers.values():
        layer.is_visible = True  # a layer the file hides is drawn too, and starts off in the viewer
    frontend = PlanFrontend(ctx, PlanBackend(collector), settings, collector)
    frontend.draw_layout(space, finalize=True, filter_func=lambda entity: id(entity) not in left_out, layout_properties=ctx.current_layout_properties)
    return collector, ctx, quantizer


def plan_model(doc, space, extents, left_out):
    collector, ctx, quantizer = collect(doc, space, extents, left_out)
    side = max(extents.size.x, extents.size.y) or 1.0
    hits = hits_of(collector, side)
    boxes = list(collector.boxes.values())
    bounds = [min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)] if boxes else [0, 0, 0, 0]
    fit = [*quantizer.point(extents.extmin.x, extents.extmax.y), *quantizer.point(extents.extmax.x, extents.extmin.y)]
    return {
        "v": PLAN_VERSION, "space": "model" if space.is_modelspace else "paper", "units": units_of(doc, space),
        "scale": quantizer.scale, "origin": list(quantizer.origin), "fit": fit, "bounds": bounds,
        "layers": layers_of(collector, ctx, doc), "strokes": grouped(collector.strokes, False), "fills": grouped(collector.fills, True),
        "texts": texts_of(collector), "hits": hits, "snaps": snaps_of(collector),
    }


def looks_like_dxf(dxf_path):
    """A DXF has a SECTION near its start; anything else is not a plan (an empty plan is a real DXF with nothing)."""
    with open(dxf_path, "rb") as source:
        head = source.read(DXF_HEAD_BYTES)
    return head.startswith(BINARY_DXF) or b"SECTION" in head


def main(dxf_path, out_path):
    if not looks_like_dxf(dxf_path):
        raise ValueError("not a DXF")
    doc = read_plan(dxf_path)
    repair_references(doc)
    space, boxes = first_drawn_layout(doc)
    if space is None:
        sys.exit(EMPTY_PLAN_EXIT)
    extents, strays = plan_extents(boxes)
    COUNTS["strays"] = len(strays) + len(NOT_FINITE)
    model = plan_model(doc, space, extents, strays | NOT_FINITE)
    with gzip.open(out_path, "wt", encoding="utf-8", compresslevel=6) as out:
        out.write(json.dumps(model, separators=(",", ":"), ensure_ascii=False, allow_nan=False))
    COUNTS["space"] = model["space"]
    print("obrix-cad " + json.dumps(COUNTS), file=sys.stderr)


main(sys.argv[1], sys.argv[2])
`;
