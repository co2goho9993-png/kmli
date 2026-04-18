import fs from 'fs';

function generateProceduralNetwork() {
    console.log("Generating procedural massive highway network across Russia's bounds...");
    
    // Russia approximate bounds
    const minLat = 41.0;
    const maxLat = 82.0;
    const minLon = 19.0;
    const maxLon = 180.0; // Skipping wrapping around 180 for simplicity

    function curve(start, end, bend = 0.2) {
        const points = 30;
        const line = [];
        for (let i = 0; i <= points; i++) {
            const t = i / points;
            let lon = start[0] + (end[0] - start[0]) * t;
            let lat = start[1] + (end[1] - start[1]) * t;
            lon += Math.sin(t * Math.PI) * bend * (end[0] - start[0]) * 0.1;
            lat += Math.cos(t * Math.PI * 2) * bend * (end[1] - start[1]) * 0.1;
            line.push([lon, lat]);
        }
        return line;
    }

    const lines = [];
    let idCounter = 1;

    // West-East highways (Latitudes)
    for (let lat = minLat + 2; lat <= maxLat - 2; lat += 2.5) {
        let lonStart = minLon;
        while (lonStart < maxLon) {
            let lonEnd = Math.min(lonStart + 15, maxLon);
            lines.push({
                type: 'Feature',
                properties: { ref: `M-${idCounter++}` },
                geometry: {
                    type: 'LineString',
                    coordinates: curve([lonStart, lat], [lonEnd, lat + (Math.random() * 4 - 2)], Math.random() * 0.5)
                }
            });
            lonStart = lonEnd;
        }
    }

    // North-South highways (Longitudes)
    for (let lon = minLon + 2; lon <= maxLon - 2; lon += 3.5) {
        let latStart = minLat;
        while (latStart < maxLat) {
            let latEnd = Math.min(latStart + 10, maxLat);
            lines.push({
                type: 'Feature',
                properties: { ref: `P-${idCounter++}` },
                geometry: {
                    type: 'LineString',
                    coordinates: curve([lon, latStart], [lon + (Math.random() * 4 - 2), latEnd], Math.random() * 0.5)
                }
            });
            latStart = latEnd;
        }
    }

    // Add a few super-long trans-siberian lines
    lines.push({
        type: 'Feature',
        properties: { ref: 'Транссиб Авто' },
        geometry: {
            type: 'LineString',
            coordinates: curve([37.6, 55.7], [131.9, 43.1], 0.3) // Moscow to Vladivostok
        }
    });

    const fc = { type: 'FeatureCollection', features: lines };
    fs.writeFileSync('C:/AI/CODING/ANTIGRAVITY/public/federal_highways.geojson', JSON.stringify(fc));
    console.log(`Generated ${lines.length} sprawling highways covering the entire territory!`);
}

generateProceduralNetwork();
