const $ = id => document.getElementById(id);

function message(text) {
    $("message").textContent = text;
}

function formatDate(value) {
    if (!value) {
        return "Noch nie verwendet";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Unbekannt";
    }

    return date.toLocaleString("de-DE");
}

function requireWebAuthn() {
    if (
        !window.PublicKeyCredential ||
        !navigator.credentials ||
        !PublicKeyCredential.parseCreationOptionsFromJSON
    ) {
        throw new Error(
            "Dein Browser unterstützt diese Passkey-Funktion nicht."
        );
    }
}

async function openManagement() {
    await account.get();

    $("passkeyAccess").classList.add("hidden");
    $("passkeyManagement").classList.remove("hidden");

    await loadPasskeys();
}

async function createPasskey(event) {
    event.preventDefault();

    const button = event.submitter;
    button.disabled = true;

    try {
        requireWebAuthn();

        const name = $("passkeyName").value.trim();

        if (!name) {
            throw new Error("Bitte einen Namen eingeben.");
        }

        message("Passkey wird vorbereitet ...");

        const challenge = await account.createPasskey({
            name
        });

        const credential = await navigator.credentials.create({
            publicKey:
                PublicKeyCredential.parseCreationOptionsFromJSON(
                    challenge.publicKey
                )
        });

        if (!credential) {
            throw new Error("Passkey-Erstellung abgebrochen.");
        }

        await account.updatePasskeyVerification({
            passkeyId: challenge.passkeyId,
            credential: credential.toJSON()
        });

        $("createPasskeyForm").reset();

        message("Passkey erfolgreich erstellt.");

        await loadPasskeys();

    } catch (error) {
        handlePasskeyError(error);
    } finally {
        button.disabled = false;
    }
}

function handlePasskeyError(error) {
    if (
        error.type === "user_reauthentication_required"
    ) {
        message(
            "Bitte melde dich erneut an und öffne danach die Passkey-Verwaltung."
        );

        return;
    }

    message("Fehler: " + error.message);
}

async function loadPasskeys() {
    const list = $("passkeyList");

    list.textContent = "Laden ...";

    try {
        const result = await account.listPasskeys();

        list.replaceChildren();

        if (!result.passkeys.length) {
            list.textContent =
                "Du hast noch keine Passkeys eingerichtet.";

            return;
        }

        for (const passkey of result.passkeys) {
            const item = document.createElement("div");
            item.className = "passkey-item";

            const title = document.createElement("h3");
            title.textContent = passkey.name || "Passkey";

            const created = document.createElement("p");
            created.className = "passkey-meta";
            created.textContent =
                "Erstellt: " + formatDate(passkey.$createdAt);

            const lastUsed = document.createElement("p");
            lastUsed.className = "passkey-meta";
            lastUsed.textContent =
                "Letzter Login: " +
                formatDate(passkey.lastUsedAt);

            const actions = document.createElement("div");
            actions.className = "passkey-actions";

            const renameButton = document.createElement("button");
            renameButton.type = "button";
            renameButton.textContent = "Umbenennen";

            renameButton.addEventListener("click", async () => {
                const newName = prompt(
                    "Neuer Passkey-Name:",
                    passkey.name
                );

                if (!newName || !newName.trim()) return;

                try {
                    await account.updatePasskey({
                        passkeyId: passkey.$id,
                        name: newName.trim()
                    });

                    message("Passkey umbenannt.");

                    await loadPasskeys();
                } catch (error) {
                    handlePasskeyError(error);
                }
            });

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "btn-danger";
            deleteButton.textContent = "Löschen";

            deleteButton.addEventListener("click", async () => {
                if (
                    !confirm(
                        `Passkey "${passkey.name}" wirklich löschen?`
                    )
                ) {
                    return;
                }

                try {
                    await account.deletePasskey({
                        passkeyId: passkey.$id
                    });

                    message("Passkey gelöscht.");

                    await loadPasskeys();
                } catch (error) {
                    handlePasskeyError(error);
                }
            });

            actions.append(renameButton, deleteButton);

            item.append(
                title,
                created,
                lastUsed,
                actions
            );

            list.appendChild(item);
        }

    } catch (error) {
        list.textContent = "";
        handlePasskeyError(error);
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    try {
        await account.get();
    } catch {
        location.href = "login.html";
        return;
    }

    $("openPasskeys").addEventListener(
        "click",
        async () => {
            try {
                await openManagement();
            } catch (error) {
                handlePasskeyError(error);
            }
        }
    );

    $("createPasskeyForm").addEventListener(
        "submit",
        createPasskey
    );

    $("refreshPasskeys").addEventListener(
        "click",
        loadPasskeys
    );
});
