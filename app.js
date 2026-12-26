const $ = id => document.getElementById(id);

function message(text) {
    const element = $("message");
    if (element) element.textContent = text;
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
    } catch {
        go("anmelden");
        return null;
    }
}

async function logout() {
    try {
        await account.deleteSession({ sessionId: "current" });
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

        const button = form.querySelector("button[type=submit]");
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

document.addEventListener("DOMContentLoaded", async () => {
    const page = document.body.dataset.page;

    if (page === "index") {
        try {
            await currentUser();
            go("home");
        } catch {}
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

            await account.createEmailPasswordSession({ email, password });
            go("home");
        });
    }

    if (page === "anmelden") {
        bindForm("loginForm", async () => {
            await account.createEmailPasswordSession({
                email: $("email").value.trim(),
                password: $("password").value
            });

            go("home");
        });
    }

    if (["home", "profil", "settings", "security"].includes(page)) {
        const user = await requireLogin();
        if (!user) return;

        if ($("username")) $("username").textContent = user.name || "Benutzer";
        if ($("userEmail")) $("userEmail").textContent = user.email;
        if ($("userId")) $("userId").textContent = user.$id;

        if ($("profileName")) $("profileName").value = user.name || "";
        if ($("profileEmail")) $("profileEmail").value = user.email;
    }

    if (page === "profil") {
        bindForm("profileForm", async () => {
            await account.updateName({
                name: $("profileName").value.trim()
            });

            message("Profil erfolgreich gespeichert!");
        });
    }

    if (page === "security") {
        bindForm("passwordForm", async () => {
            await account.updatePassword({
                password: $("newPassword").value,
                oldPassword: $("oldPassword").value
            });

            $("passwordForm").reset();
            message("Passwort erfolgreich geändert!");
        });
    }

    if (page === "passwort-vergessen") {
        bindForm("recoveryForm", async () => {
            await account.createRecovery({
                email: $("email").value.trim(),
                url: new URL("passwort-zuruecksetzen.html", location.href).href
            });

            message("Wenn die Adresse zu einem Konto gehört, prüfe dein E-Mail-Postfach.");
        });
    }

    if (page === "passwort-zuruecksetzen") {
        bindForm("resetForm", async () => {
            const params = new URLSearchParams(location.search);
            const userId = params.get("userId");
            const secret = params.get("secret");

            if (!userId || !secret) {
                throw new Error("Ungültiger Wiederherstellungslink.");
            }

            await account.updateRecovery({
                userId,
                secret,
                password: $("newPassword").value
            });

            message("Passwort geändert! Du kannst dich jetzt anmelden.");
        });
    }

    if (page === "verify") {
        const params = new URLSearchParams(location.search);
        const userId = params.get("userId");
        const secret = params.get("secret");

        if (userId && secret) {
            try {
                await account.updateVerification({ userId, secret });
                message("Deine E-Mail wurde erfolgreich bestätigt!");
            } catch (error) {
                message("Bestätigung fehlgeschlagen: " + error.message);
            }
        } else {
            message("Kein Bestätigungslink erkannt.");
        }
    }
});

async function sendVerification() {
    try {
        await account.createVerification({
            url: new URL("verify_email_verifyed.html", location.href).href
        });

        message("Bestätigungs-E-Mail wurde angefordert!");
    } catch (error) {
        message(error.message);
    }
}
