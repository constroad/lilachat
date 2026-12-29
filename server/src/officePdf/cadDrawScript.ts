import { CAD_READ_SCRIPT } from './cadReadScript.js';

export { CAD_SUMMARY_PREFIX, EMPTY_PLAN_EXIT } from './cadReadScript.js';

/** The plan on one A3 page as SVG, for the PDF: the shared reading (`cadReadScript.ts`) and ezdxf's SVG backend. */
export const CAD_DRAW_SCRIPT = CAD_READ_SCRIPT + String.raw`

def draw(doc, space, extents, strays, svg_path):
    width, height = (420, 297) if extents.size.x >= extents.size.y else (297, 420)
    backend = svg.SVGBackend()
    settings = config.Configuration(
        background_policy=config.BackgroundPolicy.WHITE,
        color_policy=config.ColorPolicy.COLOR,
        hatching_timeout=HATCH_SECONDS,
        min_hatch_line_distance=max(extents.size.x, extents.size.y) / HATCH_LINES_ACROSS,
    )
    left_out = strays | NOT_FINITE
    frontend = TolerantFrontend(RenderContext(doc), backend, config=settings)
    frontend.draw_layout(space, finalize=True, filter_func=lambda entity: id(entity) not in left_out)
    page = layout.Page(width, height, layout.Units.mm, margins=layout.Margins.all(10))
    render_box = BoundingBox2d([extents.extmin, extents.extmax]) if strays else None
    drawing = backend.get_string(page, settings=layout.Settings(fit_page=True), render_box=render_box)
    with open(svg_path, "w", encoding="utf-8") as out:
        out.write(NOT_A_NUMBER_PATH.sub("", drawing))


def main(dxf_path, svg_path):
    doc = read_plan(dxf_path)
    repair_references(doc)
    space, boxes = first_drawn_layout(doc)
    if space is None:
        sys.exit(EMPTY_PLAN_EXIT)
    extents, strays = plan_extents(boxes)
    COUNTS["strays"] = len(strays) + len(NOT_FINITE)
    draw(doc, space, extents, strays, svg_path)
    COUNTS["space"] = "model" if space.is_modelspace else "paper"
    print("obrix-cad " + json.dumps(COUNTS), file=sys.stderr)


main(sys.argv[1], sys.argv[2])
`;
