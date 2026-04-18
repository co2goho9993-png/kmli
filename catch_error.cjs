const http = require('http');

const server = http.createServer((req, res) => {
    // Add CORS headers to allow requests from the React app
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'OPTIONS, POST');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    if (req.method === 'POST' && req.url === '/log') {
        let body = '';
        req.on('data', chunk => {
            body += chunk.toString();
        });
        req.on('end', () => {
            console.log('\n--- BROWSER ERROR REPORT ---');
            console.log(body);
            console.log('----------------------------\n');
            res.writeHead(200);
            res.end('OK');
            
            // Exit after receiving the first error to unblock the agent process
            process.exit(0);
        });
    } else {
        res.writeHead(404);
        res.end();
    }
});

const PORT = 5174;
server.listen(PORT, () => {
    console.log(`Error capture server listening on port ${PORT}...`);
    // Timeout and exit after 180 seconds
    setTimeout(() => {
        console.log('No error received within 180 seconds. Exiting.');
        process.exit(0);
    }, 180000);
});
