"""render_dashboard: a backend-local tool. The model sends a spec, the UI draws it with D3."""

from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field, ValidationError, model_validator


class Widget(BaseModel):
    source: int | None = Field(
        None, description="Index into `sources` of the SQL this widget is based on"
    )


class Kpi(Widget):
    type: Literal["kpi"]
    label: str
    value: float | str
    delta: float | None = Field(None, description="Change as a fraction, 0.12 = +12%")


class Chart(Widget):
    type: Literal["bar", "line"]
    title: str
    x: str = Field(description="Key of the x value in each data row")
    y: str = Field(description="Key of the numeric y value in each data row")
    data: list[dict[str, Any]] = Field(min_length=1)

    @model_validator(mode="after")
    def keys_exist(self):
        if any(self.x not in row or self.y not in row for row in self.data):
            raise ValueError(f"every data row needs the keys {self.x!r} and {self.y!r}")
        return self


class Table(Widget):
    type: Literal["table"]
    title: str = ""
    columns: list[str]
    rows: list[list[Any]] = Field(min_length=1)

    @model_validator(mode="after")
    def row_width(self):
        if any(len(row) != len(self.columns) for row in self.rows):
            raise ValueError("every row needs one value per column")
        return self


class Dashboard(BaseModel):
    title: str
    widgets: list[Annotated[Kpi | Chart | Table, Field(discriminator="type")]] = Field(min_length=1)
    sources: list[str] = Field(default=[], description="The SQL queries the widgets are based on")

    @model_validator(mode="after")
    def sources_exist(self):
        if any(
            w.source is not None and not 0 <= w.source < len(self.sources) for w in self.widgets
        ):
            raise ValueError("a widget points to a source index that does not exist")
        return self


def inline_refs(schema: dict) -> dict:
    """Small models echo `$ref`/`$defs` back as data; give them one flat schema instead."""
    defs = schema.pop("$defs", {})

    def walk(node):
        if isinstance(node, dict):
            if "$ref" in node:
                return walk(defs[node["$ref"].split("/")[-1]])
            return {k: walk(v) for k, v in node.items()}
        return [walk(v) for v in node] if isinstance(node, list) else node

    return walk(schema)


EXAMPLE = (
    '{"title": "Sales 2025", "sources": ["SELECT ..."], "widgets": ['
    '{"type": "kpi", "label": "Revenue", "value": 1234.5, "source": 0}, '
    '{"type": "bar", "title": "Revenue by month", "x": "month", "y": "revenue", '
    '"data": [{"month": "2025-01", "revenue": 100.0}], "source": 0}]}'
)

TOOL = {
    "name": "render_dashboard",
    "description": "Show a dashboard to the user: KPI tiles, bar/line charts and tables built from "
    "query results you already have. Put the actual numbers in the widgets, list the SQL you used "
    f"in `sources` and point each widget at it. Example input: {EXAMPLE}",
    "input_schema": inline_refs(Dashboard.model_json_schema()),
}


def render(args: dict) -> tuple[str, bool, dict | None]:
    """Returns (tool result text, is_error, validated spec)."""
    try:
        spec = Dashboard.model_validate(args)
    except ValidationError as e:
        return (
            f"invalid dashboard spec: {e}\nFill the widgets with rows returned by run_query; "
            "run the queries first if you have not.",
            True,
            None,
        )
    return f"dashboard rendered with {len(spec.widgets)} widgets", False, spec.model_dump()
