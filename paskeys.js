const $ = id => document.getElementById(id);

let busy = false;

function message(text) {
    const element = $("message");

    if (element) {
        element.textContent = text;
    }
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

function checkWebAuthn() {
    if (
        !window.PublicKeyCredential ||
        !navigator.credentials ||
        !PublicKeyCredential.parseCreationOptionsFromJSON
    ) {
        throw new Error(
            "Dieser Browser unterstützt die benötigten Passkey-Funktionen nicht."
        );
    }
}

function handleError(error) {
    if (error.type === "user_reauthentication_required") {
        $("securityStatus").textContent =
            "Erneute Anmeldung erforderlich.";

        message(
            "Deine letzte Sicherheitsbestätigung ist zu alt. " +
            "Bitte melde dich erneut an."
        );

        return;
    }

    if (error.name === "NotAllowedError") {
        message(
            "Passkey-Vorgang abgebrochen oder nicht erlaubt."
        );

        return;
    }

    message(
        "Fehler: " +
        (error.message || "Unbekannter Fehler")
    );
}

async function checkAccount() {
    try {
        const user = await account.get();

        $("securityStatus").textContent =
            "Angemeldet als " +
            (user.name || user.email);

        return user;
    } catch (error) {
        location.href = "login.html";
        return null;
    }
}

async function createPasskey(event) {
    event.preventDefault();

    if (busy) return;

    busy = true;

    const button = event.submitter;

    if (button) {
        button.disabled = true;
    }

    try {
        checkWebAuthn();

        const name = $("passkeyName").value.trim();

        if (!name) {
            throw new Error(
                "Bitte einen Passkey-Namen eingeben."
            );
        }

        message("Passkey wird vorbereitet ...");

        const challenge = await account.createPasskey({
            name
        });

        const options =
            PublicKeyCredential.parseCreationOptionsFromJSON(
                challenge.publicKey
            );

        const credential = await navigator.credentials.create({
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

        message(
            "Passkey erfolgreich erstellt: " + name
        );

        await loadPasskeys();

    } catch (error) {
        handleError(error);
    } finally {
        busy = false;

        if (button) {
            button.disabled = false;
        }
    }
}

function createText(tag, text, className = "") {
    const element = document.createElement(tag);

    element.textContent = text;

    if (className) {
        element.className = className;
    }

    return element;
}

async function renamePasskey(passkey) {
    const newName = prompt(
        "Neuer Name:",
        passkey.name || ""
    );

    if (newName === null) return;

    const name = newName.trim();

    if (!name) {
        message("Der Name darf nicht leer sein.");
        return;
    }

    try {
        await account.updatePasskey({
            passkeyId: passkey.$id,
            name
        });

        message("Passkey umbenannt.");

        await loadPasskeys();

    } catch (error) {
        handleError(error);
    }
}

async function deletePasskey(passkey) {
    const confirmed = confirm(
        `Passkey "${passkey.name || "Unbenannt"}" wirklich löschen?`
    );

    if (!confirmed) return;

    try {
        await account.deletePasskey({
            passkeyId: passkey.$id
        });

        message("Passkey gelöscht.");

        await loadPasskeys();

    } catch (error) {
        handleError(error);
    }
}

function renderPasskey(passkey) {
    const item = document.createElement("div");

    item.className = "passkey-item";

    const title = createText(
        "h3",
        passkey.name || "Unbenannter Passkey"
    );

    const created = createText(
        "p",
        "Erstellt: " + formatDate(passkey.$createdAt),
        "passkey-meta"
    );

    const lastUsed = createText(
        "p",
        "Letzter Login: " +
        formatDate(passkey.lastUsedAt),
        "passkey-meta"
    );

    const actions = document.createElement("div");

    actions.className = "passkey-actions";

    const renameButton = createText(
        "button",
        "Umbenennen"
    );

    renameButton.type = "button";

    renameButton.addEventListener(
        "click",
        () => renamePasskey(passkey)
    );

    const deleteButton = createText(
        "button",
        "Löschen",
        "danger-button"
    );

    deleteButton.type = "button";

    deleteButton.addEventListener(
        "click",
        () => deletePasskey(passkey)
    );

    actions.append(
        renameButton,
        deleteButton
    );

    item.append(
        title,
        created,
        lastUsed,
        actions
    );

    return item;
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
            list.appendChild(
                renderPasskey(passkey)
            );
        }

    } catch (error) {
        list.textContent =
            "Passkeys konnten nicht geladen werden.";

        handleError(error);
    }
}

async function reauthenticate() {
    const confirmed = confirm(
        "Du wirst abgemeldet. " +
        "Melde dich anschließend erneut an, " +
        "um sicherheitskritische Änderungen vorzunehmen."
    );

    if (!confirmed) return;

    try {
        await account.deleteSession({
            sessionId: "current"
        });

        location.href = "login.html";

    } catch (error) {
        handleError(error);
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    const user = await checkAccount();

    if (!user) return;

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

    await loadPasskeys();
});
