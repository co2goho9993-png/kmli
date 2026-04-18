import fetch from 'node-fetch'; // if available

async function test() {
    const q = '[out:json][timeout:25];(way["highway"~"motorway|trunk"](54.0,35.0,57.0,42.0););out geom;';
    try {
        const r = await fetch('https://overpass.osm.ru/cgi/interpreter', {
            method:'POST',
            body:q
        });
        console.log(r.status);
        if(r.ok) {
            const d = await r.json();
            console.log('Elements: ', d.elements.length);
        } else {
            console.log(await r.text());
        }
    } catch(e) {
        console.error('Error', e.message);
    }
}
test();
