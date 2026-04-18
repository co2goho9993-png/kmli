import fs from 'fs';

async function fetchGrid() {
    console.log("Fetching real OSM federal highways via grid to avoid timeouts...");
    const url = 'https://overpass-api.de/api/interpreter';
    
    // Grid bounding boxes for Central/Western Russia (Moscow, Vladimir, Tver, Ryazan, etc)
    const bboxes = [
        "54.0,35.0,56.0,38.5", // SW (Kaluga, Tula)
        "54.0,38.5,56.0,42.0", // SE (Ryazan, South Vladimir)
        "56.0,35.0,58.0,38.5", // NW (Tver, NW Moscow)
        "56.0,38.5,58.0,42.0"  // NE (Vladimir, Yaroslavl, Ivanovo)
    ];

    let allElements = [];

    for (let i = 0; i < bboxes.length; i++) {
        const bbox = bboxes[i];
        console.log(`Fetching quadrant ${i+1}/${bboxes.length}: ${bbox}`);
        const query = `[out:json][timeout:60];(way["highway"~"motorway|trunk|primary"](${bbox}););out geom;`;
        
        try {
            const res = await fetch(url, { method: 'POST', body: query });
            if (!res.ok) throw new Error("HTTP " + res.status);
            const data = await res.json();
            allElements.push(...data.elements);
            console.log(`  Got ${data.elements.length} elements.`);
            // Pause to avoid 429
            await new Promise(r => setTimeout(r, 2000));
        } catch(e) {
            console.error(`  Quadrant failed:`, e.message);
        }
    }

    // Deduplicate ways by ID
    const uniqueWays = new Map();
    allElements.forEach(e => {
        if (!uniqueWays.has(e.id)) {
            uniqueWays.set(e.id, e);
        }
    });

    const features = Array.from(uniqueWays.values()).map(e => ({
        type: 'Feature',
        properties: { ref: e.tags?.ref || "Трасса" },
        geometry: {
            type: 'LineString',
            coordinates: e.geometry.map(p => [p.lon, p.lat])
        }
    }));

    const fc = { type: 'FeatureCollection', features };
    fs.writeFileSync('C:/AI/CODING/ANTIGRAVITY/public/federal_highways.geojson', JSON.stringify(fc));
    console.log(`Grid fetch complete. Saved ${features.length} real OSM highways to static file.`);
}

fetchGrid();
