# Kinetics Physiotherapy — website image library

All public website images belong in this folder. The website references these local paths; it does not depend on remote Unsplash URLs.

## Clinic images
- `clinic/hero.svg` — homepage hero image
- `clinic/about.svg` — About section image
- `clinic/gallery-clinic.svg` — clinic interior/gallery
- `clinic/gallery-care.svg` — patient care/gallery
- `clinic/gallery-rehab.svg` — rehabilitation/gallery
- `clinic/gallery-mobility.svg` — mobility/gallery
- `clinic/gallery-equipment.svg` — equipment/gallery

## Doctor images
- `doctors/dr-ravi.svg` — Dr. Ravi profile image
- `doctors/dr-nishath.svg` — Dr. Nishath profile image

The included SVGs are clearly labelled placeholders, not photographs of the doctors or the actual clinic. Replace them with clinic-owned photographs before publishing. If you use JPG/PNG/WebP instead, update `src/config/clinic.ts` and the corresponding `photo_url` values in the `doctors` table. Keep patient/clinical documents out of this public folder.

Recommended photo format: JPG or WebP, landscape 4:3 for clinic/gallery, portrait 3:4 for doctor profile photos; optimise images to keep file sizes small. Obtain consent before publishing identifiable people.
