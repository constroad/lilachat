/**
 * The plan model's geometry (José 29/12: «si toco un elemento, ¿no tengo detalle de él?»), in Python for ezdxf 1.4.5:
 * the same frontend that draws the PDF draws into a collector instead of an SVG page, so blocks, dimensions,
 * leaders and hatches come out exploded the same way. It keeps, in plan integers (`Quantizer`, y down):
 * - one path string per layer and color (`M` then relative `l`, `c`, `q`, `m`), cut into chunks;
 * - fills (a SOLID, an arrowhead; a hatch as its boundary: light when it has a pattern, only its outline when huge);
 * - texts as strings with their cap height and angle, never glyph outlines;
 * - the box of every top-level entity, and snap points (path ends and vertices, one per small cell).
 * Layers the file hides are drawn too: the viewer starts them off.
 */
export const CAD_PLAN_GEOMETRY = String.raw`
import gzip
import numpy
from ezdxf.addons.drawing.backend import BackendInterface
from ezdxf.addons.drawing.frontend import is_spatial_text
from ezdxf.addons.drawing.text import simplified_text_chunks
from ezdxf.entities.attrib import BaseAttrib
from ezdxf.math import Vec3

# Plan coordinates are integers: the fit box's longer side is this many steps (2 mm on a 2 km site).
QUANT_STEPS = 1 << 20
# Dedupe snap points closer than the fit box's side over this.
SNAP_CELLS = 1 << 14
MAX_HITS = 50000
MAX_TEXTS = 30000
MAX_SNAPS = 60000
# A path string is cut past this many characters: no single giant attribute in the page.
CHUNK_CHARS = 200000
# A fill whose outline has more points than this is drawn as its outline only.
HUGE_FILL_POINTS = 4000
PATTERN_OPACITY = 0.3
SOLID_OPACITY = 0.85
TEXT_WIDTH_PER_CHAR = 0.9
MIN_TEXT_CAP = 1e-9
LINE_TO, CURVE3_TO, CURVE4_TO, MOVE_TO = 1, 2, 3, 4


class Quantizer:
    """Drawing units to plan integers: x to the right, y down, (0, 0) at the fit box's top left."""

    def __init__(self, extents):
        side = max(extents.size.x, extents.size.y) or 1.0
        self.scale = QUANT_STEPS / side
        self.origin = (extents.extmin.x, extents.extmax.y)

    def array(self, vertices):
        points = numpy.asarray(vertices, dtype=float).reshape(-1, 2)
        if not numpy.isfinite(points).all():
            return None
        out = numpy.empty_like(points)
        out[:, 0] = (points[:, 0] - self.origin[0]) * self.scale
        out[:, 1] = (self.origin[1] - points[:, 1]) * self.scale
        return numpy.rint(out).astype(numpy.int64)

    def point(self, x, y):
        return round((x - self.origin[0]) * self.scale), round((self.origin[1] - y) * self.scale)

    def length(self, value):
        return round(value * self.scale)


def pair(x, y):
    return f"{x}{y}" if y < 0 else f"{x} {y}"


def path_string(codes, points):
    """M once, then relative commands: lines l, cubic curves c, quadratic q, moves m."""
    parts = ["M" + pair(points[0][0], points[0][1])]
    current, at = points[0], 1
    for code in codes:
        size = 1 if code in (LINE_TO, MOVE_TO) else (2 if code == CURVE3_TO else 3)
        chunk = points[at:at + size]
        at += size
        letter = {LINE_TO: "l", MOVE_TO: "m", CURVE3_TO: "q", CURVE4_TO: "c"}[code]
        parts.append(letter + " ".join(pair(p[0] - current[0], p[1] - current[1]) for p in chunk))
        current = chunk[-1]
    return "".join(parts)


class Bucket:
    """The path strings of one layer and one color, cut into chunks."""

    def __init__(self):
        self.chunks, self.parts, self.size = [], [], 0

    def add(self, text):
        self.parts.append(text)
        self.size += len(text)
        if self.size > CHUNK_CHARS:
            self.close()

    def close(self):
        if self.parts:
            self.chunks.append("".join(self.parts))
        self.parts, self.size = [], 0


class PlanCollector:
    """What the plan model keeps while ezdxf's frontend draws: geometry per layer and color, texts, boxes, snaps."""

    def __init__(self, quantizer, doc_layers):
        self.q = quantizer
        self.layer_index, self.layers = {}, []
        self.doc_layers = doc_layers
        self.strokes, self.fills, self.texts = {}, {}, []
        self.boxes, self.top, self.entities = {}, -1, []
        self.layer_last_top = {}
        self.snap_cells, self.snaps = set(), []
        self.snap_shift = max(0, (QUANT_STEPS // SNAP_CELLS).bit_length() - 1)

    def layer_of_name(self, name):
        key = (name or "0").lower()
        if key not in self.layer_index:
            self.layer_index[key] = len(self.layers)
            self.layers.append({"name": name or "0", "count": 0})
        return self.layer_index[key]

    def layer_of(self, name):
        """The layer's index, counting each top-level entity that draws on it once."""
        index = self.layer_of_name(name)
        if self.layer_last_top.get(index) != self.top:
            self.layer_last_top[index] = self.top
            self.layers[index]["count"] += 1
        return index

    def grow_box(self, points):
        x0, y0 = points.min(axis=0).tolist()
        x1, y1 = points.max(axis=0).tolist()
        box = self.boxes.get(self.top)
        self.boxes[self.top] = [x0, y0, x1, y1] if box is None else [min(box[0], x0), min(box[1], y0), max(box[2], x1), max(box[3], y1)]

    def snap(self, x, y):
        cell = ((x >> self.snap_shift) << 24) ^ (y >> self.snap_shift)
        if cell not in self.snap_cells:
            self.snap_cells.add(cell)
            self.snaps.append((x, y))

    def add_path(self, codes, vertices, properties, fill_opacity=None):
        points = self.q.array(vertices)
        if points is None or len(points) < 1 or self.top < 0:
            return
        self.grow_box(points)
        listed, codes = points.tolist(), [int(code) for code in codes]
        self.snap(*listed[0])
        at = 1
        for code in codes:
            at += 1 if code in (LINE_TO, MOVE_TO) else (2 if code == CURVE3_TO else 3)
            self.snap(*listed[at - 1])
        layer, color = self.layer_of(properties.layer), properties.color[:7]
        text = path_string(codes, listed) + ("z" if fill_opacity is not None else "")
        buckets = self.fills if fill_opacity is not None else self.strokes
        buckets.setdefault((layer, color, fill_opacity), Bucket()).add(text)

    def add_text(self, line, transform, cap_height, properties):
        if self.top < 0 or not line.strip() or cap_height < MIN_TEXT_CAP:
            return
        origin = transform.transform(Vec3(0, 0, 0))
        axis = transform.transform_direction(Vec3(1, 0, 0))
        if not all(map(numpy.isfinite, (origin.x, origin.y, axis.x, axis.y))):
            return
        x, y = self.q.point(origin.x, origin.y)
        height = max(1, self.q.length(cap_height))
        angle = round(-numpy.degrees(numpy.arctan2(axis.y, axis.x)), 1)
        width = round(height * TEXT_WIDTH_PER_CHAR * len(line))
        radians = numpy.radians(angle)
        along = numpy.array([numpy.cos(radians), numpy.sin(radians)]) * width
        up = numpy.array([numpy.sin(radians), -numpy.cos(radians)]) * height
        corners = numpy.array([(x, y), (x, y) + along, (x, y) + up, (x, y) + along + up])
        self.grow_box(numpy.rint(corners).astype(numpy.int64))
        self.texts.append((self.layer_of(properties.layer), properties.color[:7], x, y, height, angle, line))


class PlanBackend(BackendInterface):
    """ezdxf's frontend draws into the collector: strokes, fills (a pattern hatch as a light fill) and nothing else."""

    def __init__(self, collector):
        self.collector = collector
        self.current = None

    def configure(self, config):
        pass

    def set_background(self, color):
        pass

    def enter_entity(self, entity, properties):
        self.current = entity

    def exit_entity(self, entity):
        pass

    def draw_point(self, pos, properties):
        self.collector.add_path([LINE_TO], [(pos.x, pos.y), (pos.x, pos.y)], properties)

    def draw_line(self, start, end, properties):
        self.collector.add_path([LINE_TO], [(start.x, start.y), (end.x, end.y)], properties)

    def draw_solid_lines(self, lines, properties):
        for start, end in lines:
            self.draw_line(start, end, properties)

    def draw_path(self, path, properties):
        if len(path):
            self.collector.add_path(path.command_codes(), path.np_vertices(), properties)

    def fill_opacity(self):
        entity = self.current
        if entity is not None and entity.dxftype() in ("HATCH", "MPOLYGON") and not entity.dxf.get("solid_fill", 0):
            return PATTERN_OPACITY
        return SOLID_OPACITY

    def draw_filled_paths(self, paths, properties):
        paths = [path for path in paths if len(path)]
        huge = sum(len(path) for path in paths) > HUGE_FILL_POINTS
        for path in paths:
            self.collector.add_path(path.command_codes(), path.np_vertices(), properties, None if huge else self.fill_opacity())

    def draw_filled_polygon(self, points, properties):
        vertices = points.np_vertices()
        if len(vertices) >= 2:
            self.collector.add_path([LINE_TO] * (len(vertices) - 1), vertices, properties, SOLID_OPACITY)

    def draw_image(self, image_data, properties):
        pass

    def clear(self):
        pass

    def finalize(self):
        pass


class PlanFrontend(TolerantFrontend):
    """Each top-level entity is numbered as it is drawn; texts are kept as strings, not glyph outlines."""

    def __init__(self, ctx, backend, settings, collector):
        super().__init__(ctx, backend, config=settings)
        self.collector = collector
        self.depth = 0

    def draw_entity(self, entity, properties):
        if self.depth == 0:
            self.collector.top = len(self.collector.entities)
            self.collector.entities.append(entity)
        self.depth += 1
        try:
            super().draw_entity(entity, properties)
        finally:
            self.depth -= 1

    def draw_text_entity(self, entity, properties):
        if isinstance(entity, BaseAttrib) and entity.has_embedded_mtext_entity:
            return self.draw_mtext_entity(entity.virtual_mtext_entity(), properties)
        self.keep_text(entity, properties)

    def draw_mtext_entity(self, entity, properties):
        self.keep_text(entity, properties)

    def keep_text(self, entity, properties):
        if is_spatial_text(Vec3(entity.dxf.extrusion)):
            return
        for line, transform, cap_height in simplified_text_chunks(entity, self.text_engine, font_face=self.get_font_face(properties)):
            self.collector.add_text(line, transform, cap_height, properties)
`;
