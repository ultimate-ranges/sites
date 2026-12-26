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
    return await account.get();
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

async function startMfaLogin() {
    $("normalLogin").hidden = true;
    $("mfaLogin").hidden = false;

    const factors = await account.listMfaFactors();

    if (!factors.totp) {
        throw new Error("Kein Authenticator verfügbar.");
    }

    const challenge = await account.createMfaChallenge({
        factor: "totp"
    });

    mfaChallengeId = challenge.$id;

    message("Authenticator-Code eingeben.");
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

async function useRecoveryCode() {
    const challenge = await account.createMfaChallenge({
        factor: "recoverycode"
    });

    mfaChallengeId = challenge.$id;

    $("loginMfaCode").value = "";
    $("loginMfaCode").removeAttribute("pattern");

    document.querySelector(
        'label[for="loginMfaCode"]'
    ).textContent = "Wiederherstellungscode";

    message("Wiederherstellungscode eingeben.");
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

async function requestRecovery() {
    await account.createRecovery({
        email: $("recoveryEmail").value.trim(),
        url: new URL("login.html", location.href).href
    });

    message("Wiederherstellungs-E-Mail angefordert.");
}

// Authenticator einrichten

async function setupAuthenticator() {
    message("Authenticator wird vorbereitet ...");

    const factors = await account.listMfaFactors();

    if (factors.totp) {
        message("Ein Authenticator ist bereits eingerichtet.");
        return;
    }

    // Wiederherstellungscodes zuerst erzeugen.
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

    message("Authenticator bestätigt. Sichere deine Wiederherstellungscodes.");
}

async function enableMfa() {
    if (!authenticatorVerified) {
        throw new Error("Authenticator zuerst bestätigen.");
    }

    if (!$("codesSaved").checked) {
        throw new Error("Bitte Wiederherstellungscodes sichern.");
    }

    await account.updateMFA({
        mfa: true
    });

    recoveryCodes = [];

    $("recoveryCodes").textContent = "";
    $("recoveryArea").hidden = true;
    $("mfaActive").hidden = false;
    $("mfaStatus").textContent = "Aktiv";

    message("Zwei-Faktor-Authentifizierung aktiviert.");
}

function downloadRecoveryCodes() {
    if (!recoveryCodes.length) return;

    const blob = new Blob(
        [recoveryCodes.join("\n")],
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

// Seiten initialisieren

document.addEventListener("DOMContentLoaded", async () => {
    const page = document.body.dataset.page;

    // Startseite

    if (page === "index") {
        try {
            await currentUser();
            go("home");
        } catch {
            // Besucher bleibt auf der Startseite.
        }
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
                await useRecoveryCode();
            } catch (error) {
                message(error.message);
            }
        });

        $("moreOptionsButton").addEventListener("click", () => {
            const open = $("moreProviders").hidden;

            $("moreProviders").hidden = !open;

            $("moreOptionsButton").setAttribute(
                "aria-expanded",
                String(open)
            );

            $("moreArrow").textContent = open ? "−" : "+";
        });

        $("recoveryButton").addEventListener("click", () => {
            $("recoveryArea").hidden = !$("recoveryArea").hidden;
        });

        bindForm("recoveryForm", requestRecovery);

        const params = new URLSearchParams(location.search);

        if (params.has("userId") && params.has("secret")) {
            $("resetArea").hidden = false;

            bindForm("resetForm", async () => {
                await account.updateRecovery({
                    userId: params.get("userId"),
                    secret: params.get("secret"),
                    password: $("resetPassword").value
                });

                message("Passwort erfolgreich geändert.");

                history.replaceState({}, "", "login.html");
            });
        } else {
            try {
                await account.get();
                go("home");
            } catch (error) {
                if (error.type === "user_more_factors_required") {
                    try {
                        await startMfaLogin();
                    } catch (mfaError) {
                        message(mfaError.message);
                    }
                }
            }
        }
    }

    // Geschützte Seiten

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
                user.emailVerification ? "Bestätigt" : "Nicht bestätigt";
        }

        if (page === "sicherheit") {
            $("mfaStatus").textContent = user.mfa ? "Aktiv" : "Inaktiv";

            if (user.mfa) {
                $("mfaActive").hidden = false;
            } else {
                $("mfaStart").hidden = false;
            }
        }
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

        $("downloadCodes").addEventListener(
            "click",
            downloadRecoveryCodes
        );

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
