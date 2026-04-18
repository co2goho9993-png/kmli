import fs from 'fs';

async function fetchFederal() {
    console.log("Fetching precisely the major federal M-routes for all of Russia...");
    const url = 'https://overpass-api.de/api/interpreter';
    
    // Target only the most important federal routes to keep data size manageable
    const query = `[out:json][timeout:180];
area["ISO3166-1"="RU"]->.a;
(
  way["highway"~"motorway|trunk"]["ref"~"^M-[0-9]+$"](area.a);
  way["highway"~"motorway|trunk"]["ref"~"^A-10[78]$"](area.a);
);
out geom;`;

    try {
        const res = await fetch(url, { method: 'POST', body: query });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        console.log(`Received ${data.elements.length} segments.`);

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
        console.log("Saved real federal highways to public/federal_highways.geojson");
    } catch (e) {
        console.error("Fetch failed:", e.message);
    }
}

fetchFederal();
