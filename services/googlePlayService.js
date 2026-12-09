const { google } = require("googleapis");

let publisherClient;

const getPublisherClient = () => {
    if (publisherClient) return publisherClient;

    const rawCredentials = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
    if (!rawCredentials) {
        throw new Error("Google Play service account is not configured.");
    }

    let credentials;
    try {
        credentials = JSON.parse(rawCredentials);
    } catch (_error) {
        throw new Error("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON must contain valid JSON.");
    }

    const auth = new google.auth.GoogleAuth({
        credentials,
        scopes: ["https://www.googleapis.com/auth/androidpublisher"]
    });

    publisherClient = google.androidpublisher({
        version: "v3",
        auth
    });

    return publisherClient;
};

const getPackageName = () => {
    const packageName = process.env.GOOGLE_PLAY_PACKAGE_NAME || "za.co.nakkyacademy.app";
    if (packageName !== "za.co.nakkyacademy.app") {
        throw new Error("Configured Google Play package name does not match Nakky Academy.");
    }
    return packageName;
};

const getProductPurchase = async (productId, purchaseToken) => {
    const api = getPublisherClient();
    const response = await api.purchases.products.get({
        packageName: getPackageName(),
        productId,
        token: purchaseToken
    });
    return response.data;
};

const getSubscriptionPurchase = async (purchaseToken) => {
    const api = getPublisherClient();
    const response = await api.purchases.subscriptionsv2.get({
        packageName: getPackageName(),
        token: purchaseToken
    });
    return response.data;
};

const verifyPubSubToken = async (idToken, audience) => {
    const oauth = new google.auth.OAuth2();
    const ticket = await oauth.verifyIdToken({ idToken, audience });
    return ticket.getPayload();
};

const acknowledgeProduct = async (productId, purchaseToken) => {
    const api = getPublisherClient();
    await api.purchases.products.acknowledge({
        packageName: getPackageName(),
        productId,
        token: purchaseToken,
        requestBody: {}
    });
};

const consumeProduct = async (productId, purchaseToken) => {
    const api = getPublisherClient();
    await api.purchases.products.consume({
        packageName: getPackageName(),
        productId,
        token: purchaseToken
    });
};

const acknowledgeSubscription = async (purchaseToken) => {
    const api = getPublisherClient();
    await api.purchases.subscriptions.acknowledge({
        packageName: getPackageName(),
        token: purchaseToken,
        requestBody: {}
    });
};

module.exports = {
    getProductPurchase,
    getSubscriptionPurchase,
    verifyPubSubToken,
    acknowledgeProduct,
    consumeProduct,
    acknowledgeSubscription
};
