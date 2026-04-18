const clone = (value) => JSON.parse(JSON.stringify(value));

const unwrapLongitude = (longitude, referenceLongitude) => {
    let value = longitude;
    while (referenceLongitude - value > 180) value += 360;
    while (value - referenceLongitude > 180) value -= 360;
    return value;
};

const normalizeRing = (ring) => {
    if (!Array.isArray(ring) || ring.length === 0) return ring;

    const normalized = [];
    let prevLon = ring[0][0];
    normalized.push([prevLon, ring[0][1]]);

    for (let i = 1; i < ring.length - 1; i++) {
        const [lon, lat] = ring[i];
        const nextLon = unwrapLongitude(lon, prevLon);
        normalized.push([nextLon, lat]);
        prevLon = nextLon;
    }

    if (ring.length > 1) {
        const [firstLon, firstLat] = normalized[0];
        normalized.push([firstLon, firstLat]);
    }

    return normalized;
};

const normalizeCoordinates = (geometry) => {
    if (!geometry || !geometry.coordinates) return geometry;

    const normalized = clone(geometry);
    const { type, coordinates } = normalized;

    const walkLine = (line) => {
        if (!Array.isArray(line) || line.length === 0) return line;
        const next = [];
        let prevLon = line[0][0];
        next.push([prevLon, line[0][1]]);
        for (let i = 1; i < line.length; i++) {
            const [lon, lat] = line[i];
            const adjustedLon = unwrapLongitude(lon, prevLon);
            next.push([adjustedLon, lat]);
            prevLon = adjustedLon;
        }
        return next;
    };

    if (type === 'Polygon') {
        normalized.coordinates = coordinates.map(normalizeRing);
    } else if (type === 'MultiPolygon') {
        normalized.coordinates = coordinates.map(poly => poly.map(normalizeRing));
    } else if (type === 'LineString') {
        normalized.coordinates = walkLine(coordinates);
    } else if (type === 'MultiLineString') {
        normalized.coordinates = coordinates.map(walkLine);
    }

    return normalized;
};

export const normalizeGeoJsonForDateline = (geoJson) => {
    if (!geoJson) return geoJson;

    if (geoJson.type === 'FeatureCollection') {
        return {
            ...geoJson,
            features: geoJson.features.map(feature => normalizeGeoJsonForDateline(feature))
        };
    }

    if (geoJson.type === 'Feature') {
        return {
            ...geoJson,
            geometry: normalizeCoordinates(geoJson.geometry)
        };
    }

    if (geoJson.type) {
        return normalizeCoordinates(geoJson);
    }

    return geoJson;
};

export const getAntimeridianAwareBounds = (geoJson) => {
    const normalized = normalizeGeoJsonForDateline(geoJson);
    const geometries = [];

    const collect = (item) => {
        if (!item) return;
        if (item.type === 'FeatureCollection') {
            item.features.forEach(collect);
            return;
        }
        if (item.type === 'Feature') {
            collect(item.geometry);
            return;
        }
        if (item.type && item.coordinates) {
            geometries.push(item.coordinates);
        }
    };

    collect(normalized);
    if (!geometries.length) return null;

    let south = Infinity;
    let north = -Infinity;
    let west = Infinity;
    let east = -Infinity;

    const walk = (coords) => {
        if (!Array.isArray(coords)) return;
        if (typeof coords[0] === 'number') {
            const [lon, lat] = coords;
            west = Math.min(west, lon);
            east = Math.max(east, lon);
            south = Math.min(south, lat);
            north = Math.max(north, lat);
            return;
        }
        coords.forEach(walk);
    };

    geometries.forEach(walk);

    if (!Number.isFinite(south) || !Number.isFinite(north) || !Number.isFinite(west) || !Number.isFinite(east)) {
        return null;
    }

    return [[south, west], [north, east]];
};
