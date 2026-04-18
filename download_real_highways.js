import fs from 'fs';
import https from 'https';

const url = 'https://raw.githubusercontent.com/timurkanaz/Federal_Highways_Accidents/main/Highways/Russian_Federal_Highways.geojson';
const targetPath = 'C:/AI/CODING/ANTIGRAVITY/public/federal_highways.geojson';

console.log(`Downloading real highways dataset from: ${url}`);

const file = fs.createWriteStream(targetPath);

https.get(url, (response) => {
    if (response.statusCode !== 200) {
        console.error(`Failed to download: HTTP ${response.statusCode}`);
        return;
    }

    response.pipe(file);

    file.on('finish', () => {
        file.close();
        console.log('Download complete! Real OSM highways saved to public/federal_highways.geojson');
        
        // Verify file size
        const stats = fs.statSync(targetPath);
        console.log(`File size: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);
    });
}).on('error', (err) => {
    fs.unlink(targetPath, () => {});
    console.error(`Error downloading file: ${err.message}`);
});
