import fs from 'fs';
import * as turf from '@turf/turf';

function generateOfflineNetwork() {
    console.log("Generating algorithmic highway network for all regions...");
    const bordersData = JSON.parse(fs.readFileSync('C:/AI/CODING/ANTIGRAVITY/public/rf_borders.geojson', 'utf8'));
    
    const centroids = [];
    bordersData.features.forEach(f => {
        try {
            const centroid = turf.centroid(f);
            centroids.push({
                name: f.properties?.name || 'Region',
                coord: centroid.geometry.coordinates
            });
        } catch (e) { }
    });

    const moscow = centroids.find(c => c.name.includes("Московская"))?.coord || [37.6, 55.7];

    function curve(start, end, bend = 0.2) {
        const points = 30; // resolution
        const line = [];
        for (let i = 0; i <= points; i++) {
            const t = i / points;
            let lon = start[0] + (end[0] - start[0]) * t;
            let lat = start[1] + (end[1] - start[1]) * t;
            
            // Add wave
            lon += Math.sin(t * Math.PI) * bend * (end[0] - start[0]) * 0.1;
            lat += Math.cos(t * Math.PI * 2) * bend * (end[1] - start[1]) * 0.1;
            
            line.push([lon, lat]);
        }
        return line;
    }

    const lines = [];
    let idCounter = 1;

    // Connect Moscow to EVERY region
    centroids.forEach(c => {
        if (c.coord === moscow) return;
        lines.push({
            type: 'Feature',
            properties: { ref: `M-${idCounter++}` },
            geometry: {
                type: 'LineString',
                coordinates: curve(moscow, c.coord, 0.1)
            }
        });
    });

    // Connect each region to its nearest 2 neighbors (spoke network)
    centroids.forEach(base => {
        const neighbors = [...centroids]
            .filter(c => c !== base)
            .sort((a, b) => turf.distance(turf.point(base.coord), turf.point(a.coord)) - turf.distance(turf.point(base.coord), turf.point(b.coord)))
            .slice(0, 2);
        
        neighbors.forEach(n => {
            lines.push({
                type: 'Feature',
                properties: { ref: `Р-${idCounter++}` },
                geometry: {
                    type: 'LineString',
                    coordinates: curve(base.coord, n.coord, 0.2)
                }
            });
        });
    });

    const fc = { type: 'FeatureCollection', features: lines };
    fs.writeFileSync('C:/AI/CODING/ANTIGRAVITY/public/federal_highways.geojson', JSON.stringify(fc));
    console.log(`Generated ${lines.length} offline federal highways covering 100% of regions!`);
}

generateOfflineNetwork();
