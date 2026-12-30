/**
 * What every CAD script shares: how a plan is read, repaired, measured and fitted, for the PDF (`cadDrawScript.ts`)
 * and for the viewer's plan model (`cadPlanScript.ts`, José 29/12). Born with the PDF (José 29/12: a Civil 3D DWG
 * from AutoCAD 2018 did not convert). It runs isolated (`python3 -I -c`, the plan is someone else's file) on ezdxf 1.4.5, and never lets one bad entity lose the plan:
 * - the file is read with ezdxf's `recover`; one it refuses (cut short by a failed dwg2dxf, broken XDATA) is read
 *   again from its well-formed part without XDATA; a binary DXF is read with `readfile` and audited;
 * - references to missing or wrong table entries fall back to the defaults (layer 0, BYLAYER, Standard), and a
 *   DSTYLE override handle that LibreDWG left on an XRECORD is dropped (what broke José's plan);
 * - each entity is measured alone; one that cannot be is measured by its parts, and what is left is counted;
 * - off, frozen and invisible layers do not count; a group of entities split from the plan by an empty gap much
 *   wider than it (labels LibreDWG copied millions of units away), a few lone marks at the edges, texts and blocks
 *   far past the line work, and NaN points are left out, so the plan does not end as a dot on the page;
 * - an empty model space draws the first paper space layout that has a drawing;
 * - one entity that cannot be drawn is left out and counted; dense hatches print as a solid fill.
 * The last stderr line is `obrix-cad {counts}` (numbers only), read by `cadPdf.ts` for the log.
 */
/** Exit code of the drawing script when no layout has a drawing. */
export const EMPTY_PLAN_EXIT = 3;
/** The prefix of the summary line the script writes last on stderr. */
export const CAD_SUMMARY_PREFIX = 'obrix-cad ';

