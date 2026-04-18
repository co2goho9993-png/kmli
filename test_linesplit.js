import * as turf from '@turf/turf';

const poly1 = turf.polygon([[[-5, 5], [5, 5], [5, -5], [-5, -5], [-5, 5]]]);
const poly2 = turf.polygon([[[10, 5], [20, 5], [20, -5], [10, -5], [10, 5]]]);

const multi = turf.union(turf.featureCollection([poly1, poly2]));
console.log("Multi geometry type:", multi.geometry.type); // Should be MultiPolygon

const line = turf.lineString([[-10, 0], [25, 0]]);

try {
    const split = turf.lineSplit(line, multi);
    console.log("Split success, pieces:", split ? split.features.length : 0);
} catch (e) {
    console.log("Split failed:", e.message);
}
