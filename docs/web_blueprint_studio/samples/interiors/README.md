# Interiors sample records

Open [Interiors](../../interiors.html) or [follow the reconstruction steps](../../../../examples/interiors/recipe/README.md). Each BMR1 file contains a drawing, camera poses, optics, working source images and corrected photographs. Freiburg also includes the registered depth planes. The BMI1 gallery index contains the same camera and drawing records and smaller contact images. Select a room to load its full file.

[Play the Freiburg check](../../interiors.html?room=freiburg&view=3&cell=360,245&tour=compare) or [compare the same point across views](../../interiors.html?room=freiburg&view=3&sheet=compare&cell=360,245&angles=3d). Both use the existing 16-view file. The [sequence recipe](../../../../examples/interiors/recipe/README.md#check-a-recording-outside-the-chosen-views) covers the rest of the recording.

| Record | Positions | Views | Basis for scale |
|---|---:|---:|---|
| [Berlin](berlin.bmr) | 16 | 16 | Assumed 2.04 m hall door |
| [Alameda](alameda.bmr) | 16 | 16 | Nine risers assumed to total 1.62 m |
| [Rotunda](rotunda.bmr) | 1 | 6 | Assumed 1.55 m eye height |
| [Machine shop](shop.bmr) | 1 | 6 | Assumed 1.55 m eye height |
| [St Fagans](museum.bmr) | 1 | 6 | Assumed 1.55 m eye height |
| [Freiburg](freiburg.bmr) | 16 | 16 | Recorded optical-axis depth, 5,000 units per metre |

The drawings interpret visible details. Missing faces and repeated details are simplified. Check an independent dimension before using a scale. These are examples for visual review.

## Image and calibration credits

The repository's software licence applies to the code. The following terms cover the photographs and adapted sensor records, including their thumbnails.

- **Berlin and Alameda** are selections from [Zip-NeRF](https://jonbarron.info/zipnerf/) by Jonathan T. Barron, Ben Mildenhall, Dor Verbin, Pratul P. Srinivasan and Peter Hedman. Data released with [SMERF](https://smerf-3d.github.io/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We resized and re-encoded fisheye images, transformed the published cameras to a local frame and extracted rectilinear views.
- **Freiburg** uses [TUM RGB-D](https://cvg.cit.tum.de/data/datasets/rgbd-dataset), `freiburg3_long_office_household`, by Jürgen Sturm and colleagues under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We selected, synchronized, cropped and re-encoded colour images, interpolated poses and repacked depth samples.
- **Rotunda, Machine shop and St Fagans** use tonemapped [Sepulchral Chapel Rotunda](https://polyhaven.com/a/sepulchral_chapel_rotunda) by Andreas Mischok, [Machine Shop 02](https://polyhaven.com/a/machine_shop_02) by Sergej Majboroda and [St. Fagans Interior](https://polyhaven.com/a/st_fagans_interior) by Morgan Evans. Published by [Poly Haven](https://polyhaven.com/license) under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). We resized each sphere and extracted six perspective views from its centre.

Each record includes a source card. Keep the credits with copies and adaptations.