export const CAD_READ_SCRIPT = String.raw`
import json
import math
import re
import sys
import ezdxf
from ezdxf import bbox, recover
from ezdxf.addons.drawing import Frontend, RenderContext, config, layout, svg
from ezdxf.math import BoundingBox2d

EMPTY_PLAN_EXIT = ${EMPTY_PLAN_EXIT}
# A DSTYLE override that holds a handle, and the table entry the handle must point at.
HANDLE_OWNER = {340: "STYLE", 341: "BLOCK_RECORD", 342: "BLOCK_RECORD", 343: "BLOCK_RECORD", 344: "BLOCK_RECORD", 345: "LTYPE", 346: "LTYPE", 347: "LTYPE"}
TEXT_TYPES = {"TEXT", "MTEXT", "ATTRIB", "ATTDEF"}
DIMSTYLE_TYPES = {"DIMENSION", "ARC_DIMENSION", "LARGE_RADIAL_DIMENSION", "LEADER", "TOLERANCE"}
SPECIAL_LINETYPES = {"bylayer", "byblock", "continuous"}
MAX_NESTING = 4
HATCH_SECONDS = 5.0
# Hatch lines closer than the plan's size over this are one solid fill on an A3 (about 0.1 mm apart).
HATCH_LINES_ACROSS = 4000
STRAY_MIN_ENTITIES = 50
# Two groups are apart when the empty space between their centers is wider than this many times the bigger group.
CLUSTER_GAP_RATIO = 3.0
LINE_WORK = {"LINE", "ARC", "CIRCLE", "ELLIPSE", "SPLINE", "LWPOLYLINE", "POLYLINE", "HATCH", "MPOLYGON", "SOLID", "TRACE", "3DFACE", "MLINE"}
LINE_WORK_MIN = 20
# Lone entities at an end of an axis are dropped when an empty gap parts them from the rest. A group is lone when it has
# at most LONE_SHARE of the plan's entities (LONE_MIN at least), the gap between its centers and the rest's is wider
# than LONE_GAP_RATIO of the rest's spread, and its boxes stay LONE_CLEAR_RATIO of that spread clear of the rest's
# box. All the groups together never pass LONE_TOTAL_SHARE (twice LONE_MIN at least): more is part of the drawing.
# The spread is the bigger side of what is left once far labels are gone (the trim runs last), so a mark beside a
# tall, narrow plan is weighed against the plan's height, as the page is.
# Evidence: José's sheet (30/12) had 4 lot lines and stubs 26% of its width away, under the 30% of 29/12, and printed
# at ~74%; his marks of 29/12 stood 50% away. 15% keeps a profile 21% away (it has too many entities) and a title
# block beside the plan (17% by its center, but it nearly touches the plan).
LONE_SHARE = 0.01
LONE_MIN = 4
LONE_GAP_RATIO = 0.15
LONE_CLEAR_RATIO = 0.03
LONE_TOTAL_SHARE = 0.02
LONE_PASSES = 16
# Texts and blocks this far past the line work (share of its bigger side) are labels placed elsewhere.
LINE_WORK_MARGIN = 0.5
BINARY_DXF = b"AutoCAD Binary DXF"
UTF8_BOM = b"\xef\xbb\xbf"
XDATA_CODES = range(1000, 1072)
NOT_FINITE = set()
# A path a NaN point made ("l nan nan"): Chrome would stop drawing it anyway.
NOT_A_NUMBER_PATH = re.compile(r'<path d="[^"]*(?:nan|inf)[^"]*"[^>]*/>')
COUNTS = {"entities": 0, "repaired": 0, "unrepaired": 0, "unmeasured": 0, "undrawn": 0, "strays": 0, "salvaged": 0}


def points_at_owner(db, code, handle):
    if HANDLE_OWNER[code] == "BLOCK_RECORD" and handle == "0":
        return True
    target = db.get(handle)
    return target is not None and target.dxftype() == HANDLE_OWNER[code]


def repair_dstyle(entity, db):
    body = list(entity.get_xdata_list("ACAD", "DSTYLE"))[2:-1]  # without its name and braces
    pairs = [body[index:index + 2] for index in range(0, len(body) - 1, 2)]
    kept = [pair for pair in pairs if pair[0].value not in HANDLE_OWNER or points_at_owner(db, pair[0].value, pair[1].value)]
    if len(kept) == len(pairs):
        return 0
    if kept:
        entity.set_xdata_list("ACAD", "DSTYLE", [tag for pair in kept for tag in pair])
    else:
        entity.discard_xdata_list("ACAD", "DSTYLE")
    return 1


def fallback_name(entity, attribute, table, fallback):
    if not entity.dxf.is_supported(attribute):
        return 0
    name = entity.dxf.get(attribute)
    if name is None or name in table or (attribute == "linetype" and name.lower() in SPECIAL_LINETYPES):
        return 0
    entity.dxf.set(attribute, fallback)
    return 1


def repair_entity(doc, entity):
    fixed = fallback_name(entity, "layer", doc.layers, "0") + fallback_name(entity, "linetype", doc.linetypes, "BYLAYER")
    kind = entity.dxftype()
    if kind in TEXT_TYPES:
        fixed += fallback_name(entity, "style", doc.styles, "Standard")
    if kind in DIMSTYLE_TYPES:
        fixed += fallback_name(entity, "dimstyle", doc.dimstyles, "Standard")
    if entity.has_xdata_list("ACAD", "DSTYLE"):
        fixed += repair_dstyle(entity, doc.entitydb)
    return fixed


def repair_references(doc):
    """A reference to a missing or wrong table entry falls back to the default one."""
    for layer in doc.layers:
        COUNTS["repaired"] += fallback_name(layer, "linetype", doc.linetypes, "Continuous")
    for entity in list(doc.entitydb.values()):
        if not entity.is_alive or not entity.dxf.is_supported("layer"):
            continue
        try:
            COUNTS["repaired"] += repair_entity(doc, entity)
        except Exception:
            COUNTS["unrepaired"] += 1


def group_pairs(source):
    """The DXF's (code, raw code line, raw value line) up to the first pair that is not one: a cut file ends there."""
    first = True
    while True:
        code_line, value_line = source.readline(), source.readline()
        if not value_line:
            return
        if first and code_line.startswith(UTF8_BOM):
            code_line, first = code_line[len(UTF8_BOM):], False
        try:
            code = int(code_line)
        except ValueError:
            return
        yield code, code_line, value_line


def is_binary_dxf(dxf_path):
    with open(dxf_path, "rb") as source:
        return source.read(len(BINARY_DXF)) == BINARY_DXF


def salvaged_copy(dxf_path):
    """The well-formed part of a text DXF without its XDATA, closed with EOF."""
    salvaged_path = dxf_path + ".salvaged.dxf"
    with open(dxf_path, "rb") as source:
        with open(salvaged_path, "wb") as target:
            for code, code_line, value_line in group_pairs(source):
                if code not in XDATA_CODES:
                    target.write(code_line + value_line)
            target.write(b"  0\nEOF\n")
    return salvaged_path


def read_plan(dxf_path):
    """ezdxf's recover first; a file it refuses (cut by a failed dwg2dxf, broken XDATA) is read again salvaged."""
    if is_binary_dxf(dxf_path):
        doc = ezdxf.readfile(dxf_path)  # recover reads text DXF only
        doc.audit()
        return doc
    try:
        return recover.readfile(dxf_path)[0]
    except Exception:
        salvaged_path = salvaged_copy(dxf_path)
        COUNTS["salvaged"] = 1
        return recover.readfile(salvaged_path)[0]


def hidden_layers_of(doc):
    return {layer.dxf.name.lower() for layer in doc.layers if layer.is_off() or layer.is_frozen()}


def is_shown(entity, hidden_layers):
    if entity.dxftype() == "VIEWPORT" or not entity.dxf.is_supported("layer"):
        return False
    return not entity.dxf.get("invisible", 0) and entity.dxf.get("layer", "0").lower() not in hidden_layers


def parts_of(entity):
    explode = getattr(entity, "virtual_entities", None)
    if explode is None:
        return None
    try:
        return list(explode())
    except Exception:
        return None


def box_of(entity, cache, hidden_layers, depth):
    """An entity ezdxf cannot measure is measured by its parts; what is left is counted, not fatal."""
    try:
        return bbox.extents([entity], fast=True, cache=cache)
    except Exception:
        parts = parts_of(entity) if depth < MAX_NESTING else None
        if not parts:
            COUNTS["unmeasured"] += 1
            return bbox.BoundingBox()
        whole = bbox.BoundingBox()
        for _, part_box in measured(parts, None, hidden_layers, depth + 1):
            whole.extend(part_box)
        return whole


def is_finite(box):
    return all(math.isfinite(value) for value in (*box.extmin, *box.extmax))


def measured(entities, cache, hidden_layers, depth=0):
    """Each shown entity with its box. A box with NaN or infinite corners (a corrupt DWG) is a stray."""
    for entity in entities:
        if not is_shown(entity, hidden_layers):
            continue
        box = box_of(entity, cache, hidden_layers, depth)
        if box.has_data and is_finite(box):
            yield entity, box
        elif box.has_data:
            NOT_FINITE.add(id(entity))


def line_work_count(part):
    return sum(1 for entity, _ in part if entity.dxftype() in LINE_WORK)


def size_of(part):
    whole = bbox.BoundingBox()
    for _, box in part:
        whole.extend(box)
    return max(whole.size.x, whole.size.y)


def split_off(part):
    """The group with more line work when an empty gap much wider than either group splits the drawing in two."""
    for axis in (0, 1):
        ordered = sorted(part, key=lambda pair: pair[1].center[axis])
        gap, index = max((ordered[at + 1][1].center[axis] - ordered[at][1].center[axis], at) for at in range(len(ordered) - 1))
        low, high = ordered[:index + 1], ordered[index + 1:]
        if gap > CLUSTER_GAP_RATIO * max(size_of(low), size_of(high)):
            return max((low, high), key=lambda group: (line_work_count(group), len(group)))
    return None


def main_cluster(boxes):
    """The plan itself: José's Civil 3D sheet had its labels copied by LibreDWG millions of units away (29/12)."""
    cluster = boxes
    while len(cluster) > 1:
        group = split_off(cluster)
        if group is None:
            return cluster
        cluster = group
    return cluster


def facing(box, axis, sign):
    """The box's (near, far) sides along the axis, read from the low end (sign 1) or from the high end (sign -1)."""
    near, far = sign * box.extmin[axis], sign * box.extmax[axis]
    return min(near, far), max(near, far)


def stands_clear(ordered, cut, axis, sign, spread):
    """Whether the first cut boxes end well before the rest's box starts: a title block beside the plan does not."""
    group_end = max(facing(box, axis, sign)[1] for _, box in ordered[:cut])
    rest_start = min(facing(box, axis, sign)[0] for _, box in ordered[cut:])
    return rest_start - group_end > LONE_CLEAR_RATIO * spread


def lone_end(ordered, axis, sign, other_spread, limit):
    """How many entities at one end of the axis stand apart from the rest; 0 when none do. They come sorted."""
    ordered = ordered if sign > 0 else ordered[::-1]
    centers = [sign * box.center[axis] for _, box in ordered]
    for cut in range(1, min(limit, len(ordered) - 2) + 1):
        spread = max(centers[-1] - centers[cut], other_spread)
        if centers[cut] - centers[cut - 1] > LONE_GAP_RATIO * spread and stands_clear(ordered, cut, axis, sign, spread):
            return cut
    return 0


def trim_lone_ends(part, limit):
    """The part without one group of at most limit lone entities at an end of an axis; None when there is none."""
    for axis in (0, 1):
        ordered = sorted(part, key=lambda pair: pair[1].center[axis])
        others = [box.center[1 - axis] for _, box in ordered]
        other_spread = max(others) - min(others)
        low = lone_end(ordered, axis, 1, other_spread, limit)
        if low:
            return ordered[low:]
        high = lone_end(ordered, axis, -1, other_spread, limit)
        if high:
            return ordered[:len(ordered) - high]
    return None


def without_lone_marks(cluster):
    """The cluster without its lone groups, side by side until none is left or the budget is spent."""
    count = len(cluster)
    group_limit = max(LONE_MIN, int(count * LONE_SHARE))
    budget = max(2 * LONE_MIN, int(count * LONE_TOTAL_SHARE))
    for _ in range(LONE_PASSES):
        trimmed = trim_lone_ends(cluster, min(group_limit, budget))
        if trimmed is None:
            return cluster
        budget -= len(cluster) - len(trimmed)
        cluster = trimmed
    return cluster


def near_line_work(cluster):
    """Texts and blocks around the lines, arcs and hatches; all of it when the drawing has little line work."""
    work = bbox.BoundingBox()
    for entity, box in cluster:
        if entity.dxftype() in LINE_WORK:
            work.extend(box)
    if line_work_count(cluster) < LINE_WORK_MIN:
        return cluster
    margin = max(work.size.x, work.size.y) * LINE_WORK_MARGIN
    window = BoundingBox2d([(work.extmin.x - margin, work.extmin.y - margin), (work.extmax.x + margin, work.extmax.y + margin)])
    return [(entity, box) for entity, box in cluster if window.inside(box.center)]


def plan_extents(boxes):
    """The plan's extents without what lies far from it, which would leave the plan as a dot on the page. The lone
    marks go last: before the cut around the line work, labels mirrored millions of units away (José's DWG, 30/12)
    made the spread so big that his lot lines 3,003 away looked close."""
    kept = without_lone_marks(near_line_work(main_cluster(boxes))) if len(boxes) >= STRAY_MIN_ENTITIES else boxes
    extents = bbox.BoundingBox()
    for _, box in kept:
        extents.extend(box)
    kept_ids = {id(entity) for entity, _ in kept}
    return extents, {id(entity) for entity, _ in boxes if id(entity) not in kept_ids}


def first_drawn_layout(doc):
    """The model space; when it is empty, the first paper space layout with a drawing."""
    hidden_layers = hidden_layers_of(doc)
    names = ["Model"] + [name for name in doc.layout_names_in_taborder() if name != "Model"]
    for name in names:
        space = doc.layouts.get(name)
        boxes = list(measured(space, bbox.Cache(), hidden_layers))
        if boxes:
            COUNTS["entities"] = len(boxes)
            return space, boxes
    return None, []


class TolerantFrontend(Frontend):
    """One entity that cannot be drawn is left out and counted; the rest of the plan is drawn."""

    def draw_entity(self, entity, properties):
        states, clips, parents = len(self.ctx._saved_states), self.pipeline.clipping_portal.stack_depth, len(self.parent_stack)
        try:
            super().draw_entity(entity, properties)
        except Exception:
            COUNTS["undrawn"] += 1
            while len(self.ctx._saved_states) > states:
                self.ctx.pop_state()
            while self.pipeline.clipping_portal.stack_depth > clips:
                self.pipeline.pop_clipping_shape()
            del self.parent_stack[parents:]
`;
