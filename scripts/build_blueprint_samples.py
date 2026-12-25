#!/usr/bin/env python3
"""Regenerate the original pump annex sheets for Blueprint Studio.

Use Python with ezdxf 1.4.5 and reportlab 5.2.0. Neither is a runtime
dependency. The examples contain schematic dimensions for tracing practice.
"""

import math
from pathlib import Path

import ezdxf
from ezdxf import units
from reportlab.lib.colors import HexColor
from reportlab.pdfgen.canvas import Canvas

out = Path(__file__).resolve().parents[1] / "docs/web_blueprint_studio/samples"
ezdxf.options.write_fixed_meta_data_for_testing = True
out.mkdir(exist_ok=True)
d = ezdxf.new("R2010", setup=False)
d.units = units.MM
for key in (
    "Perimeter",
    "Cross girders",
    "Columns",
    "Arc test",
    "Bay 2",
    "Plant",
    "Structure",
    "Pads",
):
    d.layers.add(key)
ms = d.modelspace()
boundary = [
    (0, 0),
    (20000, 0),
    (20000, 5000),
    (25000, 5000),
    (25000, 17000),
    (20000, 17000),
    (20000, 30000),
    (0, 30000),
    (0, 22000),
    (-3000, 22000),
    (-3000, 17000),
    (0, 17000),
]
ms.add_lwpolyline(boundary, close=True, dxfattribs={"layer": "Perimeter"})
for y in (0, 5000, 10000, 15000, 20000, 25000, 30000):
    ms.add_line((0, y), (20000, y), dxfattribs={"layer": "Cross girders"})
for x in (4000, 16000):
    ms.add_line((x, 0), (x, 30000), dxfattribs={"layer": "Structure"})
block = d.blocks.new("POST", base_point=(250, 250))
block.add_lwpolyline([(0, 0), (500, 0), (500, 500), (0, 500)], close=True)
ref = ms.add_blockref("POST", (0, 0), dxfattribs={"layer": "Columns"})
ref.grid(size=(7, 2), spacing=(5000, 20000))
ms.add_arc((10000, 25000), 3200, 0, 180, dxfattribs={"layer": "Arc test"})
ms.add_ellipse((10000, 25000), (2800, 0), 0.64, dxfattribs={"layer": "Plant"})
ms.add_spline(
    [(20000, 6000), (22000, 6400), (23500, 8000), (24500, 11000)],
    dxfattribs={"layer": "Plant"},
)
ms.add_lwpolyline(
    [
        (4000, 5000, 0, 0, 0.35),
        (16000, 5000, 0, 0, 0),
        (16000, 8000, 0, 0, 0),
        (4000, 8000, 0, 0, 0),
    ],
    close=True,
    dxfattribs={"layer": "Bay 2"},
)
for i in (7000, 13000):
    ms.add_circle((i, 14500), 1850, dxfattribs={"layer": "Plant"})
    ms.add_polyline2d(
        [(i - 2350, 12000), (i + 2350, 12000), (i + 2350, 17000), (i - 2350, 17000)],
        close=True,
        dxfattribs={"layer": "Pads"},
    )
