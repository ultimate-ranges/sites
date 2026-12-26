if (!window.APPWRITE_CONFIG) {
    throw new Error("Appwrite-Konfiguration fehlt.");
}

const client = new Appwrite.Client();

client
    .setEndpoint(window.APPWRITE_CONFIG.endpoint)
    .setProject(window.APPWRITE_CONFIG.projectId);

const account = new Appwrite.Account(client);
