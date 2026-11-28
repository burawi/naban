# Contributing to NABAN

Keep the notation usable on a plant label and in the field. A change to the position or meaning of any existing digit requires a major specification version. Update the specification, versioned documentation, implementation and tests together when the standard changes. Preserve the meaning of previously published profiles within their specification version.

For a catalogue profile, give it a unique ID, a scientific name, localized common names, a reference age, a climate, an eight-digit code, a verification status and a sources array. Add age, size or cultivar metadata when it materially affects the code. Distinct profiles may share a scientific name. Use `provisional` for illustrative or unverified profiles and cite relevant evidence before marking a profile `verified`. Third-party material must retain applicable licensing terms.

Add a growing guide in `data/species.json` before adding a species to the catalogue. Give it a stable URL slug, a group, localized names, growing notes for English, Arabic and French, and a horticultural reference. Existing site and soil advice can be reused where the reference supports it. Add a code to `data/plants.json` when all eight values can be justified for the stated growing conditions.

When adding a photo, choose a photograph of the stated species with a license that permits reuse and cropping. Store it as a local WebP file and record its original title, author, source and license on the species entry.

When changing UI text, update the English, Arabic and French dictionaries. Check small screens, keyboard navigation, light and dark themes, Arabic RTL, and a single-page A4 print preview. Run `npm test` before proposing a change.

The [licenses](LICENSE) cover contributions to the software, specification and original plant data.
