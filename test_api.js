import http from 'http';

function makeRequest(method, path, body, cookies = '') {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 5000,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json',
            }
        };

        if (cookies) {
            options.headers['Cookie'] = cookies;
        }

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                resolve({ status: res.statusCode, body: data, headers: res.headers });
            });
        });

        req.on('error', reject);
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

async function runTests() {
    try {
        console.log('Testing /api/music...');
        const musicResp = await makeRequest('GET', '/api/music');
        console.log(`Status: ${musicResp.status}`);
        console.log(`Response: ${musicResp.body}\n`);

        console.log('Testing POST /api/auth/register...');
        const regResp = await makeRequest('POST', '/api/auth/register', {
            fullName: 'Test User',
            email: 'test@example.com',
            password: 'password123',
            confirmPassword: 'password123'
        });
        console.log(`Status: ${regResp.status}`);
        console.log(`Response: ${regResp.body}\n`);

        // Extract cookies from register response
        let cookies = '';
        if (regResp.headers['set-cookie']) {
            cookies = regResp.headers['set-cookie'][0];
        }

        console.log('Testing POST /api/auth/login...');
        const loginResp = await makeRequest('POST', '/api/auth/login', {
            email: 'test@example.com',
            password: 'password123'
        });
        console.log(`Status: ${loginResp.status}`);
        console.log(`Response: ${loginResp.body}\n`);

        // Extract cookies from login response
        if (loginResp.headers['set-cookie']) {
            cookies = loginResp.headers['set-cookie'][0];
        }

        console.log('Testing GET /api/auth/me with auth cookie...');
        const meResp = await makeRequest('GET', '/api/auth/me', null, cookies);
        console.log(`Status: ${meResp.status}`);
        console.log(`Response: ${meResp.body}\n`);

        process.exit(0);
    } catch (err) {
        console.error('Test error:', err);
        process.exit(1);
    }
}

runTests();
