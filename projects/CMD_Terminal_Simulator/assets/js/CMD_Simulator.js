function START_WINDOW_CMD() {
    const CMD_CONSOLE = document.getElementById("cmd-body");
    let USERS = [new User('vuila9'), new User('ptkv'), new User('guest')];   // Initialize some users
    let DIR = 'C:\\Users\\vuila9'                   // Current directory
    let THE_PROMPT = `${DIR}>`     // The first part of every COMMAND line
    let CURRENT_USER = USERS[0];
    let COMMAND = '';                // To store user input
    let CURSOR_POS = 0;    // track where the cursor is
    let HISTORY_POS = 0;
    let HISTORY_COMMAND = [];


    // Set initial prompt
    CMD_CONSOLE.innerHTML += `<span>${THE_PROMPT}</span>`;
    //CMD_CONSOLE.lastChild.innerText += `${THE_PROMPT}`;

    appendCursor()

    // Focus on div to capture keypresses
    CMD_CONSOLE.focus();

    // Handle keypresses
    CMD_CONSOLE.addEventListener('keydown', (event) => {
        if (MODIFIER_KEYS.includes(event.key) || isShortcut(event)) return; // e.g. Ctrl+C to copy

        let arrow_keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
        removeCursor();

        if (event.key === 'Enter') {
            // Extract the user input
            const userInput = COMMAND.trim();
            if (COMMAND.length)
                HISTORY_COMMAND.push(COMMAND);
            console.log("User Input:", userInput);  // Do something with the input

            // THIS IS WHERE YOU DO YOUR COMMAND HANDLER
            command_handler(userInput);

            // Append the user input and move to the next line
            CMD_CONSOLE.innerHTML += `<br><span>${THE_PROMPT}</span>`;

            // Clear the current command
            COMMAND = '';  
            CURSOR_POS = 0;
            HISTORY_POS = HISTORY_COMMAND.length;
            event.preventDefault(); // Prevent default "Enter" behavior
        } 
        else if (event.key === 'Backspace') { // Handle backspace
            let flag = true;
            if (COMMAND.length <= 0 || CURSOR_POS <= 0)
                flag = false;
            
            if (flag) {
                COMMAND = COMMAND.slice(0, CURSOR_POS-1) +  COMMAND.slice(CURSOR_POS);
                CURSOR_POS--;
                CURSOR_POS = (CURSOR_POS <= 0) ? 0 : CURSOR_POS;
            }
        }
        else if (event.key === 'Delete') { // Handle backspace
            let flag = true;
            if (COMMAND.length <= 0 )
                flag = false;
            
            if (flag) {
                COMMAND = COMMAND.slice(0, CURSOR_POS) +  COMMAND.slice(CURSOR_POS+1);
                CURSOR_POS = (CURSOR_POS <= 0) ? 0 : CURSOR_POS;
            }
        }
        else if (event.key === 'Home') {
            event.preventDefault(); // Prevent the default action (whatever it is)
            CURSOR_POS = 0;
        }
        else if (event.key === 'End') {
            event.preventDefault(); // Prevent the default action (whatever it is)
            CURSOR_POS = COMMAND.length;
        }
        else if (event.key === 'Tab') { // will need to come back to this eventually
            event.preventDefault(); // Prevent the default action (scrolling)
        }
        else if (event.key === 'ArrowUp') {
            event.preventDefault(); // Prevent the default action (scrolling up)
            if (HISTORY_COMMAND.length == 0){
                appendCursor();
                return;
            }
            const inputLine = CMD_CONSOLE.querySelectorAll("span");
            HISTORY_POS--;
            HISTORY_POS = (HISTORY_POS < 0) ? 0 : HISTORY_POS;
            COMMAND = (HISTORY_COMMAND[HISTORY_POS]) ? HISTORY_COMMAND[HISTORY_POS] : '';
            CURSOR_POS = COMMAND.length;
            inputLine[inputLine.length - 1].innerText = `${THE_PROMPT}${COMMAND}`;
            appendCursor();
        }
        else if (event.key === 'ArrowDown') {
            event.preventDefault(); // Prevent the default action (scrolling down)
            if (HISTORY_POS === HISTORY_COMMAND.length - 1) {
                appendCursor();
                return;
            }
            const inputLine = CMD_CONSOLE.querySelectorAll("span");
            HISTORY_POS++;
            HISTORY_POS = (HISTORY_POS > HISTORY_COMMAND.length) ? (HISTORY_COMMAND.length) : HISTORY_POS;
            COMMAND = HISTORY_COMMAND[HISTORY_POS];
            if (typeof COMMAND !== 'undefined') {
                CURSOR_POS = COMMAND.length;
                inputLine[inputLine.length - 1].innerText = `${THE_PROMPT}${COMMAND}`;
            }
            else {
                CURSOR_POS = 0;
                COMMAND = '';
                inputLine[inputLine.length - 1].innerText = `${THE_PROMPT}`;
            }
            appendCursor();
        }
        else if (event.key === 'ArrowLeft') {
            if (COMMAND.length == 0) {
                appendCursor();
                return;
            }
            CURSOR_POS --;
            CURSOR_POS = (CURSOR_POS < 0) ? 0 : CURSOR_POS;
            if (CURSOR_POS >= 0)
                appendCursor('middle');
        }
        else if (event.key === 'ArrowRight') {
            CURSOR_POS ++;
            if (CURSOR_POS < COMMAND.length) 
                appendCursor('middle');
            else {
                CURSOR_POS = COMMAND.length;
                appendCursor();
            }
        }
        else if (event.key.length === 1) {
            // Capture typed characters
            if (CURSOR_POS == COMMAND.length){
                COMMAND += event.key;
            }
            else {
                COMMAND = COMMAND.slice(0, CURSOR_POS) + event.key + COMMAND.slice(CURSOR_POS);
            }
            CURSOR_POS ++;
        }
        if (!arrow_keys.includes(event.key)) { // Update the current input line
            const inputLine = CMD_CONSOLE.querySelectorAll("span");
            inputLine[inputLine.length - 1].innerText = `${THE_PROMPT}${COMMAND}`;
            if (CURSOR_POS == COMMAND.length)
                appendCursor();
            else
                appendCursor('middle');
        }
        CMD_CONSOLE.scrollTop = CMD_CONSOLE.scrollHeight; // scroll all the way down if any key is pressed
    });

    // Pasted text, one line at a time (see pasteText in misc.js), added where the cursor is
    CMD_CONSOLE.addEventListener('insert-text', (event) => {
        removeCursor();
        COMMAND = COMMAND.slice(0, CURSOR_POS) + event.detail + COMMAND.slice(CURSOR_POS);
        CURSOR_POS += event.detail.length;
        const inputLine = CMD_CONSOLE.querySelectorAll("span");
        inputLine[inputLine.length - 1].innerText = `${THE_PROMPT}${COMMAND}`;
        if (CURSOR_POS == COMMAND.length)
            appendCursor();
        else
            appendCursor('middle');
        CMD_CONSOLE.scrollTop = CMD_CONSOLE.scrollHeight;
    });

    function appendCursor(pos='last') {
        const cmd_cursor = document.createElement('span');
        cmd_cursor.id = 'cmd-cursor';
        cmd_cursor.textContent = '_'; // Cursor character
        if (pos == 'last')
            CMD_CONSOLE.appendChild(cmd_cursor);
        else if (pos == 'middle') {
            const inputLine = CMD_CONSOLE.querySelectorAll("span");
            inputLine[inputLine.length - 1].innerHTML = escapeHTML(`${THE_PROMPT}${COMMAND.slice(0, CURSOR_POS)}`);
            inputLine[inputLine.length - 1].innerHTML += `<u id="cmd-cursor-select">${escapeHTML(COMMAND[CURSOR_POS])}</u>`;
            inputLine[inputLine.length - 1].innerHTML += escapeHTML(COMMAND.slice(CURSOR_POS+1));
        }
    }

    function removeCursor() {
        document.getElementById('cmd-cursor')?.remove();
        const cmd_cursor_select = document.getElementById('cmd-cursor-select');
        if (cmd_cursor_select) {
            CMD_CONSOLE.lastChild.textContent = `${THE_PROMPT}${COMMAND}`;
            cmd_cursor_select.remove();
        }
    }

    function initUser() {
        return [new User('vuila9'), new User('ptkv'), new User('guest')];
    }

    function command_handler(command) {
        switch (command){
            case '':
                break;

            case 'cls':
                CMD_CONSOLE.innerHTML = '';
                break;
            case 'whoami':
                CMD_CONSOLE.innerHTML += `<br><span>${CURRENT_USER.getUsername()}</span><br>`;
                break;
            default:
                CMD_CONSOLE.innerHTML += `<br><span>'${escapeHTML(command.split(" ")[0])}' is not recognized as an internal or external command,</span>`;
                CMD_CONSOLE.innerHTML += `<br><span>operable program or batch file.</span><br>`;
                break;
        }
    }
}
