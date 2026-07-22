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
        let cookies = '';

        // Create a new user for this test
        const email = `test-${Date.now()}@example.com`;

        console.log('=== User Registration ===');
        const regResp = await makeRequest('POST', '/api/auth/register', {
            fullName: 'Test User',
            email: email,
            password: 'password123',
            confirmPassword: 'password123'
        });
        console.log(`Status: ${regResp.status}`);
        console.log(`Response: ${regResp.body}\n`);

        if (regResp.headers['set-cookie']) {
            cookies = regResp.headers['set-cookie'][0];
        }

        console.log('=== Get Current User ===');
        const meResp = await makeRequest('GET', '/api/auth/me', null, cookies);
        console.log(`Status: ${meResp.status}`);
        console.log(`Response: ${meResp.body}\n`);

        console.log('=== List Music Projects ===');
        const musicListResp = await makeRequest('GET', '/api/music', null, cookies);
        console.log(`Status: ${musicListResp.status}`);
        console.log(`Response: ${musicListResp.body}\n`);

        console.log('=== Create Music Project ===');
        const musicCreateResp = await makeRequest('POST', '/api/music', {
            name: 'My First Song',
            genre: 'Pop'
        }, cookies);
        console.log(`Status: ${musicCreateResp.status}`);
        console.log(`Response: ${musicCreateResp.body}\n`);

        let musicId = null;
        if (musicCreateResp.status === 201) {
            try {
                const musicData = JSON.parse(musicCreateResp.body);
                musicId = musicData.id;
            } catch (e) { }
        }

        if (musicId) {
            console.log(`=== Get Music Project ${musicId} ===`);
            const musicGetResp = await makeRequest('GET', `/api/music/${musicId}`, null, cookies);
            console.log(`Status: ${musicGetResp.status}`);
            console.log(`Response: ${musicGetResp.body}\n`);
        }

        console.log('=== List Film Scripts ===');
        const filmListResp = await makeRequest('GET', '/api/film', null, cookies);
        console.log(`Status: ${filmListResp.status}`);
        console.log(`Response: ${filmListResp.body}\n`);

        console.log('=== Create Film Script ===');
        const filmCreateResp = await makeRequest('POST', '/api/film', {
            idea: 'A sci-fi adventure story'
        }, cookies);
        console.log(`Status: ${filmCreateResp.status}`);
        console.log(`Response: ${filmCreateResp.body}\n`);

        let filmId = null;
        if (filmCreateResp.status === 201) {
            try {
                const filmData = JSON.parse(filmCreateResp.body);
                filmId = filmData.id;
            } catch (e) { }
        }

        if (filmId) {
            console.log(`=== Get Film Script ${filmId} ===`);
            const filmGetResp = await makeRequest('GET', `/api/film/${filmId}`, null, cookies);
            console.log(`Status: ${filmGetResp.status}`);
            console.log(`Response: ${filmGetResp.body}\n`);
        }

        console.log('=== User Logout ===');
        const logoutResp = await makeRequest('POST', '/api/auth/logout', {}, cookies);
        console.log(`Status: ${logoutResp.status}`);
        console.log(`Response: ${logoutResp.body}\n`);

        process.exit(0);
    } catch (err) {
        console.error('Test error:', err);
        process.exit(1);
    }
}

runTests();