ms.add_text("PUMP HOUSE 04", dxfattribs={"height": 400}).set_placement((6500, 20100))
d.saveas(out / "pump-annex.dxf")
assert len(list(ref.multi_insert())) == 14
# Each sheet is 480 x 600 points. The 20 m datum line has a span of 240 pts.
c = Canvas(
    str(out / "pump-annex.pdf"), pagesize=(480, 600), invariant=1, pageCompression=0
)
c.setTitle("Pier 09 / Pump annex")
c.setAuthor("BloodMagic")
c.setSubject("Blueprint Studio / schematic tracing exercise")
for i in [1, 2, 3]:
    c.setFillColor(HexColor("#f9f8ef"))
    c.rect(0, 0, 480, 600, fill=1, stroke=0)
    c.setStrokeColor(HexColor("#193549"))
    c.setFillColor(HexColor("#193549"))
    c.setLineWidth(0.7)
    c.rect(17, 17, 446, 566)
    c.line(17, 70, 463, 70)
    c.setFont("Helvetica-Bold", 13)
    c.drawString(31, 44, "PIER 09    /    PUMP ANNEX")
    c.setFont("Courier", 8)
    c.drawString(31, 30, "SURVEY CONTROL    •    A-" + str(i).zfill(3))
    c.setFont("Helvetica-Bold", 10)
    c.drawRightString(450, 44, ["GROUND FRAME", "TRANSFER PLATE", "UPPER BEAMS"][i - 1])
    c.setFont("Courier", 8)
    c.drawRightString(450, 30, "SHEET 0" + str(i) + "   |   03")
    c.setLineWidth(0.32)
    c.line(35, 535, 445, 535)
    c.setFont("Courier", 8)
    c.drawString(35, 551, "NORTH QUAY   /   STRUCTURE")
    c.drawRightString(445, 551, "DRAWING   09.0" + str(i))
    X = lambda x: 100 + x * 12 / 1000
    Y = lambda y: 128 + y * 12 / 1000
    c.setFont("Helvetica-Bold", 7)
    for axis in range(5):
        x = 100 + 60 * axis
        c.setDash([6, 3, 1, 3])
        c.line(x, 115, x, 507)
        c.setDash()
        c.circle(x, 514, 7)
        c.drawCentredString(x, 511.5, "ABCDE"[axis])
    for axis in range(7):
        y = 128 + 60 * axis
        c.setDash([6, 3, 1, 3])
        c.line(48, y, 421, y)
        c.setDash()
        c.circle(428, y, 7)
        c.drawCentredString(428, y - 2.5, str(axis + 1))
    c.setLineWidth(1.7)
    coords = boundary if i == 1 else [(0, 0), (20000, 0), (20000, 30000), (0, 30000)]
    for j, (x, y) in enumerate(coords):
        u, v = coords[(j + 1) % len(coords)]
        c.line(X(x), Y(y), X(u), Y(v))
    c.setLineWidth(0.8)
    for x in [100, 148, 292, 340]:
        c.line(x, 128, x, 488)
        for y in range(128, 489, 60):
            c.rect(x - 3, y - 3, 6, 6, fill=1)
    c.setLineWidth(0.4)
    for x in [105, 297]:
        for y in range(132, 488, 60):
            c.rect(x, y, 37, 52)
            for k in range(1, 7):
                c.line(x + 5 * k, y, x + 5 * k, y + 52)
    if i == 1:
        c.setLineWidth(0.6)
        for x in [184, 256]:
            for y in [190, 302, 431]:
                c.rect(x - 27, y - 28, 54, 56)
                for r in (18, 22):
                    c.circle(x, y, r)
                for k in range(8):
                    a = k * math.pi / 4
                    c.circle(x + 20 * math.cos(a), y + 20 * math.sin(a), 1)
        c.setFont("Helvetica-Bold", 9)
        c.drawCentredString(220, 245, "PUMP GALLERY")
        c.drawCentredString(220, 357, "PUMP GALLERY")
        for n in range(3):
            c.rect(354, 199 + 46 * n, 34, 31)
            for m in range(1, 9):
                c.line(354, 199 + 46 * n + m * 3.4, 388, 199 + 46 * n + m * 3.4)
    else:
        if i == 2:
            c.rect(160, 165, 120, 285)
            c.line(160, 165, 280, 450)
            c.line(160, 450, 280, 165)
            c.setFont("Helvetica-Bold", 9)
            c.drawCentredString(220, 370, "VOID")
        for y in [150, 460] if i == 2 else list(range(135, 480, 60)):
            c.rect(148, y, 144, 16)
            for j in range(12):
                x = 148 + j * 12
                c.line(x, y, x + 12, y + 16)
                c.line(x, y + 16, x + 12, y)
    c.setFont("Courier-Bold", 8)
    c.line(100, 101, 340, 101)
    for x in [100, 340]:
        c.line(x, 96, x, 125)
        c.line(x - 4, 97, x + 4, 105)
    c.drawCentredString(220, 88, "20 000 mm")
    c.showPage()
c.save()
