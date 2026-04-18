import fs from 'fs';

async function test() {
    console.log("Fetching Western Russia OSM highways...");
    // 54.0 S to 57.0 N, 35.0 W to 42.0 E covers Moscow, Vladimir, Ryazan, Kaluga, Tula
    const q = '[out:json][timeout:300][maxsize:1073741824];(way["highway"~"motorway|trunk"](54.0,35.0,57.0,42.0););out geom;';
    try {
        const r = await fetch('https://overpass-api.de/api/interpreter', {
            method:'POST',
            body:q
        });
        if (!r.ok) {
            console.log("Failed Response: ", r.status);
            return;
        }
        const d = await r.json();
        console.log('Elements: ', d.elements.length);
        
        const fc = {
            type: 'FeatureCollection',
            features: d.elements.map(e => ({
                type: 'Feature',
                properties: { ref: e.tags?.ref || "Трасса" },
                geometry: {
                    type: 'LineString',
                    coordinates: e.geometry.map(p => [p.lon, p.lat])
                }
            }))
        };
        fs.writeFileSync('C:/AI/CODING/ANTIGRAVITY/public/federal_highways.geojson', JSON.stringify(fc));
        console.log("Saved properly!");

    } catch(e) {
        console.error('Error', e.message);
    }
}
test();
