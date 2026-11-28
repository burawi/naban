# NABAN — نَبْعَن

**Specification version 1.0.0**

NABAN is an open, human-readable notation for the essential care requirements and biological seasons of outdoor plants. Each code has eight digits. It can be read, remembered, shared and printed on a plant label without a phone, calculator or internet connection.

## Code structure

Read the digits from left to right, including on Arabic labels. For example, the olive profile reads `44247174`. The letters below identify positions in documentation and are omitted from actual codes.

| Position | Attribute | Symbol | Allowed digits |
| --- | --- | --- | --- |
| 1 | Water requirement | W | 1–4 |
| 2 | Sunlight requirement | S | 1–4 |
| 3 | Minimum temperature | L | 1–4 |
| 4 | Maximum temperature | U | 1–4 |
| 5 | Planting season | P | 0–9 |
| 6 | Flowering season | F | 0–9 |
| 7 | Harvest season | H | 0–9 |
| 8 | Dormancy season | D | 0–9 |

Store codes as strings. Validate exactly eight ASCII digits with `^[1-4]{4}[0-9]{4}$` and an exact-length check. A syntactically valid code may describe conditions unsuitable for a given plant.

## Water

Position 1 specifies litres per plant per week under dry summer conditions. Multiply the summer quantity by the season’s multiplier.

| Digit | Spring ×0.50 | Summer ×1.00 | Autumn ×0.50 | Winter ×0.25 |
| --- | ---: | ---: | ---: | ---: |
| 1 | 2.5 L | 5 L | 2.5 L | 1.25 L |
| 2 | 5 L | 10 L | 5 L | 2.5 L |
| 3 | 10 L | 20 L | 10 L | 5 L |
| 4 | 20 L | 40 L | 20 L | 10 L |

These targets are approximate. Account for rainfall, soil moisture and plant size. Record reference age and size as profile metadata.

## Direct sunlight and temperature

| Digit | Position 2 · direct sunlight per day | Position 3 · minimum | Position 4 · maximum |
| --- | --- | ---: | ---: |
| 1 | 0–2 hours | −15 °C | 25 °C |
| 2 | 2–4 hours | −5 °C | 35 °C |
| 3 | 4–6 hours | 0 °C | 40 °C |
| 4 | 6 hours or more | 10 °C | 45 °C |

Temperatures indicate approximate tolerance categories. The categories give neither ideal growing temperatures nor guaranteed survival limits.

## Universal season codes

| Digit | Season |
| --- | --- |
| 0 | None |
| 1 | Spring |
| 2 | Summer |
| 3 | Autumn |
| 4 | Winter |
| 5 | Spring + Summer |
| 6 | Summer + Autumn |
| 7 | Autumn + Winter |
| 8 | Winter + Spring |
| 9 | All year |

Positions 5–8 independently use the same table. Three-season combinations and nonconsecutive pairs are outside the encoding.

The initial implementation uses Northern Hemisphere meteorological seasons.

| Season | Months |
| --- | --- |
| Spring | March–May |
| Summer | June–August |
| Autumn | September–November |
| Winter | December–February |

## Examples

All four examples refer to two-year-old plants grown outdoors in Mediterranean conditions. They are illustrative provisional profiles with care values that have yet to be scientifically validated.

| Plant | Code | Summer water | Direct sunlight/day | Temperature | Planting | Flowering | Harvest | Dormancy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Olive tree | `44247174` | 40 L/week | 6+ hours | −5 to 45 °C | Autumn + Winter | Spring | Autumn + Winter | Winter |
| Fig tree | `34247664` | 20 L/week | 6+ hours | −5 to 45 °C | Autumn + Winter | Summer + Autumn | Summer + Autumn | Winter |
| Pomegranate | `34247564` | 20 L/week | 6+ hours | −5 to 45 °C | Autumn + Winter | Spring + Summer | Summer + Autumn | Winter |
| Dragon fruit | `23321560` | 10 L/week | 4–6 hours | 0 to 35 °C | Spring | Spring + Summer | Summer + Autumn | None |

Winter dormancy in the olive example describes seasonal growth slowdown.

## Plant profiles

The [public JSON database](data/plants.json) represents profiles with a unique `id`, `scientificName`, localized `names`, `referenceAgeYears`, `climate`, `code`, `status` and `sources` array. Multiple profiles may share a scientific name when age, size, climate or cultivar materially changes the code. Add supporting sources to published profiles as evidence becomes available.

## Scope and versioning

The notation leaves out air humidity, soil composition, soil pH, drainage, fertilization, pruning, pests, diseases, wind and salinity. Use it as a compact reference for everyday outdoor care.

NABAN follows semantic versioning. Changing the position or meaning of a digit requires a major version. Keep published interpretations attached to the specification version under which they were issued.

## License

NABAN contributors license this specification and the original plant database content under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [MIT License](LICENSE) applies to the software. Third-party material remains subject to its own terms.

**Eight digits to understand your plant.**

**ثمانية أرقام للعناية بنباتك.**
