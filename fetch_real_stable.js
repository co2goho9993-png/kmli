import fs from 'fs';

async function fetchRealRoads() {
    console.log("Fetching REAL federal highways for European Russia (Stable query)...");
    const url = 'https://overpass-api.de/api/interpreter';
    
    // Bounding box for European Russia (up to Urals)
    // 40.0 S to 70.0 N, 20.0 W to 60.0 E
    const bbox = "40.0,20.0,70.0,60.0";
    
    const query = `[out:json][timeout:120];
(
  way["highway"~"motorway|trunk"]["ref"~"^[MAРP]-[0-9]+$"](${bbox});
);
out geom;`;

    try {
        const res = await fetch(url, { method: 'POST', body: query });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        console.log(`Received ${data.elements.length} real road segments.`);

        const features = data.elements.map(e => ({
            type: 'Feature',
            properties: { 
                ref: e.tags.ref,
                name: e.tags.name || ""
            },
            geometry: {
                type: 'LineString',
                coordinates: e.geometry.map(p => [p.lon, p.lat])
            }
        }));

        const fc = { type: 'FeatureCollection', features };
        fs.writeFileSync('C:/AI/CODING/ANTIGRAVITY/public/federal_highways.geojson', JSON.stringify(fc));
        console.log("SUCCESS: Real OSM data saved to public/federal_highways.geojson");
    } catch (e) {
        console.error("FAILED to get real data:", e.message);
    }
}

fetchRealRoads();
