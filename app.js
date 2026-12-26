const $ = id => document.getElementById(id);

const avatars = new Appwrite.Avatars(client);

let mfaChallengeId = null;
let recoveryCodes = [];
let authenticatorVerified = false;

function message(text) {
    const element = $("message");

    if (element) {
        element.textContent = text;
    }
}

function go(page) {
    location.href = page + ".html";
}

function bindForm(id, callback) {
    const form = $(id);
    if (!form) return;

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const button = form.querySelector('[type="submit"]');

        if (button) button.disabled = true;

        try {
            await callback();
        } catch (error) {
            message("Fehler: " + error.message);
        } finally {
            if (button) button.disabled = false;
        }
    });
}

async function currentUser() {
    return account.get();
}

async function requireLogin() {
    try {
        return await currentUser();
    } catch (error) {
        if (
            error.type === "user_more_factors_required" ||
            error.code === 401 ||
            error.code === 403
        ) {
            go("login");
            return null;
        }

        message("Fehler: " + error.message);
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

// OAuth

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

    account.createOAuth2Session({
        provider: providers[provider],
        success: new URL("home.html", location.href).href,
        failure: new URL("login.html", location.href).href
    });
}

// MFA Login

async function checkLogin() {
    try {
        await account.get();
        go("home");
    } catch (error) {
        if (error.type === "user_more_factors_required") {
            await startMfaLogin();
            return;
        }

        throw error;
    }
}

async function startMfaLogin(factor = "totp") {
    const factors = await account.listMfaFactors();

    if (factor === "totp" && !factors.totp) {
        throw new Error("Kein Authenticator eingerichtet.");
    }

    if (factor === "recoverycode" && !factors.recoveryCode) {
        throw new Error("Keine Wiederherstellungscodes verfügbar.");
    }

    const challenge = await account.createMfaChallenge({
        factor
    });

    mfaChallengeId = challenge.$id;

    $("normalLogin").hidden = true;
    $("mfaLogin").hidden = false;

    $("loginMfaCode").value = "";

    $("mfaCodeLabel").textContent =
        factor === "totp"
            ? "Authenticator-Code"
            : "Wiederherstellungscode";

    message("");
}

async function completeMfaLogin() {
    if (!mfaChallengeId) {
        throw new Error("Keine MFA-Challenge vorhanden.");
    }

    const code = $("loginMfaCode").value.trim();

    await account.updateMfaChallenge({
        challengeId: mfaChallengeId,
        otp: code
    });

    await account.get();
    go("home");
}

// E-Mail

async function sendVerification() {
    try {
        await account.createVerification({
            url: new URL("verify_email.html", location.href).href
        });

        message("Bestätigungs-E-Mail angefordert.");
    } catch (error) {
        message(error.message);
    }
}

// Passwort-Wiederherstellung

async function requestRecovery() {
    await account.createRecovery({
        email: $("recoveryEmail").value.trim(),
        url: new URL("forgot.html", location.href).href
    });

    message("Falls die Adresse registriert ist, prüfe dein Postfach.");
}

async function resetPassword() {
    const params = new URLSearchParams(location.search);

    const userId = params.get("userId");
    const secret = params.get("secret");

    if (!userId || !secret) {
        throw new Error("Ungültiger Wiederherstellungslink.");
    }

    const password = $("resetPassword").value;
    const confirm = $("resetConfirm").value;

    if (password !== confirm) {
        throw new Error("Passwörter stimmen nicht überein.");
    }

    await account.updateRecovery({
        userId,
        secret,
        password
    });

    $("resetForm").reset();

    history.replaceState({}, "", "forgot.html");

    message("Passwort geändert. Du kannst dich anmelden.");
}

// Authenticator

async function setupAuthenticator() {
    const factors = await account.listMfaFactors();

    if (factors.totp) {
        throw new Error("Authenticator bereits eingerichtet.");
    }

    message("Authenticator wird vorbereitet ...");

    const codes = await account.createMfaRecoveryCodes();
    recoveryCodes = codes.recoveryCodes;

    const authenticator = await account.createMfaAuthenticator({
        type: "totp"
    });

    $("mfaSecret").textContent = authenticator.secret;

    $("mfaQR").src = avatars.getQR({
        text: authenticator.uri,
        size: 300,
        margin: 2,
        download: false
    });

    $("mfaStart").hidden = true;
    $("mfaSetup").hidden = false;

    message("");
}

async function verifyAuthenticator() {
    const code = $("mfaCode").value.trim();

    if (!/^[0-9]{6}$/.test(code)) {
        throw new Error("Bitte sechs Ziffern eingeben.");
    }

    await account.updateMfaAuthenticator({
        type: "totp",
        otp: code
    });

    authenticatorVerified = true;

    $("mfaSetup").hidden = true;
    $("recoveryArea").hidden = false;

    $("recoveryCodes").textContent = recoveryCodes.join("\n");

    message("Authenticator bestätigt.");
}

async function enableMfa() {
    if (!authenticatorVerified) {
        throw new Error("Authenticator zuerst bestätigen.");
    }

    if (!$("codesSaved").checked) {
        throw new Error("Wiederherstellungscodes sichern.");
    }

    await account.updateMFA({
        mfa: true
    });

    clearRecoveryCodes();

    $("recoveryArea").hidden = true;
    $("mfaActive").hidden = false;
    $("mfaStatus").textContent = "Aktiv";

    message("2FA aktiviert.");
}

async function disableMfa() {
    if (!confirm("2FA wirklich deaktivieren?")) return;

    await account.updateMFA({
        mfa: false
    });

    $("mfaActive").hidden = true;
    $("mfaStart").hidden = false;
    $("mfaStatus").textContent = "Inaktiv";

    message("2FA deaktiviert.");
}

// Wiederherstellungscodes

function clearRecoveryCodes() {
    recoveryCodes = [];

    if ($("recoveryCodes")) {
        $("recoveryCodes").textContent = "";
    }
}

function getRecoveryText() {
    if (!recoveryCodes.length) {
        throw new Error("Keine Wiederherstellungscodes vorhanden.");
    }

    return recoveryCodes.join("\n");
}

async function copyRecoveryCodes() {
    await navigator.clipboard.writeText(getRecoveryText());
    message("Codes kopiert.");
}

function downloadRecoveryCodes() {
    const blob = new Blob(
        [getRecoveryText()],
        { type: "text/plain" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "ultimate-range-recovery-codes.txt";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function printRecoveryCodes() {
    const text = getRecoveryText();

    const printWindow = window.open("", "_blank");

    if (!printWindow) {
        throw new Error("Bitte Pop-ups für den Druck erlauben.");
    }

    const title = printWindow.document.createElement("h1");
    title.textContent = "Ultimate-Range Wiederherstellungscodes";

    const codes = printWindow.document.createElement("pre");
    codes.textContent = text;

    printWindow.document.body.append(title, codes);

    printWindow.focus();
    printWindow.print();
}

// Seiten

document.addEventListener("DOMContentLoaded", () => {
    const page = document.body.dataset.page;

    // Weitere Optionen

    const moreButton = $("moreOptionsButton");

    if (moreButton) {
        moreButton.addEventListener("click", () => {
            const area = $("moreProviders");
            const open = area.hidden;

            area.hidden = !open;

            moreButton.setAttribute(
                "aria-expanded",
                String(open)
            );

            $("moreArrow").textContent = open ? "−" : "+";
        });
    }

    document.querySelectorAll("[data-oauth]").forEach(button => {
        button.addEventListener("click", () => {
            oauthLogin(button.dataset.oauth);
        });
    });

    // Startseite

    if (page === "index") {
        currentUser()
            .then(() => go("home"))
            .catch(() => {});
    }

    // Registrierung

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

            await checkLogin();
        });
    }

    // Login

    if (page === "login") {
        bindForm("loginForm", async () => {
            await account.createEmailPasswordSession({
                email: $("email").value.trim(),
                password: $("password").value
            });

            await checkLogin();
        });

        bindForm("mfaLoginForm", completeMfaLogin);

        $("useRecovery").addEventListener("click", async () => {
            try {
                await startMfaLogin("recoverycode");
            } catch (error) {
                message(error.message);
            }
        });

        $("useAuthenticator").addEventListener("click", async () => {
            try {
                await startMfaLogin("totp");
            } catch (error) {
                message(error.message);
            }
        });

        account.get()
            .then(() => go("home"))
            .catch(async error => {
                if (error.type === "user_more_factors_required") {
                    try {
                        await startMfaLogin();
                    } catch (mfaError) {
                        message(mfaError.message);
                    }
                }
            });
    }

    // Passwort vergessen

    if (page === "forgot") {
        const params = new URLSearchParams(location.search);

        if (params.has("userId") && params.has("secret")) {
            $("forgotRequest").hidden = true;
            $("forgotReset").hidden = false;
        }

        bindForm("recoveryForm", requestRecovery);
        bindForm("resetForm", resetPassword);
    }

    // Geschützte Seiten

    if (["home", "settings", "sicherheit"].includes(page)) {
        requireLogin().then(user => {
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
                    user.emailVerification ? "Bestätigt" : "Nicht bestätigt";
            }

            if (page === "sicherheit") {
                $("mfaStatus").textContent =
                    user.mfa ? "Aktiv" : "Inaktiv";

                $("mfaActive").hidden = !user.mfa;
                $("mfaStart").hidden = user.mfa;
            }
        });
    }

    // Einstellungen

    if (page === "settings") {
        bindForm("profileForm", async () => {
            await account.updateName({
                name: $("profileName").value.trim()
            });

            message("Profil gespeichert.");
        });
    }

    // Sicherheit

    if (page === "sicherheit") {
        bindForm("passwordForm", async () => {
            await account.updatePassword({
                password: $("newPassword").value,
                oldPassword: $("oldPassword").value
            });

            $("passwordForm").reset();
            message("Passwort geändert.");
        });

        $("startMfa").addEventListener("click", async () => {
            try {
                await setupAuthenticator();
            } catch (error) {
                message(error.message);
            }
        });

        $("showSecret").addEventListener("click", () => {
            $("secretArea").hidden = !$("secretArea").hidden;
        });

        bindForm("verifyMfaForm", verifyAuthenticator);

        $("downloadCodes").addEventListener("click", () => {
            try {
                downloadRecoveryCodes();
            } catch (error) {
                message(error.message);
            }
        });

        $("copyCodes").addEventListener("click", async () => {
            try {
                await copyRecoveryCodes();
            } catch (error) {
                message(error.message);
            }
        });

        $("printCodes").addEventListener("click", () => {
            try {
                printRecoveryCodes();
            } catch (error) {
                message(error.message);
            }
        });

        $("codesSaved").addEventListener("change", () => {
            $("enableMfa").disabled = !$("codesSaved").checked;
        });

        $("enableMfa").addEventListener("click", async () => {
            try {
                await enableMfa();
            } catch (error) {
                message(error.message);
            }
        });

        $("disableMfa").addEventListener("click", async () => {
            try {
                await disableMfa();
            } catch (error) {
                message(error.message);
            }
        });
    }

    // E-Mail bestätigen

    if (page === "verify") {
        const params = new URLSearchParams(location.search);

        const userId = params.get("userId");
        const secret = params.get("secret");

        if (!userId || !secret) {
            message("Ungültiger Bestätigungslink.");
            return;
        }

        account.updateVerification({ userId, secret })
            .then(() => {
                message("E-Mail erfolgreich bestätigt.");
                history.replaceState({}, "", "verify_email.html");
            })
            .catch(error => {
                message("Bestätigung fehlgeschlagen: " + error.message);
            });
    }
});
