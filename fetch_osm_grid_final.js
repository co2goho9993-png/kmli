import fs from 'fs';

async function fetchGrid() {
    console.log("Fetching real OSM federal highways via grid...");
    const url = 'https://overpass-api.de/api/interpreter';
    
    // Bounds for Central Federal District and surrounding
    const minLat = 50.0, maxLat = 60.0;
    const minLon = 31.0, maxLon = 48.0;
    
    const stepsLat = 2; // 5 degree steps
    const stepsLon = 3; // ~5.6 degree steps
    
    const dLat = (maxLat - minLat) / stepsLat;
    const dLon = (maxLon - minLon) / stepsLon;

    let allElements = [];

    let count = 0;
    const total = stepsLat * stepsLon;

    for (let i = 0; i < stepsLat; i++) {
        for (let j = 0; j < stepsLon; j++) {
            count++;
            const sLat = minLat + i * dLat;
            const nLat = sLat + dLat;
            const wLon = minLon + j * dLon;
            const eLon = wLon + dLon;
            
            const bbox = `${sLat},${wLon},${nLat},${eLon}`;
            console.log(`Fetching quadrant ${count}/${total}: ${bbox}`);
            const query = `[out:json][timeout:60];(way["highway"~"motorway|trunk"](${bbox}););out geom;`;
            
            let success = false;
            let attempts = 0;
            while (!success && attempts < 3) {
                attempts++;
                try {
                    const res = await fetch(url, { method: 'POST', body: query });
                    if (!res.ok) throw new Error("HTTP " + res.status);
                    const data = await res.json();
                    if (data && data.elements) {
                        allElements.push(...data.elements);
                        console.log(`  Got ${data.elements.length} elements.`);
                        success = true;
                    }
                } catch(e) {
                    console.error(`  Quadrant failed (attempt ${attempts}):`, e.message);
                    await new Promise(r => setTimeout(r, 3000));
                }
            }
            await new Promise(r => setTimeout(r, 1000)); // sleep between chunks
        }
    }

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
    console.log(`Grid fetch complete. Saved ${features.length} real OSM highways.`);
}

fetchGrid();
