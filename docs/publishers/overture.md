# Overture Maps Foundation

A foundation that turns OpenStreetMap and other open sources into one map of the world with a fixed
schema and IDs that last from release to release ([overturemaps.org](https://overturemaps.org/)). We
keep what falls on Portugal: the roads, and the places people live in.

## Source

Overture's public bucket on Amazon S3, `overturemaps-us-west-2.s3.us-west-2.amazonaws.com`, read
anonymously over HTTPS by the `overture` library in
[their folder](../../apps/gatekeeper/src/publishers/overture/). A release a month,
`release/YYYY-MM-DD.N/theme=…/type=…/part-NNNNN-….zstd.parquet`; the bucket keeps the last two. Five
feeds:

| Feed                            | What                                             | December 2026 | Stream |
| ------------------------------- | ------------------------------------------------ | ------------- | ------ |
| `overture-main-roads-feed`      | `class` motorway, trunk and primary              | 100,536 rows  | 50 MiB |
| `overture-secondary-roads-feed` | secondary                                        | 79,404        | 39 MiB |
| `overture-tertiary-roads-feed`  | tertiary                                         | 149,668       | 76 MiB |
| `overture-minor-roads-feed`     | unclassified                                     | 88,315        | 54 MiB |
| `overture-localities-feed`      | cities, towns, villages, hamlets, neighbourhoods | 28,647        | 11 MiB |

Each runs weekly: a listing of the releases and one of the theme's files. When the newest release is
the one the last collection read, that is all. A release whose newest file is under twelve hours old
may still be uploading, so the one before it is taken.

`unclassified` is OpenStreetMap's name for a public road below tertiary, not for one nobody has classed.
They are here because they are the way to many beaches and hamlets: without them 76 of 730 beaches and surf spots
were over a kilometre from any road, and with them 25, among them the islands only a boat reaches. Residential streets, service roads and
tracks are not collected. Driving times worked out on these four roads feeds were within 8% of the same times
with every street for nine pairs of places in ten.

## Finding Portugal in the world's roads

The roads are 128 files of about 660 MB, sorted by place, and nothing in the bucket says which file
holds which place. (Overture's STAC catalogue does, on another host, but this library was written where
that host could not be reached.) So a collection:

1. reads every file's footer, 258 MB in all, and keeps the row groups whose bounding box meets
   Portugal's: 137 of 16,384, in two files, in December 2026;
2. for each, reads the class of its 20,000 or so rows, then the lines of those wanted, and keeps the
   ones whose middle point falls on Portugal (`src/portugal-tiles.ts`, the outline Ookla's tiles are
   sorted by, right to about a kilometre along the border);
3. only then reads their speed limits, access rules and road numbers.

That is some 650 MB and 800 requests a roads feed, once a release, in under a minute from here. Node was
busy 18 to 19 s, and it ran with a 48 MB heap and under 80 MB in all: a footer describes some 12,000 column chunks,
which decoded together do not fit in a Worker, so each row group's are dropped as they are read. The localities
are one file and take a few seconds.

Every range is bound to the version the listing named (`If-Match`), and asked for up to three times.

The reader takes nested columns, data pages of both versions, plain and dictionary encodings, and
Zstandard, through workerd's `node:zlib`. Anything else fails the collection.

## What the rows say

- **`id`** is Overture's, kept from one release to the next while the thing is the same.
- **A segment is a piece of a road**, not the whole of it: `ref` (`A 1`, `EN 125`) puts them together.
  Segments that meet share a point, exactly, which is how a network is built from them; one that only
  crosses above or below another does not.
- **`max_speed_kmh`** is the limit for every vehicle at every hour over more than half the segment. It
  is empty for three segments in four, where nobody has recorded one: that is not a road without a limit.
- **`one_way`** is the direction traffic may take along the line as it is drawn. Restrictions that hold
  only at some hours, or on part of the segment, are left out.
- **`municipal_seat`** marks the 308 seats of municipalities, and `district_seat` those of districts and
  autonomous regions. `municipality` and `district` are names, as Overture has them.
- **`class`** is empty for neighbourhoods, and for the localities Overture took from a parish's outline.
- Municipalities, districts and the country are divisions of Overture's too. They are left out: DGT draws
  them.

## Licence

Overture states [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) for both themes, because
they are made from OpenStreetMap, and [asks](https://docs.overturemaps.org/attribution) for
OpenStreetMap's credit beside its own. ODbL is share-alike for databases: whoever publishes a database
made from these rows must publish it under the same terms. A map or a figure worked out from them only has
to carry the credit.
