import type { Photo } from './archive.ts'

// Local illustrations for the fictional demo. Only these files may be served from the workspace.
export const photos = new Map<string, Photo & {file: string}>([
  ['house-among-pines', {
    url: '/assets/photos/pines.jpg',
    file: 'pexels-akemiyu-26812642.jpg',
    alt: 'Pine trunks in front of a white frame enclosing a timber-clad balcony',
    credit: 'akemiyu / Pexels · 26812642',
  }],
  ['rain-court', {
    url: '/assets/photos/court.jpg',
    file: 'pexels-nici-gottstein-138431104-18950082.jpg',
    alt: 'An amber entrance set into a white facade beneath a canopy of trees',
    credit: 'Nici Gottstein / Pexels · 18950082',
  }],
  ['canopy-room', {
    url: '/assets/photos/canopy.jpg',
    file: 'pexels-luchik-14686150.jpg',
    alt: 'A cantilevered upper floor above a garden and a dark glazed facade',
    credit: 'Luchik / Pexels · 14686150',
  }],
])
