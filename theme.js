(() => {
    const KEY = "website-theme";
    const allowed = ["light", "dark", "system"];

    function getMode() {
        const saved = localStorage.getItem(KEY);
        return allowed.includes(saved) ? saved : "system";
    }

    function applyTheme() {
        const mode = getMode();

        const dark = mode === "dark" ||
            (mode === "system" &&
             window.matchMedia("(prefers-color-scheme: dark)").matches);

        document.documentElement.dataset.theme = dark ? "dark" : "light";
    }

    applyTheme();

    window.matchMedia("(prefers-color-scheme: dark)")
        .addEventListener("change", applyTheme);

    document.addEventListener("DOMContentLoaded", () => {
        const header = document.createElement("header");
        header.className = "topbar";

        header.innerHTML = `
            <a class="brand" href="index.html">
                Account<span>Hub</span>
            </a>

            <div class="top-actions">
                <div class="theme-control">
                    <label for="themeMode">Design</label>
                    <select id="themeMode" aria-label="Farbschema">
                        <option value="system">💻 System</option>
                        <option value="light">☀️ Hell</option>
                        <option value="dark">🌙 Dunkel</option>
                    </select>
                </div>
            </div>
        `;

        document.body.prepend(header);

        const selector = document.getElementById("themeMode");
        selector.value = getMode();

        selector.addEventListener("change", () => {
            localStorage.setItem(KEY, selector.value);
            applyTheme();
        });
    });
})();
