"use strict";

(() => {
    const $ = id => document.getElementById(id);

    async function loadProfile() {
        try {
            const user = await account.get();

            const name = user.name || "Benutzer";
            const email = user.email || "";

            if ($("username")) {
                $("username").textContent = name;
            }

            if ($("userEmail")) {
                $("userEmail").textContent = email;
            }

            if ($("profileName")) {
                $("profileName").value = name;
            }

            if ($("profileEmail")) {
                $("profileEmail").value = email;
            }

            if ($("userId")) {
                $("userId").textContent = user.$id;
            }

            if ($("emailStatus")) {
                $("emailStatus").textContent =
                    user.emailVerification
                        ? "Bestätigt"
                        : "Nicht bestätigt";
            }

            const image =
                $("profilePhoto") ||
                $("avatarImage");

            if (image) {
                const avatars = new Appwrite.Avatars(client);

                image.onerror = () => {
                    image.onerror = null;

                    image.src = avatars.getInitials({
                        name,
                        width: 256,
                        height: 256
                    });
                };

                image.src = avatars.getPhoto({
                    userId: user.$id,
                    width: 256,
                    height: 256
                });

                image.hidden = false;

                if ($("avatarLetter")) {
                    $("avatarLetter").hidden = true;
                }
            }

        } catch (error) {
            console.error(
                "Profil konnte nicht geladen werden:",
                error
            );

            const message = $("message");

            if (message) {
                message.textContent =
                    "Profil konnte nicht geladen werden: " +
                    error.message;
            }
        }
    }

    document.addEventListener(
        "DOMContentLoaded",
        loadProfile
    );
})();
