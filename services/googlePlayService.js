const axios = require("axios");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

let cachedAccessToken = null;
let cachedAccessTokenExpiry = 0;
let cachedPubSubCerts = null;
let cachedPubSubCertsExpiry = 0;

const parseServiceAccount = () => {
    const rawCredentials = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
    if (!rawCredentials) {
        throw new Error("Google Play service account is not configured.");
    }

    try {
        const credentials = JSON.parse(rawCredentials);
        if (!credentials.client_email || !credentials.private_key) {
            throw new Error("Missing client_email or private_key.");
        }
        credentials.private_key = credentials.private_key.replace(/\\n/g, "\n");
        return credentials;
    } catch (error) {
        throw new Error("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON must contain valid service-account JSON: " + error.message);
    }
};

const base64UrlJson = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");

const getAccessToken = async () => {
    if (cachedAccessToken && Date.now() < cachedAccessTokenExpiry) {
        return cachedAccessToken;
    }

    const credentials = parseServiceAccount();
    const now = Math.floor(Date.now() / 1000);
    const header = base64UrlJson({ alg: "RS256", typ: "JWT" });
    const claims = base64UrlJson({
        iss: credentials.client_email,
        scope: "https://www.googleapis.com/auth/androidpublisher",
        aud: credentials.token_uri || "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600
    });
    const unsignedAssertion = header + "." + claims;
    const signature = crypto
        .createSign("RSA-SHA256")
        .update(unsignedAssertion)
        .end()
        .sign(credentials.private_key)
        .toString("base64url");
    const assertion = unsignedAssertion + "." + signature;

    const tokenResponse = await axios.post(
        credentials.token_uri || "https://oauth2.googleapis.com/token",
        new URLSearchParams({
            grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
            assertion
        }).toString(),
        { headers: { "Content-Type": "application/x-www-form-urlencoded" }, timeout: 15000 }
    );

    cachedAccessToken = tokenResponse.data.access_token;
    cachedAccessTokenExpiry = Date.now() + (Number(tokenResponse.data.expires_in || 3600) - 60) * 1000;
    return cachedAccessToken;
};

const getPackageName = () => {
    const packageName = process.env.GOOGLE_PLAY_PACKAGE_NAME || "za.co.nakkyacademy.app";
    if (packageName !== "za.co.nakkyacademy.app") {
        throw new Error("Configured Google Play package name does not match Nakky Academy.");
    }
    return packageName;
};

const publisherRequest = async (path) => {
    const accessToken = await getAccessToken();
    const response = await axios.get(
        "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/" +
            encodeURIComponent(getPackageName()) + "/" + path,
        {
            headers: { Authorization: "Bearer " + accessToken },
            timeout: 15000
        }
    );
    return response.data;
};

const getProductPurchase = (productId, purchaseToken) =>
    publisherRequest(
        "purchases/products/" + encodeURIComponent(productId) +
        "/tokens/" + encodeURIComponent(purchaseToken)
    );

const getSubscriptionPurchase = (purchaseToken) =>
    publisherRequest(
        "purchases/subscriptionsv2/tokens/" + encodeURIComponent(purchaseToken)
    );

const getPubSubCertificates = async () => {
    if (cachedPubSubCerts && Date.now() < cachedPubSubCertsExpiry) {
        return cachedPubSubCerts;
    }

    const response = await axios.get("https://www.googleapis.com/oauth2/v1/certs", {
        timeout: 10000
    });
    cachedPubSubCerts = response.data;
    cachedPubSubCertsExpiry = Date.now() + 60 * 60 * 1000;
    return cachedPubSubCerts;
};

const verifyPubSubToken = async (idToken, audience) => {
    const decoded = jwt.decode(idToken, { complete: true });
    const keyId = decoded?.header?.kid;
    if (!keyId) {
        throw new Error("Pub/Sub OIDC token has no signing key ID.");
    }

    const certificates = await getPubSubCertificates();
    const certificate = certificates[keyId];
    if (!certificate) {
        cachedPubSubCerts = null;
        const refreshedCertificates = await getPubSubCertificates();
        if (!refreshedCertificates[keyId]) {
            throw new Error("Pub/Sub OIDC signing certificate was not found.");
        }
        return jwt.verify(idToken, refreshedCertificates[keyId], {
            algorithms: ["RS256"],
            audience,
            issuer: ["accounts.google.com", "https://accounts.google.com"]
        });
    }

    return jwt.verify(idToken, certificate, {
        algorithms: ["RS256"],
        audience,
        issuer: ["accounts.google.com", "https://accounts.google.com"]
    });
};

module.exports = {
    getProductPurchase,
    getSubscriptionPurchase,
    verifyPubSubToken
};
