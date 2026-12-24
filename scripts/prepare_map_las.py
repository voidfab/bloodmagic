#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = ["laspy==2.7.0", "lazrs==0.9.0", "numpy==2.5.5"]
# ///
"""Stream a LAS or LAZ survey to a local, uncompressed Map Atlas extract."""

import argparse
import math
from pathlib import Path

import laspy
import numpy as np


def extract(source, destination, bounds=None, codes=None, every=1, chunk=250_000):
    if destination.suffix.lower() != ".las":
        raise ValueError("Choose an output filename ending in .las")
    if every < 1:
        raise ValueError("--every must be positive")
    if bounds:
        left, bottom, right, top = bounds
        if not all(map(math.isfinite, bounds)) or left > right or bottom > top:
            raise ValueError("Use finite bounds in xmin ymin xmax ymax order")
    if codes and any(not 0 <= n <= 255 for n in codes):
        raise ValueError("LAS class codes must be between 0 and 255")

    with laspy.open(source) as reader:
        header = reader.header.copy()
        if str(header.version) not in {"1.2", "1.3", "1.4"}:
            raise ValueError("Use a LAS or LAZ file with version 1.2 through 1.4")
        if header.point_format.id in (4, 5, 9, 10):
            raise ValueError("Waveform packet references cannot be copied to a stand-alone extract")

        # Keep the point layout, classification lookup and georeferencing.
        # Strip container indexes, compression and vendor metadata. A short
        # extended CRS record can be made visible in the ordinary VLR area.
        header.vlrs[:] = [
            v for v in header.vlrs
            if v.user_id == "LASF_Projection"
            or (v.user_id == "LASF_Spec" and v.record_id in (0, 4))
        ]
        for v in header.evlrs or []:
            if v.user_id == "LASF_Projection":
                if len(v.record_data_bytes()) > 65535:
                    raise ValueError("The coordinate reference is too large for a standard VLR")
                header.vlrs.append(v)
        header.evlrs = None
        header.extra_vlr_bytes = b""
        header.extra_header_bytes = b""
        header.start_of_waveform_data_packet_record = 0

        seen = matched = saved = 0
        # Exclusive creation also protects the source if the paths coincide.
        stream = destination.open("xb")
        try:
            with stream, laspy.open(stream, mode="w", header=header, do_compress=False,
                                    closefd=False) as writer:
                for points in reader.chunk_iterator(chunk):
                    seen += len(points)
                    keep = np.ones(len(points), dtype=bool)
                    if bounds:
                        keep &= (points.x >= left) & (points.x <= right)
                        keep &= (points.y >= bottom) & (points.y <= top)
                    if codes:
                        keep &= np.isin(np.asarray(points.classification), codes)
                    # Preserve selection phase between chunks, including
                    # chunks where all or almost all points were rejected.
                    indices = np.flatnonzero(keep)
                    selected = indices[(-matched) % every::every]
                    matched += len(indices)
                    if len(selected):
                        writer.write_points(points[selected])
                        saved += len(selected)
                if seen != reader.header.point_count:
                    raise ValueError("The source ended before its declared point count")
                if not saved:
                    raise ValueError("No points matched the requested bounds and classes")
        except BaseException:
            destination.unlink(missing_ok=True)
            raise
    return seen, matched, saved


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path, help="new .las file, never overwritten")
    parser.add_argument("--bounds", nargs=4, type=float, metavar=("XMIN", "YMIN", "XMAX", "YMAX"),
                        help="inclusive rectangle in the original XY coordinates")
    parser.add_argument("--class-code", type=int, action="append", dest="codes",
                        help="retain this LAS class, repeat to include more classes")
    parser.add_argument("--every", type=int, default=1, metavar="N",
                        help="keep every Nth matching point, beginning with the first")
    args = parser.parse_args()
    try:
        seen, matched, saved = extract(**vars(args))
    except (OSError, ValueError, laspy.errors.LaspyException) as exc:
        parser.error(str(exc))
    print(f"Read {seen:,} returns, matched {matched:,}, saved {saved:,} to {args.destination}")
    if saved > 240_000:
        print("Map Atlas will display a sample. Crop more tightly to see every return.")


if __name__ == "__main__":
    main()
