// Quick test script for billing endpoints (development only)
(async () => {
    try {
        const base = 'http://localhost:5000';

        const registerRes = await fetch(base + '/api/auth/register', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ fullName: 'Test User', email: 'payments@example.com', password: 'password123', confirmPassword: 'password123' }),
        });
        const setCookie = registerRes.headers.get('set-cookie') || '';
        const cookie = setCookie.split(';')[0] || '';
        console.log('REGISTER:', await registerRes.json());

        const purchaseRes = await fetch(base + '/api/user/purchase', {
            method: 'POST',
            headers: { 'content-type': 'application/json', cookie },
            body: JSON.stringify({ productId: 'starter_pack', amount: 499, credits: 50, verificationToken: 'dev' }),
        });
        console.log('PURCHASE:', await purchaseRes.json());

        const creditsRes = await fetch(base + '/api/user/credits', { headers: { cookie } });
        console.log('CREDITS:', await creditsRes.json());

        const deductRes = await fetch(base + '/api/user/deduct', {
            method: 'POST',
            headers: { 'content-type': 'application/json', cookie },
            body: JSON.stringify({ credits: 5, reason: 'test' }),
        });
        console.log('DEDUCT:', await deductRes.json());

        const txRes = await fetch(base + '/api/user/transactions', { headers: { cookie } });
        console.log('TRANSACTIONS:', await txRes.json());
    } catch (err) {
        console.error('Test failed:', err);
        process.exit(1);
    }
})();
