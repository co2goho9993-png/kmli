async function test() {
    const q = '[out:json][timeout:25];(way["highway"~"motorway|trunk"](54.0,35.0,57.0,42.0););out geom;';
    try {
        const r = await fetch('https://maps.mail.ru/osm/tools/overpass/api/interpreter', {
            method:'POST',
            body:q
        });
        console.log(r.status);
        const d = await r.json();
        console.log('Elements: ', d.elements.length);
    } catch(e) {
        console.error('Error', e.message);
    }
}
test();
