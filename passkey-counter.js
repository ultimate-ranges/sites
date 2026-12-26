const PASSKEY_LIMIT = 10;

function counterKey(userId) {
    return `ultimate-range-passkey-${userId}`;
}

function getPasskeyCounter(userId) {
    const value = localStorage.getItem(
        counterKey(userId)
    );

    if (!value) {
        return {
            used: 0,
            limit: PASSKEY_LIMIT,
            verified: true
        };
    }

    try {
        const data = JSON.parse(value);

        return {
            used: Math.min(
                PASSKEY_LIMIT,
                Math.max(0, Number(data.used) || 0)
            ),
            limit: PASSKEY_LIMIT,
            verified: Boolean(data.verified)
        };
    } catch {
        return {
            used: 0,
            limit: PASSKEY_LIMIT,
            verified: true
        };
    }
}

function savePasskeyCounter(userId, data) {
    localStorage.setItem(
        counterKey(userId),
        JSON.stringify(data)
    );
}

function registerPasskeyLogin(userId) {
    const data = getPasskeyCounter(userId);

    if (data.used >= PASSKEY_LIMIT) {
        data.verified = false;

        savePasskeyCounter(userId, data);

        return {
            allowed: false,
            remaining: 0
        };
    }

    data.used += 1;

    if (data.used >= PASSKEY_LIMIT) {
        data.verified = false;
    }

    savePasskeyCounter(userId, data);

    return {
        allowed: true,
        remaining: PASSKEY_LIMIT - data.used
    };
}

function resetPasskeyCounter(userId) {
    const data = {
        used: 0,
        limit: PASSKEY_LIMIT,
        verified: true
    };

    savePasskeyCounter(userId, data);

    return data;
}

function isPasskeyVerificationRequired(userId) {
    const data = getPasskeyCounter(userId);

    return data.used >= PASSKEY_LIMIT;
}
