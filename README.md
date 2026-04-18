# KMLi

KMLi is a Vite + React mapping tool for assembling KML-based map compositions, styling overlays, rotating the map, and exporting the result with vector compass and scale elements.

## Live App

- Production: https://kmli-ten.vercel.app

## Features

- KML layer import
- Region and city search
- RF border, neighboring countries, shading, and federal roads overlays
- UI accent color switching
- Map rotation with compass and reset controls
- SVG export with vector compass and scale bar

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

## Stack

- React 19
- Vite 7
- Leaflet
- Turf.js

## Publish To GitHub

Create an empty GitHub repository named `KMLi`, then run:

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/<your-username>/KMLi.git
git push -u origin main
```

If you prefer SSH:

```bash
git remote add origin git@github.com:<your-username>/KMLi.git
git push -u origin main
```
