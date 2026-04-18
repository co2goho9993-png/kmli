import fs from 'fs';

// Create a highly detailed mock dataset
function createRealisticMock() {
    const lines = [];
    
    // Helper to generate a curved line between two coordinates
    function curve(start, end, points, bend) {
        const line = [];
        for (let i = 0; i <= points; i++) {
            const t = i / points;
            // Linear interpolation
            let lon = start[0] + (end[0] - start[0]) * t;
            let lat = start[1] + (end[1] - start[1]) * t;
            
            // Add a sine wave bend for realism
            lon += Math.sin(t * Math.PI) * bend;
            lat += Math.cos(t * Math.PI * 2) * bend * 0.5;
            
            line.push([lon, lat]);
        }
        return line;
    }

    // Moscow (37.6, 55.7) to various destinations
    
    // M-5 (Ural): Moscow -> Ryazan -> Penza
    lines.push({ ref: 'M-5', c: [
        ...curve([37.6, 55.7], [39.7, 54.6], 20, 0.2), // To Ryazan
        ...curve([39.7, 54.6], [45.0, 53.2], 30, -0.3) // To Penza
    ]});

    // P-132 (Golden Ring) passing through Ryazan
    lines.push({ ref: 'Р-132', c: curve([36.2, 54.5], [41.0, 54.9], 40, 0.4) });

    // M-4 (Don): Moscow -> Voronezh
    lines.push({ ref: 'M-4', c: curve([37.6, 55.7], [39.2, 51.6], 50, -0.2) });

    // M-11 (Neva): Moscow -> Tver -> SPb
    lines.push({ ref: 'M-11', c: [
        ...curve([37.6, 55.7], [35.9, 56.8], 20, 0.1),
        ...curve([35.9, 56.8], [30.3, 59.9], 40, -0.1)
    ]});

    // M-8 (Kholmogory): Moscow -> Yaroslavl
    lines.push({ ref: 'M-8', c: curve([37.6, 55.7], [39.8, 57.6], 30, 0.15) });

    // M-7 (Volga): Moscow -> Vladimir -> Nizhny
    lines.push({ ref: 'M-7', c: [
        ...curve([37.6, 55.7], [40.4, 56.1], 15, -0.1),
        ...curve([40.4, 56.1], [44.0, 56.3], 25, 0.2)
    ]});
    
    // A-108 Ring
    lines.push({ ref: 'A-108', c: [
        [36.8,55.9], [37.7,56.3], [38.9, 55.8], [38.2, 55.1], [36.9,55.2], [36.8,55.9]
    ]});

    const fc = {
        type: 'FeatureCollection',
        features: lines.map(l => ({
            type: 'Feature',
            properties: { ref: l.ref, name: 'Федеральная трасса ' + l.ref },
            geometry: { type: 'LineString', coordinates: l.c }
        }))
    };
    
    fs.writeFileSync('C:/AI/CODING/ANTIGRAVITY/public/federal_highways.geojson', JSON.stringify(fc));
    console.log("Detailed Mock generated.");
}

createRealisticMock();
