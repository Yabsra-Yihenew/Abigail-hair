# Product image assets

The storefront uses the exact filenames below. The filename manifest is
`client/src/data/product-images.js`; product codes are not converted into
lowercase `.jpg` filenames.

| Product code | Bundled file |
| --- | --- |
| `AHF-KIDS-OIL` | `kids oil.PNG` |
| `AHF-HAIR-OIL` | `hair oil.PNG` |
| `AHF-OIL` | `treatment oil.PNG` |
| `AHF-CLEANSER` | `hair cleanser and treatment.PNG` |
| `AHF-MASK` | `Hair Mask.PNG` |
| `AHF-CREAM` | `moisturizer cream.PNG` |
| `AHF-ANTI-DANDRUFF` | `Anti-Dandruff.PNG` |

The homepage hero uses `hero.PNG` from this same folder.

There are no dedicated package images in this folder. Package cards therefore
show one clean placeholder image slot per package; product photos are not
reused as package collages. Add package artwork later without changing the
product manifest.
