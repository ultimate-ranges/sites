(() => {
    const KEY = "account-theme";
    const media = matchMedia("(prefers-color-scheme: dark)");

    function getMode() {
        const saved = localStorage.getItem(KEY);

        return ["light", "dark", "system"].includes(saved)
            ? saved
            : "system";
    }

    function applyTheme() {
        const mode = getMode();

        document.documentElement.dataset.theme =
            mode === "system"
                ? (media.matches ? "dark" : "light")
                : mode;
    }

    applyTheme();

    media.addEventListener("change", applyTheme);

    document.addEventListener("DOMContentLoaded", () => {
        const header = document.createElement("header");
        header.className = "topbar";

        header.innerHTML = `
            <a class="brand" href="index.html">AccountHub</a>

            <div class="top-actions">
                <nav class="top-links" id="topLinks"></nav>

                <select id="themeMode" aria-label="Design">
                    <option value="system">System</option>
                    <option value="light">Hell</option>
                    <option value="dark">Dunkel</option>
                </select>
            </div>
        `;

        document.body.prepend(header);

        const selector = document.getElementById("themeMode");
        selector.value = getMode();

        selector.addEventListener("change", () => {
            localStorage.setItem(KEY, selector.value);
            applyTheme();
        });

        const page = document.body.dataset.page;
        const nav = document.getElementById("topLinks");

        if (["home", "settings", "sicherheit"].includes(page)) {
            nav.innerHTML = `
                <a href="home.html">Home</a>
                <a href="settings.html">Einstellungen</a>
                <a href="sicherheit.html">Sicherheit</a>
            `;
        }
    });
})();
