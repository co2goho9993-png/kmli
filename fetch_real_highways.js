import fs from 'fs';

async function fetchWays() {
    try {
        console.log("Fetching ALL federal highways for Russia from Overpass...");
        const u = 'https://overpass-api.de/api/interpreter';
        
        // Use a 300 second timeout to ensure it finishes
        const q = `[out:json][timeout:300];
area["ISO3166-1"="RU"]->.searchArea;
(
  way["highway"~"motorway|trunk"](area.searchArea);
);
out geom;`;
        
        const r = await fetch(u, { method: 'POST', body: q });
        if (!r.ok) throw new Error("HTTP " + r.status);
        const d = await r.json();
        
        const fc = {
            type: 'FeatureCollection',
            features: d.elements.map(e => ({
                type: 'Feature',
                properties: { ref: e.tags.ref || "Route", name: e.tags.name || "Highway" },
                geometry: {
                    type: 'LineString',
                    coordinates: e.geometry.map(p => [p.lon, p.lat])
                }
            }))
        };
        fs.writeFileSync('C:/AI/CODING/ANTIGRAVITY/public/federal_highways.geojson', JSON.stringify(fc));
        console.log('Fetched ' + d.elements.length + ' highways successfully.');
    } catch(e) {
        console.log('Err:', e.message);
    }
}
fetchWays();
