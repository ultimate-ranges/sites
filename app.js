const $ = id => document.getElementById(id);

function message(text) {
    const element = $("message");

    if (element) {
        element.textContent = text;
    }
}

function go(page) {
    location.href = page + ".html";
}

async function currentUser() {
    return await account.get();
}

async function requireLogin() {
    try {
        return await currentUser();
    } catch (error) {
        if (error.code === 401 || error.code === 403) {
            go("login");
            return null;
        }

        message("Verbindung fehlgeschlagen: " + error.message);
        return null;
    }
}

async function logout() {
    try {
        await account.deleteSession({
            sessionId: "current"
        });

        go("index");
    } catch (error) {
        message(error.message);
    }
}

function bindForm(id, callback) {
    const form = $(id);

    if (!form) return;

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const button = form.querySelector('[type="submit"]');

        if (button) button.disabled = true;

        message("Bitte warten ...");

        try {
            await callback();
        } catch (error) {
            message("Fehler: " + error.message);
        } finally {
            if (button) button.disabled = false;
        }
    });
}

function oauthLogin(provider) {
    const providers = {
        google: Appwrite.OAuthProvider.Google,
        discord: Appwrite.OAuthProvider.Discord,
        github: Appwrite.OAuthProvider.Github,
        spotify: Appwrite.OAuthProvider.Spotify,
        dropbox: Appwrite.OAuthProvider.Dropbox
    };

    if (!providers[provider]) {
        message("Unbekannter Anbieter.");
        return;
    }

    const success = new URL("home.html", location.href).href;
    const failure = new URL("login.html", location.href).href;

    try {
        account.createOAuth2Session({
            provider: providers[provider],
            success,
            failure
        });
    } catch (error) {
        message("OAuth-Fehler: " + error.message);
    }
}

async function sendVerification() {
    try {
        await account.createVerification({
            url: new URL("verify_email.html", location.href).href
        });

        message("Bestätigungs-E-Mail angefordert.");
    } catch (error) {
        message("Fehler: " + error.message);
    }
}

async function requestRecovery() {
    const email = $("recoveryEmail").value.trim();

    try {
        await account.createRecovery({
            email,
            url: new URL("login.html", location.href).href
        });

        message("Wiederherstellungs-E-Mail angefordert.");
    } catch (error) {
        message("Fehler: " + error.message);
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    const page = document.body.dataset.page;

    if (page === "index") {
        try {
            await currentUser();
            go("home");
        } catch {
            // Besucher bleibt auf der Startseite.
        }
    }

    if (page === "register") {
        bindForm("registerForm", async () => {
            const email = $("email").value.trim();
            const password = $("password").value;

            await account.create({
                userId: Appwrite.ID.unique(),
                name: $("name").value.trim(),
                email,
                password
            });

            await account.createEmailPasswordSession({
                email,
                password
            });

            go("home");
        });
    }

    if (page === "login") {
        bindForm("loginForm", async () => {
            await account.createEmailPasswordSession({
                email: $("email").value.trim(),
                password: $("password").value
            });

            go("home");
        });

        const moreButton = $("moreOptionsButton");
        const moreProviders = $("moreProviders");

        if (moreButton && moreProviders) {
            moreButton.addEventListener("click", () => {
                const open = moreProviders.hidden;

                moreProviders.hidden = !open;

                moreButton.setAttribute(
                    "aria-expanded",
                    String(open)
                );

                $("moreArrow").textContent = open ? "−" : "+";
            });
        }

        const recoveryButton = $("recoveryButton");

        if (recoveryButton) {
            recoveryButton.addEventListener("click", () => {
                $("recoveryArea").hidden = !$("recoveryArea").hidden;
            });
        }

        bindForm("recoveryForm", requestRecovery);

        // Passwort-Wiederherstellung über den Link aus der E-Mail.
        const params = new URLSearchParams(location.search);

        if (params.has("userId") && params.has("secret")) {
            $("resetArea").hidden = false;

            bindForm("resetForm", async () => {
                await account.updateRecovery({
                    userId: params.get("userId"),
                    secret: params.get("secret"),
                    password: $("resetPassword").value
                });

                $("resetForm").reset();
                message("Passwort geändert. Du kannst dich anmelden.");
                history.replaceState({}, "", "login.html");
            });
        }
    }

    if (["home", "settings", "sicherheit"].includes(page)) {
        const user = await requireLogin();

        if (!user) return;

        if ($("username")) {
            $("username").textContent = user.name || "Benutzer";
        }

        if ($("userEmail")) {
            $("userEmail").textContent = user.email;
        }

        if ($("userId")) {
            $("userId").textContent = user.$id;
        }

        if ($("profileName")) {
            $("profileName").value = user.name || "";
        }

        if ($("profileEmail")) {
            $("profileEmail").value = user.email;
        }

        if ($("emailStatus")) {
            $("emailStatus").textContent =
                user.emailVerification
                    ? "Bestätigt"
                    : "Nicht bestätigt";
        }

        if ($("mfaStatus")) {
            $("mfaStatus").textContent =
                user.mfa ? "Aktiv" : "Inaktiv";
        }
    }

    if (page === "settings") {
        bindForm("profileForm", async () => {
            await account.updateName({
                name: $("profileName").value.trim()
            });

            message("Profil gespeichert.");
        });
    }

    if (page === "sicherheit") {
        bindForm("passwordForm", async () => {
            await account.updatePassword({
                password: $("newPassword").value,
                oldPassword: $("oldPassword").value
            });

            $("passwordForm").reset();

            message("Passwort erfolgreich geändert.");
        });
    }

    if (page === "verify") {
        const params = new URLSearchParams(location.search);
        const userId = params.get("userId");
        const secret = params.get("secret");

        if (!userId || !secret) {
            message("Kein gültiger Bestätigungslink gefunden.");
            return;
        }

        try {
            await account.updateVerification({
                userId,
                secret
            });

            message("E-Mail erfolgreich bestätigt.");
            history.replaceState({}, "", "verify_email.html");
        } catch (error) {
            message("Bestätigung fehlgeschlagen: " + error.message);
        }
    }
});
