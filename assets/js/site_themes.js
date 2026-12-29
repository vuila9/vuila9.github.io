// ---------------------------------------------------------------------------
// Starts the seasonal themes (snowfall.js, new_year.js) and runs the "Holiday Themes" switch at
// the bottom of the menu, which turns all of them off. The choice is remembered for the next
// visit.
//
// Load this before the theme scripts. A theme does not start itself, it signs up here:
//   siteThemes.register({ name: "christmas", isActive: true, start() { ... } });
// isActive says whether today is one of its days.
//
// Adding a new theme turns the switch back on for everyone, with nothing else to do: turning
// it off saves the names of the themes that exist at that moment, so a name that is not on
// that list must be new. Changing an existing theme does not do this, unless you rename it.
// Pages with the switch must load every theme, or the missing ones look new on other pages.
// ---------------------------------------------------------------------------
(function () {
    const TURNED_OFF_KEY = "themes_turned_off";    // localStorage: names of the themes turned off
    const RELOAD_DELAY = 300;                      // ms; lets the switch finish sliding first

    const themes = [];

    // Browsers can block localStorage; the themes then always stay on.
    function readTurnedOff() {
        try {
            const names = JSON.parse(localStorage.getItem(TURNED_OFF_KEY));
            return Array.isArray(names) ? names : null;
        } catch {
            return null;
        }
    }

    function saveChoice(isOn) {
        try {
            if (isOn) localStorage.removeItem(TURNED_OFF_KEY);
            else localStorage.setItem(TURNED_OFF_KEY, JSON.stringify(themes.map(({ name }) => name)));
        } catch {
            // Blocked, see readTurnedOff.
        }
    }

    function areThemesOn() {
        const turnedOff = readTurnedOff();
        return !turnedOff || themes.some(({ name }) => !turnedOff.includes(name));
    }

    // Only the homepage and the About page have the menu, and so the switch.
    function setUpSwitch(isOn) {
        const themeSwitch = document.getElementById("theme-switch");
        if (!themeSwitch) return;
        themeSwitch.setAttribute("aria-checked", isOn);
        themeSwitch.addEventListener("click", () => {
            const turnOn = themeSwitch.getAttribute("aria-checked") !== "true";
            themeSwitch.setAttribute("aria-checked", turnOn);
            saveChoice(turnOn);
            // A fresh page is the simplest way to add or remove everything a theme changes.
            if (themes.some(({ isActive }) => isActive)) {
                setTimeout(() => window.location.reload(), RELOAD_DELAY);
            }
        });
    }

    window.siteThemes = {
        register(theme) {
            themes.push(theme);
        }
    };

    // By now every theme has signed up, so a new one can be noticed before any of them starts.
    document.addEventListener("DOMContentLoaded", () => {
        const isOn = areThemesOn();
        if (isOn) {
            saveChoice(true);       // forgets an old "off" that a new theme has just overruled
            themes.filter(({ isActive }) => isActive).forEach(theme => theme.start());
        }
        setUpSwitch(isOn);
        // The Back button can bring a page back as it was before the switch was used elsewhere.
        window.addEventListener("pageshow", event => {
            if (event.persisted && areThemesOn() !== isOn) window.location.reload();
        });
    });
})();
