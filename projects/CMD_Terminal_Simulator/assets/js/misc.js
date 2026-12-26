// Grab the switch and state display elements
const switchElement = document.getElementById('switch-window');

// Initialize state (on by default, the Ubuntu Terminal is shown first, see the html)
let isOn = true;

// Toggle the 'active' class and update state value when clicked
switchElement.addEventListener('click', function() {
    switchElement.classList.toggle('active');
    isOn = !isOn; // Toggle the state value

    // Update the displayed state
    if (isOn) {
        document.getElementById("command-console").innerHTML = '<div id="terminal-bar"><img class="terminal-img" src="assets/img/topleft_terminal_black.png" alt="Left Image" style="float: left; height: 46px"><img class="terminal-img" src="assets/img/topright_terminal_black.png" alt="Right Image" style="float: right; height: 46px"></div><div id="terminal-body" tabindex="0"><span>Welcome to John\'s scuffed Ubuntu terminal simulator.<br>See "man command" for supported commands.<br><br></span></div>';
        START_UBUNTU_TERMINAL();
        
    } else {
        document.getElementById("command-console").innerHTML = '<div id="cmd-bar"><img class="cmd-img" src="assets/img/topleft_cmd_white.png" alt="Left Image" style="float: left; height: 31px;"><img class="cmd-img" src="assets/img/topright_cmd_white.png" alt="Right Image" style="float: right; height: 31px;"></div><div id="cmd-body" tabindex="0"><span>Microsoft Windows [Version 10.5.18071.17031]<br>(c) Microsoft Corporation. All rights reserved.<br><br></span></div>';
        START_WINDOW_CMD();
    }
});

// Escape '&' and '<' so user input can never be rendered as HTML tags. '>' is left alone since it is needed for echo redirection.
function escapeHTML(string) {
    return string.replace(/&/g, '&amp;').replace(/</g, '&lt;');
}

// Keys that do nothing on their own
const MODIFIER_KEYS = ['Shift', 'Control', 'Alt', 'Meta'];

// Ctrl+letter (or Cmd+letter on a Mac), which must not type the letter. AltGr counts as
// Ctrl+Alt on Windows and is needed to type characters like @ on some keyboards.
function isShortcut(event) {
    return (event.ctrlKey || event.metaKey) && !event.altKey && event.key.length === 1;
}

// Typing while text is selected, like the real ones: Windows CMD drops the selection on
// any key, Ubuntu keeps it until a key changes the selected text itself.
const consoleWindow = document.getElementById('command-console');
let textBeforeKey = '';

// Runs before the console handles the key ("true" = on the way down to it)...
consoleWindow.addEventListener('keydown', function() {
    textBeforeKey = window.getSelection().toString();
}, true);

// ...and this one after it
consoleWindow.addEventListener('keydown', function(event) {
    if (MODIFIER_KEYS.includes(event.key))
        return;

    const selection = window.getSelection();
    const isUbuntu = isOn;
    const shouldClear = isUbuntu ? selection.toString() !== textBeforeKey : !isShortcut(event);
    if (shouldClear)
        selection.removeAllRanges();
});

// Pressing the right button must not change the selection, it is needed just below
consoleWindow.addEventListener('mousedown', function(event) {
    if (event.button === 2)
        event.preventDefault();
});

// Right-click pastes, as in the real CMD. Also like there, right-clicking while text is
// selected copies it instead (CMD only). A long press on a phone still selects text.
consoleWindow.addEventListener('contextmenu', async function(event) {
    const terminal = event.target.closest('#cmd-body, #terminal-body');
    if (!terminal || event.pointerType === 'touch' || !navigator.clipboard?.readText)
        return;
    event.preventDefault();
    terminal.focus({preventScroll: true});

    const selection = window.getSelection();
    const isUbuntu = isOn;
    try {
        if (!isUbuntu && !selection.isCollapsed) {
            await navigator.clipboard.writeText(selection.toString());
            selection.removeAllRanges();
        }
        else
            pasteText(terminal, await navigator.clipboard.readText());
    }
    catch (error) { // the visitor said no to clipboard access, Ctrl+(Shift+)V still works
        console.warn('Clipboard not available:', error.message);
    }
});

// Copying in CMD drops the selection, so a right-click after Ctrl+C pastes. Done a moment
// later because the browser is still reading the selected text at this point.
consoleWindow.addEventListener('copy', function() {
    if (!isOn)
        setTimeout(() => window.getSelection().removeAllRanges());
});

// The browser's own paste shortcuts: Ctrl+V in CMD, Ctrl+Shift+V in Ubuntu
consoleWindow.addEventListener('paste', function(event) {
    const terminal = event.target.closest('#cmd-body, #terminal-body');
    if (!terminal) return;
    event.preventDefault();
    pasteText(terminal, event.clipboardData.getData('text/plain'));
});

// Types the text into the console, pressing Enter at every line break. Ubuntu does not
// run the last line by itself, even if a line break was copied along with it.
function pasteText(terminal, text) {
    const isUbuntu = terminal.id === 'terminal-body';
    const selection = window.getSelection();
    const textBeforePaste = selection.toString();

    let cleanText = text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, '');
    if (isUbuntu)
        cleanText = cleanText.replace(/\n+$/, '');
    if (!cleanText) return;

    cleanText.split('\n').forEach((line, index) => {
        if (!terminal.isConnected) return; // switched to the other console, or self-destructed
        if (index > 0)
            terminal.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true}));
        if (line && terminal.isConnected)
            terminal.dispatchEvent(new CustomEvent('insert-text', {detail: line}));
    });

    if (!isUbuntu || selection.toString() !== textBeforePaste)
        selection.removeAllRanges();
}

// Prevent the page from scrolling down when pressing spacebar inside the console window
document.addEventListener('keydown', function(event) {
    if (event.code === 'Space') {
        event.preventDefault(); 
    }
});

window.onload = function() {
    START_UBUNTU_TERMINAL();
}

