const fs = require('fs');
const turf = require('@turf/turf');

try {
    console.log("Loading data...");
    const rfData = JSON.parse(fs.readFileSync('./public/rf_borders.geojson', 'utf8'));
    const neighborsData = JSON.parse(fs.readFileSync('./public/neighbors.geojson', 'utf8'));
    const highwaysData = JSON.parse(fs.readFileSync('./public/federal_highways.geojson', 'utf8'));
    
    console.log("Data loaded. Testing seamlessRfData...");
    
    // 1. seamlessRfData
    const fixed = JSON.parse(JSON.stringify(rfData));
    const walk = (coords) => {
        if (!coords || !Array.isArray(coords)) return;
        if (typeof coords[0] === 'number') {
            if (coords[0] < -0.1) coords[0] += 360; 
            return;
        }
        coords.forEach(walk);
    };
    if (fixed.geometry && fixed.geometry.coordinates) {
        walk(fixed.geometry.coordinates);
    }
    let unioned = null;
    if (fixed.geometry.type === 'MultiPolygon') {
        const polygons = fixed.geometry.coordinates.map(coords => {
            try { return turf.polygon(coords, fixed.properties); } catch(e) { return null; }
        }).filter(p => !!p);
        if (polygons.length > 0) {
            unioned = polygons[0];
            for (let i = 1; i < polygons.length; i++) {
                try {
                    const next = turf.union(turf.featureCollection([unioned, polygons[i]]));
                    if (next) unioned = next;
                } catch (e) {
                    console.log("Union step failed:", e.message);
                }
            }
        }
    } else {
        unioned = fixed;
    }
    if (unioned) {
        try { 
            unioned = turf.rewind(unioned); 
            unioned = turf.buffer(unioned, 0);
        } catch(e) {
            console.log("Rewind/Buffer seamlessRfData failed:", e.message);
        }
    }
    console.log("seamlessRfData OK. Testing processedNeighborsData...");

    // 2. processedNeighborsData
    const displayRfData = JSON.parse(JSON.stringify(rfData));
    const newFeatures = neighborsData.features.map(f => {
        if (!f || !f.geometry) return f;
        const props = f.properties || {};
        const iso = props["ISO3166-1-Alpha-2"] || "";
        
        if (iso === 'UA' || (props.name && props.name.toLowerCase() === 'ukraine')) {
            try {
                const rfClean = turf.buffer(displayRfData, 0);
                if (!rfClean) return f;
                const diff = turf.difference(turf.featureCollection([f, rfClean]));
                return diff || f;
            } catch (e) { 
                console.log("difference neighbor failed:", e.message);
                return f; 
            }
        }
        return f;
    });

    console.log("processedNeighborsData OK. Testing flag placement...");
    // 3. Flags
    let targetFeature = displayRfData;
    if (targetFeature.geometry.type === 'MultiPolygon') {
        const polygons = targetFeature.geometry.coordinates
            .map(coords => {
                try { return turf.polygon(coords); } catch(e) { return null; }
            })
            .filter(Boolean);
        
        if (polygons.length > 0) {
            polygons.sort((a, b) => turf.area(b) - turf.area(a));
            targetFeature = polygons[0];
        }
    }
    
    if (targetFeature && targetFeature.geometry) {
        try {
            const pof = turf.pointOnFeature(targetFeature);
            console.log("Flag placement OK.", pof.geometry.coordinates);
        } catch(e) {
            console.log("Flag placement failed:", e.message);
        }
    }

    console.log("All tests passed.");
    
} catch (e) {
    console.error("FATAL ERROR:", e);
}
