"use strict";

(() => {
    const $ = id => document.getElementById(id);

    let creating = false;

    function showMessage(text) {
        $("message").textContent = text;
    }

    function showError(error) {
        console.error("Passkey-Fehler:", error);

        if (
            error.type === "user_reauthentication_required"
        ) {
            showMessage(
                "Erneute Anmeldung erforderlich. " +
                "Bitte melde dich neu an und versuche es direkt danach."
            );

            return;
        }

        showMessage(
            "Fehler: " +
            (error.message || "Unbekannter Fehler") +
            (error.code ? ` (${error.code})` : "")
        );
    }

    function formatDate(value) {
        if (!value) {
            return "Noch nie verwendet";
        }

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Unbekannt";
        }

        return date.toLocaleString("de-DE", {
            dateStyle: "medium",
            timeStyle: "short"
        });
    }

    function checkSupport() {
        if (
            !window.PublicKeyCredential ||
            !navigator.credentials ||
            !PublicKeyCredential.parseCreationOptionsFromJSON
        ) {
            throw new Error(
                "Dein Browser unterstützt die benötigten Passkey-Funktionen nicht."
            );
        }

        if (typeof account.createPasskey !== "function") {
            throw new Error(
                "Die geladene Appwrite-SDK-Version unterstützt createPasskey nicht."
            );
        }
    }

    async function loadAccount() {
        const user = await account.get();

        $("accountName").textContent =
            user.name || "Benutzer";

        $("accountEmail").textContent =
            user.email || "";

        return user;
    }

    async function createPasskey(event) {
        event.preventDefault();

        if (creating) return;

        creating = true;

        const button = $("createPasskeyButton");
        button.disabled = true;

        try {
            checkSupport();

            const name = $("passkeyName").value.trim();

            if (!name) {
                throw new Error(
                    "Bitte einen Namen eingeben."
                );
            }

            showMessage("Passkey wird vorbereitet ...");

            const challenge = await account.createPasskey({
                name
            });

            const options =
                PublicKeyCredential.parseCreationOptionsFromJSON(
                    challenge.publicKey
                );

            showMessage(
                "Bitte bestätige den Passkey auf deinem Gerät."
            );

            const credential =
                await navigator.credentials.create({
                    publicKey: options
                });

            if (!credential) {
                throw new Error(
                    "Keine Passkey-Bestätigung erhalten."
                );
            }

            await account.updatePasskeyVerification({
                passkeyId: challenge.passkeyId,
                credential: credential.toJSON()
            });

            $("createPasskeyForm").reset();

            showMessage(
                `Passkey "${name}" erfolgreich erstellt.`
            );

            await loadPasskeys();

        } catch (error) {
            showError(error);
        } finally {
            creating = false;
            button.disabled = false;
        }
    }

    async function renamePasskey(passkey) {
        const value = prompt(
            "Neuer Passkey-Name:",
            passkey.name || ""
        );

        if (value === null) return;

        const name = value.trim();

        if (!name) {
            showMessage("Der Name darf nicht leer sein.");
            return;
        }

        try {
            await account.updatePasskey({
                passkeyId: passkey.$id,
                name
            });

            showMessage("Passkey umbenannt.");

            await loadPasskeys();

        } catch (error) {
            showError(error);
        }
    }

    async function deletePasskey(passkey) {
        const confirmed = confirm(
            `Passkey "${passkey.name || "Unbenannt"}" wirklich löschen?`
        );

        if (!confirmed) return;

        try {
            showMessage("Passkey wird gelöscht ...");

            await account.deletePasskey({
                passkeyId: passkey.$id
            });

            showMessage("Passkey erfolgreich gelöscht.");

            await loadPasskeys();

        } catch (error) {
            showError(error);
        }
    }

    function createButton(text, callback, className = "") {
        const button = document.createElement("button");

        button.type = "button";
        button.textContent = text;

        if (className) {
            button.className = className;
        }

        button.addEventListener("click", callback);

        return button;
    }

    function renderPasskey(passkey) {
        const card = document.createElement("div");
        card.className = "passkey-card";

        const title = document.createElement("h3");
        title.textContent =
            passkey.name || "Unbenannter Passkey";

        const created = document.createElement("p");
        created.className = "passkey-info";
        created.textContent =
            "Erstellt: " +
            formatDate(passkey.$createdAt);

        const lastUsed = document.createElement("p");
        lastUsed.className = "passkey-info";
        lastUsed.textContent =
            "Letzter Login: " +
            formatDate(passkey.lastUsedAt);

        const actions = document.createElement("div");
        actions.className = "passkey-actions";

        const renameButton = createButton(
            "Umbenennen",
            () => renamePasskey(passkey)
        );

        const deleteButton = createButton(
            "Löschen",
            () => deletePasskey(passkey),
            "btn-danger"
        );

        actions.append(
            renameButton,
            deleteButton
        );

        card.append(
            title,
            created,
            lastUsed,
            actions
        );

        return card;
    }

    async function loadPasskeys() {
        const container = $("passkeyList");

        container.textContent = "Laden ...";

        try {
            const result = await account.listPasskeys();

            container.replaceChildren();

            const passkeys = result.passkeys || [];

            if (passkeys.length === 0) {
                container.textContent =
                    "Du hast noch keine Passkeys eingerichtet.";

                return;
            }

            for (const passkey of passkeys) {
                container.appendChild(
                    renderPasskey(passkey)
                );
            }

        } catch (error) {
            container.textContent =
                "Passkeys konnten nicht geladen werden.";

            showError(error);
        }
    }

    async function reauthenticate() {
        if (!confirm(
            "Du wirst abgemeldet. Danach kannst du dich erneut anmelden."
        )) {
            return;
        }

        try {
            await account.deleteSession({
                sessionId: "current"
            });

            location.href = "login.html";

        } catch (error) {
            showError(error);
        }
    }

    document.addEventListener("DOMContentLoaded", async () => {
        $("createPasskeyForm").addEventListener(
            "submit",
            createPasskey
        );

        $("refreshPasskeys").addEventListener(
            "click",
            loadPasskeys
        );

        $("reauthButton").addEventListener(
            "click",
            reauthenticate
        );

        try {
            await loadAccount();
            await loadPasskeys();

        } catch (error) {
            showError(error);
        }
    });
})();
