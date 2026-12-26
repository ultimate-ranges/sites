import crypto from "node:crypto";
import {
    Client,
    Databases,
    Query
} from "node-appwrite";

const ENDPOINT = process.env.APPWRITE_ENDPOINT;
const PROJECT_ID = process.env.APPWRITE_FUNCTION_PROJECT_ID;
const API_KEY = process.env.RECOVERY_API_KEY;

const DATABASE_ID = process.env.RECOVERY_DATABASE_ID;
const COLLECTION_ID = process.env.RECOVERY_COLLECTION_ID;

function createToken() {
    return crypto.randomBytes(32).toString("hex");
}

function hashToken(token) {
    return crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
}

function response(res, status, data) {
    return res.json(data, status);
}

function getClient() {
    return new Client()
        .setEndpoint(ENDPOINT)
        .setProject(PROJECT_ID)
        .setKey(API_KEY);
}

export default async ({ req, res, error }) => {
    if (req.method !== "POST") {
        return response(res, 405, {
            success: false,
            error: "Method not allowed"
        });
    }

    const userId = req.headers["x-appwrite-user-id"];

    if (!userId) {
        return response(res, 401, {
            success: false,
            error: "Authentication required"
        });
    }

    if (
        !ENDPOINT ||
        !PROJECT_ID ||
        !API_KEY ||
        !DATABASE_ID ||
        !COLLECTION_ID
    ) {
        return response(res, 503, {
            success: false,
            error: "Server configuration incomplete"
        });
    }

    const body = req.bodyJson || {};
    const action = body.action;

    const databases = new Databases(getClient());

    try {
        const result = await databases.listDocuments({
            databaseId: DATABASE_ID,
            collectionId: COLLECTION_ID,
            queries: [
                Query.equal("userId", userId),
                Query.limit(1)
            ]
        });

        const existing = result.documents[0] || null;

        if (action === "status") {
            return response(res, 200, {
                success: true,
                hasToken: Boolean(existing)
            });
        }

        if (action === "generate") {
            return response(res, 403, {
                success: false,
                error: "Erneute Identitätsprüfung erforderlich"
            });
        }

        if (action === "rotate") {
            return response(res, 403, {
                success: false,
                error: "Erneute Identitätsprüfung erforderlich"
            });
        }

        if (action === "recover") {
            return response(res, 503, {
                success: false,
                error: "Wiederherstellung noch nicht eingerichtet"
            });
        }

        return response(res, 400, {
            success: false,
            error: "Unknown action"
        });

    } catch (err) {
        error(err.message);

        return response(res, 500, {
            success: false,
            error: "Internal server error"
        });
    }
};
