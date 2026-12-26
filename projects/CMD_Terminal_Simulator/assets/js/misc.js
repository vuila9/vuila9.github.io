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

// Prevent the page from scrolling down when pressing spacebar inside the console window
document.addEventListener('keydown', function(event) {
    if (event.code === 'Space') {
        event.preventDefault(); 
    }
});

window.onload = function() {
    START_UBUNTU_TERMINAL();
}

