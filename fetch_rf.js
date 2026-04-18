import fs from 'fs';
import https from 'https';
import * as turf from '@turf/turf';

const regions = [
    "Россия",
    "Донецкая область",
    "Луганская область",
    "Херсонская область",
    "Запорожская область",
    "Автономная Республика Крым",
    "Севастополь"
];

const fetchRegion = (query) => {
    return new Promise((resolve, reject) => {
        const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&polygon_geojson=1&polygon_threshold=0.005&limit=1&accept-language=ru`;

        https.get(url, { headers: { 'User-Agent': 'GeoViewerApp/1.0' } }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const json = JSON.parse(data);
                    if (json && json.length > 0 && json[0].geojson) {
                        console.log(`Fetched ${query}`);
                        resolve({
                            type: "Feature",
                            properties: { name: query },
                            geometry: json[0].geojson
                        });
                    } else {
                        console.log(`Not found: ${query}`);
                        resolve(null);
                    }
                } catch (e) {
                    reject(e);
                }
            });
        }).on('error', reject);
    });
};

async function build() {
    console.log("Fetching and Unioning RF borders...");
    const features = [];

    for (const r of regions) {
        await new Promise(res => setTimeout(res, 1500));
        const feat = await fetchRegion(r);
        if (feat) {
            if (feat.geometry.type === 'Polygon' || feat.geometry.type === 'MultiPolygon') {
                features.push(feat);
            } else {
                console.log(`Skipping ${r} because it's not a polygon: ${feat.geometry.type}`);
            }
        }
    }

    if (features.length === 0) {
        console.log("No features to combine");
        return;
    }

    // Use turf.union to unite all regions
    let unionedFeature = features[0];

    try {
        for (let i = 1; i < features.length; i++) {
            unionedFeature = turf.union(turf.featureCollection([unionedFeature, features[i]]));
        }

        unionedFeature.properties = { name: "Russian Federation Borders (inc. New Territories)" };

        fs.writeFileSync('./public/rf_borders.geojson', JSON.stringify(unionedFeature));
        console.log("Saved united ./public/rf_borders.geojson successfully.");
    } catch (err) {
        console.error("Error during turf union:", err);
        // Fallback just saving as feature collection
        const fc = turf.featureCollection(features);
        fs.writeFileSync('./public/rf_borders.geojson', JSON.stringify(fc));
        console.log("Saved as pure FeatureCollection due to union error.");
    }
}

build();
