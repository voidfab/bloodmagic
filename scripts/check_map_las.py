#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = ["laspy==2.7.0", "lazrs==0.9.0", "numpy==2.5.5"]
# ///
"""Regression checks for the optional, offline LAS/LAZ extractor."""

import io
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import laspy
import numpy as np

from prepare_map_las import extract

HERE = Path(__file__).resolve().parent
FIXTURE = HERE / "fixtures" / "map-grid.laz"


def make_fixture():
    # Compress the browser test's RGB grid with an independent implementation.
    raw = subprocess.check_output(
        ["node", "-e", "process.stdout.write(require('./map_fixtures.cjs').laser())"],
        cwd=HERE,
    )
    cloud = laspy.read(io.BytesIO(raw))
    FIXTURE.parent.mkdir(exist_ok=True)
    cloud.write(FIXTURE)


class ExtractTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name) / "area.las"

    def test_bounds_and_phase(self):
        source = laspy.read(FIXTURE)
        # Include the boundary rows and both classes. The interval does not
        # divide the chunk size and the last selected record is on a corner.
        counts = extract(FIXTURE, self.out, (562428, 5115604, 562468, 5115644),
                         codes=[2, 5], every=3, chunk=7)
        self.assertEqual(counts, (64, 25, 9))
        got = laspy.read(self.out)
        self.assertFalse(got.header.are_points_compressed)
        self.assertEqual(got.header.point_count, 9)
        self.assertEqual(got.header.point_format, source.header.point_format)
        self.assertEqual(got.header.vlrs[0].record_data_bytes(),
                         source.header.vlrs[0].record_data_bytes())
        np.testing.assert_array_equal(got.header.scales, source.header.scales)
        np.testing.assert_array_equal(got.header.offsets, source.header.offsets)
        indices = [y * 8 + x for y in range(1, 6) for x in range(2, 7)]
        np.testing.assert_array_equal(got.points.array, source.points.array[indices[::3]])

    def test_legacy_returns(self):
        source = self.out.with_name("legacy.las")
        grid = laspy.create(point_format=3, file_version="1.2")
        grid.x = np.arange(9, dtype=float)
        grid.classification = [2, 5, 1] * 3
        grid.withheld[3] = 1
        grid.write(source)
        self.assertEqual(extract(source, self.out, codes=[2], chunk=2), (9, 3, 3))
        np.testing.assert_array_equal(laspy.read(self.out).withheld, [0, 1, 0])

    def test_fail_without_replacing_or_leaving_partial_files(self):
        for options in (dict(codes=[99]), dict(every=0), dict(codes=[300]),
                        dict(bounds=(1, 0, 0, 1)), dict(bounds=(0, 0, 1, np.inf))):
            with self.assertRaises(ValueError):
                extract(FIXTURE, self.out, **options)
            self.assertFalse(self.out.exists())
        self.out.write_bytes(b"already here")
        with self.assertRaises(FileExistsError):
            extract(FIXTURE, self.out)
        self.assertEqual(self.out.read_bytes(), b"already here")


if __name__ == "__main__":
    if sys.argv[1:] == ["--make-fixture"]:
        make_fixture()
    else:
        unittest.main()
