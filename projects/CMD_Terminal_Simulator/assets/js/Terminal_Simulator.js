function START_UBUNTU_TERMINAL() {
    const TERMINAL_CONSOLE = document.getElementById('terminal-body');
    const UMASK = '0002'               // default umask
    const DEFAULT_DIR_PERMISSION  =  777 - Number(UMASK);
    const DEFAULT_FILE_PERMISSION =  666 - Number(UMASK);
    const USERS = InitUser();          // Initialize some users dict {}
    const ROOT_DIR = InitFileSystem(); // Initialize pre-built file structure that starts at root directory
    let CURRENT_USER = USERS['vuila9'];       // {root:root, vuila9:vuila9, ptkv:ptkv}
    let DIR = (CURRENT_USER.getUsername() == 'root') ? `/` : `/home/${CURRENT_USER.getUsername()}`; // default current directory, pwd
    let HOME_DIR = (CURRENT_USER.getUsername() == 'root') ? `/` : `/home/${CURRENT_USER.getUsername()}`;
    let DOMAIN = 'github.io';
    let SUDO = false || (CURRENT_USER.getUsername() == 'root');
    
    let COMMAND = '';
    let CURSOR_POS = 0;    // track where the cursor is
    let HISTORY_POS = 0;   
    let HISTORY_COMMAND = [];

    let TAB_LIST_READY = false; // Tab could not complete any further, so pressing it again lists the options
    let LITERAL_NEXT = false;   // Ctrl+V was pressed: the next key is typed as is, Ctrl shortcuts included
    let PASSWORD_IN_PROGRESS = false;
    let SELF_DESTRUCT = false;
    let SU_TARGET = '';

    addTitleBar();
    addThePrompt();
    appendCursor();

    TERMINAL_CONSOLE.focus();

    TERMINAL_CONSOLE.addEventListener('keydown', (event) => {
        if (MODIFIER_KEYS.includes(event.key)) return;
        if (event.key !== 'Tab')
            TAB_LIST_READY = false;
        if (isShortcut(event)) {
            shortcutHandler(event);
            return;
        }
        LITERAL_NEXT = false;

        let arrow_keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
        removeCursor();

        if (event.key === 'Enter') { // Extract the user input
            event.preventDefault(); // Prevent default "Enter" behavior
            
            const userInput = COMMAND.trim();
            if (COMMAND.length && !PASSWORD_IN_PROGRESS) // never record a password in the history
                HISTORY_COMMAND.push(COMMAND);
            //console.log('User Input:', userInput);  // Do something with the input

            // THIS IS WHERE YOU DO YOUR COMMAND HANDLER
            if (!PASSWORD_IN_PROGRESS) {
                try {
                    command_handler(userInput);
                }
                catch (error) { // a broken command should never freeze the terminal
                    console.error(error);
                    TERMINAL_CONSOLE.innerHTML += `<br><span>bash: internal error: ${escapeHTML(error.message)}</span>`;
                }
            }
            else {
                if (COMMAND === USERS[SU_TARGET].getPassword()) {
                    if (SELF_DESTRUCT) {
                        TERMINAL_CONSOLE.remove(); 
                        addTitleBar("Look at what you have done 💀");
                        return;
                    }
                    CURRENT_USER = USERS[SU_TARGET];
                    HOME_DIR = (CURRENT_USER.getUsername() == 'root') ? `/` : `/home/${CURRENT_USER.getUsername()}`;
                    HOME_DIR = (goToDir(HOME_DIR)) ? HOME_DIR : '/'
                }
                else {
                    if (SELF_DESTRUCT)  {
                        TERMINAL_CONSOLE.innerHTML += '<br><span>*gulp*</span>';
                        SELF_DESTRUCT = false;
                    }
                    else
                        TERMINAL_CONSOLE.innerHTML += '<br><span>su: Authentication failure</span>';
                }
                PASSWORD_IN_PROGRESS = false;
            }

            // Append the user input and move to the next line
            if (TERMINAL_CONSOLE.lastElementChild && TERMINAL_CONSOLE.lastElementChild.tagName != 'BR')
                TERMINAL_CONSOLE.innerHTML += `<br>`;

            if (PASSWORD_IN_PROGRESS) 
                TERMINAL_CONSOLE.innerHTML += '<span>Password: </span><span></span>';
            else 
                addThePrompt();

            // Clear the current command
            COMMAND = '';
            CURSOR_POS = 0;
            HISTORY_POS = HISTORY_COMMAND.length;
            addTitleBar(); // change title bar if pwd is changed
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
        else if (event.key === 'Delete' && !PASSWORD_IN_PROGRESS) { // Handle delete
            let flag = true;
            if (COMMAND.length <= 0)
                flag = false;

            if (flag) {
                COMMAND = COMMAND.slice(0, CURSOR_POS) +  COMMAND.slice(CURSOR_POS+1);
                CURSOR_POS = (CURSOR_POS <= 0) ? 0 : CURSOR_POS;
            }
        }
        else if (event.key === 'Home' && !PASSWORD_IN_PROGRESS) {
            event.preventDefault(); // Prevent the default action (whatever it is)
            CURSOR_POS = 0;
        }
        else if (event.key === 'End' && !PASSWORD_IN_PROGRESS) {
            event.preventDefault(); // Prevent the default action (whatever it is)
            CURSOR_POS = COMMAND.length;
        }
        else if (event.key === 'Tab') {
            event.preventDefault(); // Prevent the default action (moving focus out of the terminal)
            if (!PASSWORD_IN_PROGRESS)
                tabComplete();
        }
        else if (event.key === 'ArrowUp' && !PASSWORD_IN_PROGRESS) {
            event.preventDefault(); // Prevent the default action (scrolling up)
            if (HISTORY_COMMAND.length == 0){
                appendCursor();
                return;
            }
            const inputLine = TERMINAL_CONSOLE.querySelectorAll("span");
            HISTORY_POS--;
            HISTORY_POS = (HISTORY_POS <= 0) ? 0 : HISTORY_POS;
            COMMAND = (HISTORY_COMMAND[HISTORY_POS]) ? HISTORY_COMMAND[HISTORY_POS] : '';
            CURSOR_POS = COMMAND.length;
            inputLine[inputLine.length - 1].innerText = `${COMMAND}`;
            appendCursor();
        }
        else if (event.key === 'ArrowDown' && !PASSWORD_IN_PROGRESS) {
            event.preventDefault(); // Prevent the default action (scrolling down)
            const inputLine = TERMINAL_CONSOLE.querySelectorAll("span");
            HISTORY_POS++;
            HISTORY_POS = (HISTORY_POS >= HISTORY_COMMAND.length) ? (HISTORY_COMMAND.length) : HISTORY_POS;
            COMMAND = HISTORY_COMMAND[HISTORY_POS];

            if (typeof COMMAND !== 'undefined') 
                CURSOR_POS = COMMAND.length;
            else {
                CURSOR_POS = 0;
                COMMAND = '';
            }
            inputLine[inputLine.length - 1].innerText = `${COMMAND}`;
            appendCursor();
        }
        else if (event.key === 'ArrowLeft' && !PASSWORD_IN_PROGRESS) {
            if (COMMAND.length == 0) {
                appendCursor();
                return;
            }
            CURSOR_POS --;
            CURSOR_POS = (CURSOR_POS < 0) ? 0 : CURSOR_POS;
            if (CURSOR_POS >= 0)
                appendCursor('middle');
        }
        else if (event.key === 'ArrowRight' && !PASSWORD_IN_PROGRESS) {
            CURSOR_POS ++;
            if (CURSOR_POS < COMMAND.length) 
                appendCursor('middle');
            else {
                CURSOR_POS = COMMAND.length;
                appendCursor();
            }
        }
        else if (event.key.length === 1) {  // Capture typed characters
            if (PASSWORD_IN_PROGRESS)
                COMMAND += event.key;
            else if (CURSOR_POS == COMMAND.length){
                COMMAND += event.key;
            }
            else {
                COMMAND = COMMAND.slice(0, CURSOR_POS) + event.key + COMMAND.slice(CURSOR_POS);
            }
            CURSOR_POS ++;
        }

        if (!arrow_keys.includes(event.key) ) { // Update the current input line
            redrawInputLine();
        }
        TERMINAL_CONSOLE.scrollTop = TERMINAL_CONSOLE.scrollHeight; // scroll all the way down if any key is pressed
    });

    // Ctrl shortcuts, doing what bash does at its prompt. Any other one is left to the browser.
    function shortcutHandler(event) {
        if (!event.ctrlKey || event.shiftKey) return; // Cmd on a Mac, or Ctrl+Shift+C and the like
        const key = event.key.toLowerCase();

        if (LITERAL_NEXT) { // Ctrl+V came first, so this one is typed: ^V, ^C, ^A...
            LITERAL_NEXT = false;
            event.preventDefault();
            if (PASSWORD_IN_PROGRESS) return;
            insertText(`^${key.toUpperCase()}`);
        }
        else if (key === 'c') {
            if (!window.getSelection().isCollapsed) return; // text is selected: let the browser copy it
            event.preventDefault();
            cancelInput();
        }
        else if (key === 'v') {
            event.preventDefault();
            LITERAL_NEXT = true;
        }
        else if (key === 'z') { // would pause a running program, but nothing runs at the prompt
            event.preventDefault();
        }
        else if (key === 'a') { // start of the line, same as Home
            event.preventDefault();
            if (PASSWORD_IN_PROGRESS) return;
            removeCursor();
            CURSOR_POS = 0;
            redrawInputLine();
        }
        else return;
        TERMINAL_CONSOLE.scrollTop = TERMINAL_CONSOLE.scrollHeight;
    }

    // Ctrl+C: drop what was typed (or the password being asked for) and start a new prompt
    function cancelInput() {
        removeCursor();
        // a password prompt shows nothing that is typed, not even the ^C
        TERMINAL_CONSOLE.innerHTML += PASSWORD_IN_PROGRESS ? '<br>' : '<span>^C</span><br>';
        PASSWORD_IN_PROGRESS = false;
        SELF_DESTRUCT = false;
        COMMAND = '';
        CURSOR_POS = 0;
        HISTORY_POS = HISTORY_COMMAND.length;
        addThePrompt();
        appendCursor();
    }

    // Pasted text, one line at a time (see pasteText in misc.js)
    TERMINAL_CONSOLE.addEventListener('insert-text', (event) => {
        LITERAL_NEXT = false;
        TAB_LIST_READY = false;
        insertText(event.detail);
        TERMINAL_CONSOLE.scrollTop = TERMINAL_CONSOLE.scrollHeight;
    });

    // Adds text where the cursor is
    function insertText(text) {
        removeCursor();
        COMMAND = COMMAND.slice(0, CURSOR_POS) + text + COMMAND.slice(CURSOR_POS);
        CURSOR_POS += text.length;
        redrawInputLine();
    }

    // Shows COMMAND and the cursor again after either has changed
    function redrawInputLine() {
        const inputLine = TERMINAL_CONSOLE.querySelectorAll("span");
        if (!PASSWORD_IN_PROGRESS)
            inputLine[inputLine.length - 1].innerText = `${COMMAND}`;
        if (CURSOR_POS == COMMAND.length)
            appendCursor();
        else
            appendCursor('middle');
    }

    function appendCursor(pos='last') {
        const terminal_cursor = document.createElement('span');
        terminal_cursor.id = 'terminal-cursor';
        terminal_cursor.textContent = '█'; // Cursor character █
        if (pos == 'last') 
            TERMINAL_CONSOLE.appendChild(terminal_cursor);
        else if (pos == 'middle') {
            const inputLine = TERMINAL_CONSOLE.querySelectorAll("span");
            inputLine[inputLine.length - 1].innerHTML = escapeHTML(COMMAND.slice(0, CURSOR_POS));
            inputLine[inputLine.length - 1].innerHTML += `<span id="terminal-cursor-select">${escapeHTML(COMMAND[CURSOR_POS])}</span>`;
            inputLine[inputLine.length - 1].innerHTML += escapeHTML(COMMAND.slice(CURSOR_POS+1));
        }
    }

    function removeCursor() {
        document.getElementById('terminal-cursor')?.remove();
        const terminal_cursor_select = document.getElementById('terminal-cursor-select');
        if (terminal_cursor_select) {
            TERMINAL_CONSOLE.lastChild.textContent = COMMAND;
            terminal_cursor_select.remove();
        }
    }

    function addThePrompt() {
        TERMINAL_CONSOLE.innerHTML += '<span class="terminal-prompt" style="color: rgb(38,162,105); font-weight: bold"></span>';
        TERMINAL_CONSOLE.lastChild.innerHTML += `${CURRENT_USER.getUsername()}@${DOMAIN}`;
        TERMINAL_CONSOLE.innerHTML += '<span>:</span';

        TERMINAL_CONSOLE.innerHTML += '<span class="terminal-directory"></span>';
        TERMINAL_CONSOLE.lastChild.innerHTML += directoryPromptHandler();

        TERMINAL_CONSOLE.innerHTML += '<span></span>';
        TERMINAL_CONSOLE.lastChild.innerHTML += "$ ";
        TERMINAL_CONSOLE.innerHTML += '<span></span>';
    }

    function directoryPromptHandler() {
        if (DIR.split('').every(char => char === '/')) // if dir is string of '/'s, treat as '/' aka root
            return '/';
        if (DIR === `/home/${CURRENT_USER.getUsername()}`)
            return `~`
        else if (DIR.includes(`/home/${CURRENT_USER.getUsername()}`, 0))
            return `~${DIR.slice(HOME_DIR.length)}`;
        else 
            return (DIR[DIR.length - 1] == "/") ? DIR.slice(0, -1) : DIR;
    }

    function addTitleBar(custom_text='') {
        const terminal_bar = document.getElementById('terminal-bar');
        document.getElementById("terminal-title")?.remove();
        if (custom_text.length == 0)
            terminal_bar.innerHTML += `<span id="terminal-title" style="position: absolute; left: 50%; transform: translateX(-50%); margin-top: 8px; font-weight: bold; font-size: 16.5px">${CURRENT_USER.getUsername()}@${DOMAIN}:` + directoryPromptHandler() + `</span>`;
        else
            terminal_bar.innerHTML += `<span id="terminal-title" style="position: absolute; left: 50%; transform: translateX(-50%); margin-top: 8px; font-weight: bold; font-size: 16.5px">${custom_text}</span>`;

    }

    function octalToReadable(permission) {
        // Define the permission characters for each possible permission bit
        const permissionMap = ['---', '--x', '-w-', '-wx', 'r--', 'r-x', 'rw-', 'rwx'];
        
        // Convert the octal number to a string and pad it to ensure it's three digits
        let octalStr = permission.toString().padStart(3, '0');
        
        // Translate each octal digit to its corresponding permission
        let readablePermission = '';
        for (let digit of octalStr) {
            readablePermission += permissionMap[parseInt(digit)];
        }
        
        return readablePermission;
    }

    function userHomeDir(username) {
        return (username == 'root') ? '/' : `/home/${username}`;
    }

    // Walks the file system one component at a time, starting at '/' for an absolute path or at the working directory DIR otherwise.
    // Handles '.', '..', '~' (current user's home), '~user' (that user's home) and any number of extra '/'s.
    // Returns {node, path} where path is the simplified '/path/to/file', or {error} where error is 'ENOENT', 'ENOTDIR' or 'EACCES'.
    // If only the very last component is missing, {error, parent, name} is returned so the caller can create it (echo > newfile).
    // dots_need_x: like the real kernel, also require x to look up '.' and '..' (ls). Left off for cd, since bash
    // handles 'cd ..' as text, which is what lets you leave a chmod 000 directory.
    function resolvePath(path, sudo=SUDO, dots_need_x=false) {
        if (path[0] === '~') {
            const tilde = path.split('/')[0];
            if (tilde === '~')
                path = HOME_DIR + path.slice(1);
            else if (userExists(tilde.slice(1)))
                path = userHomeDir(tilde.slice(1)) + path.slice(tilde.length);
        }

        const stack = [ROOT_DIR]; // every directory (or file, at the very end) walked through so far
        const names = [];         // their names, joined back together to form the simplified path
        if (path[0] !== '/') {    // a relative path starts from wherever we are now
            for (const name of DIR.split('/').filter(name => name !== '')) {
                const child = stack[stack.length - 1].getChildren(name);
                if (!child)
                    return {error: 'ENOENT'};
                stack.push(child);
                names.push(name);
            }
        }

        const parts = path.split('/');
        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            if (part === '')
                continue;
            const cur = stack[stack.length - 1];
            if (!(cur instanceof Directory)) // cant go through a file, ex: file/..
                return {error: 'ENOTDIR'};
            if (dots_need_x && (part === '.' || part === '..') && !sudo && !permissionCheck(cur, 'x'))
                return {error: 'EACCES'};
            if (part === '.')
                continue;
            if (part === '..') {
                if (stack.length > 1) { // prevent going above the root
                    stack.pop();
                    names.pop();
                }
                continue;
            }
            // x permission is required to look inside a directory. '.' and '..' are exempt so a chmod 000 directory can still be left
            if (!sudo && !permissionCheck(cur, 'x'))
                return {error: 'EACCES'};
            const child = cur.getChildren(part);
            if (!child)
                return (i == parts.length - 1) ? {error: 'ENOENT', parent: cur, name: part} : {error: 'ENOENT'};
            stack.push(child);
            names.push(part);
        }

        const node = stack[stack.length - 1];
        if (path.endsWith('/') && node instanceof File) // file/ is not a directory
            return {error: 'ENOTDIR'};
        return {node: node, path: '/' + names.join('/')};
    }

    function pathErrorMessage(error) {
        if (error == 'ENOTDIR')
            return 'Not a directory';
        if (error == 'EACCES')
            return 'Permission denied';
        return 'No such file or directory';
    }

    // 'a/b//' -> 'a/b', but '///' -> '/' so the root keeps its name
    function stripTrailingSlashes(path) {
        const stripped = path.replace(/\/+$/, '');
        return (stripped === '' && path !== '') ? '/' : stripped;
    }

    // Walks a path up to its closest ancestor that still exists, used when rmdir removes the working or home directory.
    function closestExistingDir(path) {
        while (path.length > 1 && !goToDir(path))
            path = path.slice(0, path.lastIndexOf('/')) || '/';
        return path;
    }

    // mkdir: creates the directory at 'path' (any path, its parent must already exist).
    // Returns '' on success, otherwise the reason it failed. With parents (-p), an existing directory is not an error.
    function makeDirectory(path, permission, parents=false) {
        const resolved = resolvePath(stripTrailingSlashes(path));
        if (!resolved.error)
            return (parents && resolved.node instanceof Directory) ? '' : 'File exists';
        if (!resolved.parent) // something before the last component is missing, not a directory or not accessible
            return pathErrorMessage(resolved.error);
        if (!SUDO && !permissionCheck(resolved.parent, 'w'))
            return 'Permission denied';
        const owner = (SUDO) ? 'root' : CURRENT_USER.getUsername();
        resolved.parent.addDirectory(new Directory(resolved.name, owner, permission, resolved.parent));
        return '';
    }

    // mkdir -p: creates every missing directory along 'path', one component at a time.
    // Missing parents get the default permission, only the last directory gets 'permission' (like mkdir -p -m).
    // Returns null on success, otherwise {path, error} naming the component that could not be created.
    function makeDirectories(path, permission) {
        const parts = stripTrailingSlashes(path).split('/');
        for (let i = 0; i < parts.length; i++) {
            if (parts[i] === '')
                continue;
            const prefix = parts.slice(0, i + 1).join('/');
            const is_last = (i == parts.length - 1);
            const resolved = resolvePath(prefix);
            if (!is_last && resolved.node instanceof File) // can't create anything inside a file
                return {path: path, error: 'Not a directory'};
            const error = makeDirectory(prefix, (is_last) ? permission : DEFAULT_DIR_PERMISSION, true);
            if (error)
                return {path: prefix, error: error};
        }
        return null;
    }

    // rmdir: removes the empty directory at 'path' (any path).
    // Returns '' on success, otherwise the reason it failed.
    function removeDirectory(path) {
        path = stripTrailingSlashes(path);
        const last = path.split('/').pop();
        if (last === '.')
            return 'Invalid argument';
        if (last === '..')
            return 'Directory not empty';
        const resolved = resolvePath(path);
        if (resolved.error)
            return pathErrorMessage(resolved.error);
        const node = resolved.node;
        if (!(node instanceof Directory))
            return 'Not a directory';
        if (node === ROOT_DIR)
            return 'Device or resource busy';
        if (node.getChildren().length > 2) // '.' and '..' are always there
            return 'Directory not empty';
        const parent = parentDirOf(resolved.path);
        if (!SUDO && !permissionCheck(parent, 'w'))
            return 'Permission denied';
        parent.removeFilenode(node.getName());
        return '';
    }

    // The directory holding the filenode at a simplified path from resolvePath, ex: '/home/vuila9' -> the 'home' Directory
    function parentDirOf(simplified_path) {
        return goToDir(simplified_path.slice(0, simplified_path.lastIndexOf('/')) || '/');
    }

    // rm: removes 'node' from 'parent'. A directory is emptied first (rm -r), which needs r and x on it to list
    // and enter it, then w on it to delete what is inside. Like the real rm, whatever can be removed is removed,
    // and every failure is pushed onto 'errors' as [display_path, reason]. Returns true if 'node' is gone.
    function removeTree(parent, node, display_path, errors) {
        if (node instanceof Directory) {
            if (!SUDO && !(permissionCheck(node, 'r') && permissionCheck(node, 'x'))) {
                errors.push([display_path, 'Permission denied']);
                return false;
            }
            let emptied = true;
            for (const child of node.getChildren().slice()) { // copy, the list shrinks while removing
                if (child.getName() == '.' || child.getName() == '..')
                    continue;
                const child_path = display_path.replace(/\/+$/, '') + '/' + child.getName();
                if (!removeTree(node, child, child_path, errors))
                    emptied = false;
            }
            if (!emptied) {
                errors.push([display_path, 'Directory not empty']);
                return false;
            }
        }
        if (!SUDO && !permissionCheck(parent, 'w')) {
            errors.push([display_path, 'Permission denied']);
            return false;
        }
        parent.removeFilenode(node.getName());
        return true;
    }

    function goToDir(dir) {
        // dir = '/path/to/dir' == '/path/to/dir/' 
        // since all dir start with / and either end with / or a dir name, this will generalize the dir into a simple array
        if (dir.split('').every(char => char === '/')) // if dir is string of '///'s, treat as '/' aka root
            return ROOT_DIR;
    
        let dir_arr = dir.slice(1).split('/');
        dir_arr = dir_arr.filter(dir => dir !== '');
        // dir_arr = [path, to, dir]
    
        function recursive(cur_dir, dir_arr) {
            try {
                if (!cur_dir.getChildren(dir_arr[0]))
                    return null;
                else {
                    if (dir_arr.length == 1)
                        return cur_dir.getChildren(dir_arr[0]);
                    else 
                        return recursive(cur_dir.getChildren(dir_arr[0]), dir_arr.slice(1));
                }
            }
            catch {
                return null;
            }
        }
        return recursive(ROOT_DIR, dir_arr);
    }

    function setSUDO(flag=false) {
        SUDO = flag || (CURRENT_USER.getUsername() == 'root');
    }

    // Own-property check, so names like 'constructor' or 'toString' are not mistaken for users.
    function userExists(username) {
        return Object.hasOwn(USERS, username);
    }

    // This replaces all occurrences of two or more repeated 'character' with a single 'character'.
    function filterExcessiveCharacter(string, character) {
        let regex = new RegExp(character + '{2,}', 'g'); // Dynamically create the regex
        string = string.replace(regex, character);  
        return string; 
    }

    function permissionCheck(filenode, type='') {
        if (CURRENT_USER.getUsername() == 'root') return true;
        let perm = octalToReadable(filenode.getPermission());

        if (CURRENT_USER.getUsername() == filenode.getOwner())
            return perm.slice(0,3).includes(type);    // check for owner permission (first 3 digits)

        // check for others permisison (last 3 digits)
        return perm.slice(-3).includes(type); 
        //return perm.slice(-3).includes(type) && (filenode.getOwner() == CURRENT_USER.getUsername() || filenode.getOwner() == 'root');   
    }

    // man, Tab //
    function allAvailableSupportedCommands() {
        const manual = []
        manual.push({'help': `<br><span>--help: add anywhere after the command to see available options and short guide`});
        manual.push({'ls':`<br><span>ls (-a, -l, -la): list directory contents (show hidden, show as list, show as both)`});
        manual.push({'cd':`<br><span>cd: change the working directory`});
        manual.push({'touch':`<br><span>touch (-c): change file timestamps, create the file if it does not exist (do not create any file)`});
        manual.push({'echo':`<br><span>echo: display a line of text`});
        manual.push({'cat':`<br><span>cat: concatenate files and print on the standard output`});
        manual.push({'rm':`<br><span>rm (-r, -f, -d, -rf): remove files or directories (remove directory and its contents, ignore nonexistent filenode, remove empty directory, combine options)`});
        manual.push({'mkdir':`<br><span>mkdir (-p, -m ###): make directories (create missing parents, specify permission in octal)`});
        manual.push({'rmdir':`<br><span>rmdir (-p): remove the directory(ies), if they are empty (also remove each parent in the path)`});
        manual.push({'sudo':`<br><span>sudo: a powerful command add-on that lets you bypass almost any restriction (use with caution)`});
        manual.push({'su':`<br><span>su: simply change to another available user`});
        manual.push({'adduser':`<br><span>adduser: add users, must be used with sudo`});
        manual.push({'deluser':`<br><span>deluser: remove a user, must be used with sudo`});
        manual.push({'chmod':`<br><span>chmod: change file mode bits`});
        manual.push({'pwd':`<br><span>pwd: print name of current/working directory`});
        manual.push({'whoami':`<br><span>whoami: print effective user name`});
        manual.push({'umask':`<br><span>umask: display file mode creation mask`});
        manual.push({'clear':`<br><span>clear: clear the terminal screen`});
        manual.push({'history':`<br><span>history (-c, ##): GNU History Library (clear list, show amount from bottom up)`});

        manual.push({'man':`<br><span>man: print the system reference manuals`});
        return manual;
    }

    // Reverse of escapeHTML, file/user names are stored escaped but must be typed and completed unescaped.
    function unescapeHTML(string) {
        return string.replace(/&lt;/g, '<').replace(/&amp;/g, '&');
    }

    // TAB //

    // Works out what can be completed at the cursor. Only the text before the cursor counts, like bash.
    // Returns null if there is nothing to complete, otherwise {token, dir_part, candidates}:
    //   token      the word being completed, as typed (ex: '../th')
    //   dir_part   the directory portion of the token that is kept as typed (ex: '../')
    //   candidates [{name, text, node}], name is the escaped name (for printing), text is what gets typed
    function getCompletions() {
        const words = COMMAND.slice(0, CURSOR_POS).split(' ');
        const token = words.pop(); // '' if the cursor is right after a space
        const previous = words.filter(word => word !== '');
        let sudo = false;
        if (previous[0] == 'sudo') {
            sudo = true;
            previous.shift();
        }

        const candidates = [];
        if (previous.length == 0) { // the first word is a command name
            for (const name of commandNames()) {
                if (name.startsWith(token))
                    candidates.push({name: name, text: name});
            }
            return {token: token, dir_part: '', candidates: candidates};
        }

        const command = previous[0];
        const args = previous.slice(1);
        if (token[0] == '-') // options
            return null;
        let type = null; // what kind of word this command expects here
        if (['ls', 'cat', 'touch', 'rm'].includes(command))
            type = 'path';
        else if (command == 'cd' && args.length == 0 || command == 'rmdir')
            type = 'dir';
        else if (command == 'chmod' && args.length == 1) // the first argument is the mode
            type = 'path';
        else if (['su', 'deluser'].includes(command) && args.length == 0)
            type = 'user';
        else if (command == 'man')
            type = 'command';
        else if (command == 'echo' && ['>', '>>'].includes(args[args.length - 1])) // only the redirection target is a path
            type = 'path';
        if (!type)
            return null;

        if (type == 'command') {
            for (const name of commandNames()) {
                if (name.startsWith(token))
                    candidates.push({name: name, text: name});
            }
        }
        else if (type == 'user') {
            for (const username in USERS) {
                if (username.startsWith(escapeHTML(token)))
                    candidates.push({name: username, text: unescapeHTML(username)});
            }
        }
        else {
            // ex: token = 'this/.././/th' -> dir_part = 'this/.././/', name_part = 'th'
            const split_at = token.lastIndexOf('/') + 1;
            const dir_part = token.slice(0, split_at);
            const name_part = token.slice(split_at);
            const resolved = resolvePath(dir_part || '.', sudo);
            if (resolved.error || !(resolved.node instanceof Directory) || !(sudo || permissionCheck(resolved.node, 'r')))
                return null;

            const prefix = escapeHTML(name_part);
            for (const child of resolved.node.getChildren()) {
                const name = child.getName();
                if (name == '.' || name == '..' || !name.startsWith(prefix))
                    continue;
                if (name[0] == '.' && name_part[0] != '.') // hidden unless asked for
                    continue;
                if (type == 'dir' && !(child instanceof Directory))
                    continue;
                candidates.push({name: name, text: unescapeHTML(name), node: child});
            }
            return {token: token, dir_part: dir_part, candidates: candidates};
        }
        return {token: token, dir_part: '', candidates: candidates};
    }

    function commandNames() {
        return allAvailableSupportedCommands().map(man => Object.keys(man)[0]).filter(name => name != 'help');
    }

    function tabComplete() {
        const completion = getCompletions();
        if (!completion || completion.candidates.length == 0) {
            TAB_LIST_READY = false;
            return;
        }

        // the longest start shared by every candidate
        const texts = completion.candidates.map(candidate => candidate.text);
        let common = texts[0];
        for (const text of texts) {
            while (!text.startsWith(common))
                common = common.slice(0, -1);
        }
        let completed = completion.dir_part + common;
        if (texts.length == 1) // fully completed, move on
            completed += (completion.candidates[0].node instanceof Directory) ? '/' : ' ';

        if (completed != completion.token) {
            COMMAND = COMMAND.slice(0, CURSOR_POS - completion.token.length) + completed + COMMAND.slice(CURSOR_POS);
            CURSOR_POS += completed.length - completion.token.length;
            TAB_LIST_READY = false;
        }
        else if (TAB_LIST_READY) { // nothing left to complete and Tab was pressed twice in a row, show the options
            printCompletionList(completion.candidates);
            TAB_LIST_READY = false;
        }
        else
            TAB_LIST_READY = true;
    }

    // Prints the candidates like ls does, then a fresh prompt. The current input is put back on it by the key handler.
    function printCompletionList(candidates) {
        let stringHTML = '<br>';
        for (const candidate of candidates) {
            if (candidate.node instanceof Directory)
                stringHTML += `<span class="terminal-directory">${candidate.name}</span><span>  </span>`;
            else if (candidate.node && /x$/.test(octalToReadable(candidate.node.getPermission())))
                stringHTML += `<span class="terminal-file-exec">${candidate.name}</span><span>  </span>`;
            else
                stringHTML += `<span>${candidate.name}</span><span>  </span>`;
        }
        TERMINAL_CONSOLE.innerHTML += stringHTML + '<br>';
        addThePrompt();
    }

    function command_handler(command) {
        command = escapeHTML(command);
        if (/^sudo( |$)/.test(command)) {
            setSUDO(true);
            command = command.replace(/^sudo +/, '');
        }
        else 
            setSUDO();

        if (command.split(' ')[0] != 'echo' && !command.split(' ').includes(">>"))
            command = filterExcessiveCharacter(command, ' ');

        const command_components = command.split(" ").slice(1);
        const command_name = command.split(" ")[0];
        const cur_dir = goToDir(DIR);
        switch (command_name){
            case '':
                break;

            case 'ls':
                if (command_components.includes('--help')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: options supported -l, -a (can be combined, ex: -la); syntax: ls [-la] path/to/dir_or_file ...</span>`;
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: listing a directory needs r on it, -l details need x on it too; a file only needs x on the directories leading to it</span>`;
                    break;
                }
                {
                    let long = false;
                    let all = false;
                    let option_error = '';
                    let end_of_options = false; // everything after '--' is a name, even if it starts with '-'
                    const operands = [];
                    for (const arg of command_components) {
                        if (end_of_options || arg[0] != '-' || arg == '-')
                            operands.push(arg);
                        else if (arg == '--')
                            end_of_options = true;
                        else if (arg == '--all')
                            all = true;
                        else if (arg.startsWith('--'))
                            option_error = `unrecognized option '${arg}'`;
                        else {
                            for (const flag of arg.slice(1)) {
                                if (flag == 'l')
                                    long = true;
                                else if (flag == 'a')
                                    all = true;
                                else {
                                    option_error = `invalid option -- '${flag}'`;
                                    break;
                                }
                            }
                        }
                        if (option_error)
                            break;
                    }
                    if (option_error) {
                        TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: ${option_error}</span>`;
                        break;
                    }
                    const option = '-' + (long ? 'l' : '') + (all ? 'a' : '');
                    if (operands.length)
                        printAnyFileNodeInfo(operands, option);
                    else // no operand lists the working directory
                        printAnyFileNodeInfo(['.'], option, true);
                }
                break;
            
            case 'cd':
                if (command_components[0] == '--help') {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: does not support any options; syntax: cd path/to/dir_name</span>`;
                }
                else if (command_components.length > 1) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>bash: ${command_name}: too many arguments</span>`;
                }
                else if (command.length == command_name.length || command_components[0] == '~') // aka just cd
                    DIR = HOME_DIR;
                else { 
                    const resolved = resolvePath(command_components[0]);
                    if (resolved.error)
                        TERMINAL_CONSOLE.innerHTML += `<br><span>bash: ${command_name}: ${command_components[0]}: ${pathErrorMessage(resolved.error)}</span>`;
                    else if (resolved.node instanceof File)
                        TERMINAL_CONSOLE.innerHTML += `<br><span>bash: ${command_name}: ${command_components[0]}: Not a directory</span>`;
                    else if (SUDO || permissionCheck(resolved.node, 'x'))
                        DIR = resolved.path;
                    else
                        TERMINAL_CONSOLE.innerHTML += `<br><span>bash: ${command_name}: ${command_components[0]}: Permission denied</span>`;
                }
                break;

            case 'touch':
                if (command_components.includes('--help')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: option supported -c; syntax: ${command_name} [-c] path/to/file_name</span>`;
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: creates the file if it does not exist yet (its parent directory must exist), -c never creates anything</span>`;
                    break;
                }
                {
                    let no_create = false;
                    let option_error = '';
                    let end_of_options = false; // everything after '--' is a name, even if it starts with '-'
                    const operands = [];
                    for (const arg of command_components) {
                        if (end_of_options || arg[0] != '-' || arg == '-')
                            operands.push(arg);
                        else if (arg == '--')
                            end_of_options = true;
                        else if (arg == '--no-create')
                            no_create = true;
                        else if (arg.startsWith('--'))
                            option_error = `unrecognized option '${arg}'`;
                        else {
                            for (const flag of arg.slice(1)) {
                                if (flag == 'c')
                                    no_create = true;
                                else if (flag != 'a' && flag != 'm') { // -a/-m pick which timestamp to change, there are no timestamps (yet)
                                    option_error = `invalid option -- '${flag}'`;
                                    break;
                                }
                            }
                        }
                        if (option_error)
                            break;
                    }
                    if (option_error) {
                        TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: ${option_error}</span>`;
                        break;
                    }
                    if (!operands.length) {
                        TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: missing file operand</span>`;
                        break;
                    }
                    for (const operand of operands) {
                        const resolved = resolvePath(operand);
                        if (!resolved.error) {
                            // it already exists: touch would only update its timestamps, which needs ownership or write permission
                            const node = resolved.node;
                            if (!SUDO && node.getOwner() != CURRENT_USER.getUsername() && !permissionCheck(node, 'w'))
                                TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: cannot touch '${operand}': Permission denied</span>`;
                        }
                        else if (resolved.parent) { // only the last component is missing, create it
                            if (no_create)
                                continue;
                            if (SUDO || permissionCheck(resolved.parent, 'w')) {
                                const owner = (SUDO) ? 'root' : CURRENT_USER.getUsername();
                                resolved.parent.addFile(new File(resolved.name, owner, DEFAULT_FILE_PERMISSION, resolved.parent));
                            }
                            else
                                TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: cannot touch '${operand}': Permission denied</span>`;
                        }
                        else if (!no_create || resolved.error == 'EACCES')
                            TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: cannot touch '${operand}': ${pathErrorMessage(resolved.error)}</span>`;
                    }
                }
                break;

            case 'echo':
                if (command_components.includes('--help')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: does not support any options; syntax: echo text</span>`;
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: '>'|'>>' add-on is supported; syntax: echo text >|>> file</span>`;
                    break;
                }
                if (!command_components.includes('>') && !command_components.includes('>>')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_components.join(' ')}</span>`;
                    break;
                }
                else if (/> >>/g.test(command_components.join(' '))) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>bash: syntax error near unexpected token '>>'</span>`;
                    break;
                }
                else if (/>> >/g.test(command_components.join(' '))) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>bash: syntax error near unexpected token '>'</span>`;
                    break
                }
                let single_occurence = 0;
                for (let i = 0; i < command_components.length; i++) {
                    if (command_components[i] == '>' || command_components[i] == '>>')
                        single_occurence ++;
                }
                if (single_occurence > 1)
                    TERMINAL_CONSOLE.innerHTML += `<br><span>bash: multiple occurrences of '>' or '>>' are not supported</span>`;

                else {
                    let mode = (command_components.includes('>')) ? 'w' : 'a';
                    let text = [];
                    let path;
                    for (let i = 1; i < command_components.length; i++) {
                        if (command_components[i-1] == '>>' || command_components[i-1] == '>') {
                            path = command_components[i];
                            break;
                        }
                        else
                            text.push(command_components[i-1]);
                    }
                    if (path === undefined) { // nothing after '>' or '>>'
                        TERMINAL_CONSOLE.innerHTML += `<br><span>bash: syntax error near unexpected token 'newline'</span>`;
                        break;
                    }
                    text = text.join(' ').trim();
                    const resolved = resolvePath(path);
                    if (!resolved.error) {
                        if (resolved.node instanceof File) {
                            if (SUDO || permissionCheck(resolved.node, 'w'))
                                resolved.node.setFileContent(text, mode);
                            else
                                TERMINAL_CONSOLE.innerHTML += `<br><span>bash: ${path}: Permission denied</span>`;
                        }
                        else
                            TERMINAL_CONSOLE.innerHTML += `<br><span>bash: ${path}: Is a directory</span>`;
                    }
                    else if (resolved.parent) {  // the file doesnt exist yet, create it inside its parent directory
                        if (SUDO || permissionCheck(resolved.parent, 'w')) {
                            let owner = (SUDO) ? 'root' : CURRENT_USER.getUsername();
                            const new_file = new File(resolved.name, owner, DEFAULT_FILE_PERMISSION, resolved.parent);
                            resolved.parent.addFile(new_file);
                            new_file.setFileContent(text, mode);
                        }
                        else
                            TERMINAL_CONSOLE.innerHTML += `<br><span>bash: ${path}: Permission denied</span>`;
                    }
                    else
                        TERMINAL_CONSOLE.innerHTML += `<br><span>bash: ${path}: ${pathErrorMessage(resolved.error)}</span>`;
                }
                break;

            case 'cat':
                if (command_components.includes('--help')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: does not support any options; syntax: cat file_name</span>`;
                    break;
                }
                let stringHTML = ''
                for (let i = 0; i < command_components.length; i++) {
                    const resolved = resolvePath(command_components[i]);
                    if (!resolved.error) {
                        if (resolved.node instanceof File) {
                            if (SUDO || permissionCheck(resolved.node, 'r')) 
                                stringHTML += (resolved.node.getSize()) ? `<br><span>${resolved.node.getFileContent()}</span>` : '';
                            else 
                                stringHTML += `<br><span>${command_name}: ${command_components[i]}: Permission denied</span>`;
                        }
                        else 
                            stringHTML += `<br><span>${command_name}: ${command_components[i]}: Is a directory</span>`;
                    }
                    else 
                        stringHTML += `<br><span>${command_name}: ${command_components[i]}: ${pathErrorMessage(resolved.error)}</span>`;
                }
                TERMINAL_CONSOLE.innerHTML += stringHTML;
                break;    

            case 'mkdir':
                if (command_components.includes('--help')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: options supported -p, -m; syntax: ${command_name} [-p] [-m 755] path/to/dir_name</span>`;
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: -p creates any missing parent directories and does not complain if the directory already exists</span>`;
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: -m sets the permission (in octal) of the new directory</span>`;
                    break;
                }
                {
                    let parents = false;
                    let mode = DEFAULT_DIR_PERMISSION;
                    let option_error = '';
                    const operands = [];
                    for (let i = 0; i < command_components.length && !option_error; i++) {
                        const arg = command_components[i];
                        let mode_arg = null;
                        if (arg == '--parents')
                            parents = true;
                        else if (arg.startsWith('--mode='))
                            mode_arg = arg.slice('--mode='.length);
                        else if (arg.startsWith('--'))
                            option_error = `unrecognized option '${arg}'`;
                        else if (arg[0] == '-' && arg.length > 1) { // short options, can be combined: -p, -m 755, -pm 755, -m755
                            for (let j = 1; j < arg.length; j++) {
                                if (arg[j] == 'p')
                                    parents = true;
                                else if (arg[j] == 'm') {
                                    mode_arg = arg.slice(j + 1) || command_components[++i];
                                    if (mode_arg === undefined)
                                        option_error = `option requires an argument -- 'm'`;
                                    break;
                                }
                                else {
                                    option_error = `invalid option -- '${arg[j]}'`;
                                    break;
                                }
                            }
                        }
                        else
                            operands.push(arg);

                        if (mode_arg != null && !option_error) {
                            if (/^0?[0-7]{3}$/.test(mode_arg))
                                mode = mode_arg.slice(-3);
                            else
                                option_error = `invalid mode '${mode_arg}'`;
                        }
                    }
                    if (option_error) {
                        TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: ${option_error}</span>`;
                        break;
                    }
                    if (!operands.length) {
                        TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: missing operand</span>`;
                        break;
                    }
                    for (const operand of operands) {
                        if (parents) {
                            const failed = makeDirectories(operand, mode);
                            if (failed)
                                TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: cannot create directory '${failed.path}': ${failed.error}</span>`;
                        }
                        else {
                            const error = makeDirectory(operand, mode);
                            if (error)
                                TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: cannot create directory '${operand}': ${error}</span>`;
                        }
                    }
                }
                break;

            case 'rmdir':
                if (command_components.includes('--help')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: option supported -p; syntax: ${command_name} [-p] path/to/dir_name</span>`;
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: only removes empty directories, -p also removes each parent in the path (rmdir -p a/b/c removes a/b/c, a/b, then a)</span>`;
                    break;
                }
                {
                    let parents = false;
                    let option_error = '';
                    const operands = [];
                    for (const arg of command_components) {
                        if (arg == '--parents')
                            parents = true;
                        else if (arg.startsWith('--'))
                            option_error = `unrecognized option '${arg}'`;
                        else if (arg[0] == '-' && arg.length > 1) {
                            const invalid = arg.slice(1).split('').find(flag => flag != 'p');
                            if (invalid)
                                option_error = `invalid option -- '${invalid}'`;
                            else
                                parents = true;
                        }
                        else
                            operands.push(arg);
                        if (option_error)
                            break;
                    }
                    if (option_error) {
                        TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: ${option_error}</span>`;
                        break;
                    }
                    if (!operands.length) {
                        TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: missing operand</span>`;
                        break;
                    }
                    for (const operand of operands) {
                        let target = stripTrailingSlashes(operand);
                        let error = removeDirectory(target);
                        if (error) {
                            TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: failed to remove '${operand}': ${error}</span>`;
                            continue;
                        }
                        while (parents) { // -p: keep removing the parent named in the path until it runs out (or one fails)
                            const cut = target.lastIndexOf('/');
                            if (cut <= 0) // 'a' has no parent left in the path, '/a' would be '/'
                                break;
                            target = target.slice(0, cut).replace(/\/+$/, '');
                            if (!target)
                                break;
                            error = removeDirectory(target);
                            if (error) {
                                TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: failed to remove directory '${target}': ${error}</span>`;
                                break;
                            }
                        }
                    }
                    // the working or home directory may have just been removed
                    DIR = closestExistingDir(DIR);
                    HOME_DIR = closestExistingDir(HOME_DIR);
                }
                break;

            case 'rm':
                if (command_components.includes('--help')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: options supported -r, -f, -d (can be combined, ex: -rf); syntax: ${command_name} [-rfd] path/to/file_or_dir</span>`;
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: -r removes directories and everything inside them, -d removes empty directories, -f ignores files that do not exist</span>`;
                    break;
                }
                {
                    let f_flag = false;
                    let r_flag = false;
                    let d_flag = false;
                    let no_preserve_root = false;
                    let option_error = '';
                    let end_of_options = false; // everything after '--' is a name, even if it starts with '-'
                    const operands = [];
                    for (const arg of command_components) {
                        if (end_of_options || arg[0] != '-' || arg == '-')
                            operands.push(arg);
                        else if (arg == '--')
                            end_of_options = true;
                        else if (arg == '--recursive')
                            r_flag = true;
                        else if (arg == '--force')
                            f_flag = true;
                        else if (arg == '--dir')
                            d_flag = true;
                        else if (arg == '--no-preserve-root')
                            no_preserve_root = true;
                        else if (arg == '--preserve-root')
                            no_preserve_root = false;
                        else if (arg.startsWith('--'))
                            option_error = `unrecognized option '${arg}'`;
                        else {
                            for (const flag of arg.slice(1)) {
                                if (flag == 'r' || flag == 'R')
                                    r_flag = true;
                                else if (flag == 'f')
                                    f_flag = true;
                                else if (flag == 'd')
                                    d_flag = true;
                                else {
                                    option_error = `invalid option -- '${flag}'`;
                                    break;
                                }
                            }
                        }
                        if (option_error)
                            break;
                    }
                    if (option_error) {
                        TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: ${option_error}</span>`;
                        break;
                    }
                    if (!operands.length) {
                        if (!f_flag) // rm -f with nothing to remove is fine
                            TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: missing operand</span>`;
                        break;
                    }

                    let self_destruct = false;
                    for (const operand of operands) {
                        const last = stripTrailingSlashes(operand).split('/').pop();
                        const resolved = resolvePath(operand);
                        if (resolved.error) {
                            // -f only hides "it isn't there" errors, never "you can't"
                            if (!f_flag || resolved.error == 'EACCES')
                                TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: cannot remove '${operand}': ${pathErrorMessage(resolved.error)}</span>`;
                            continue;
                        }
                        const node = resolved.node;
                        if (node instanceof Directory && !r_flag) {
                            if (!d_flag)
                                TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: cannot remove '${operand}': Is a directory</span>`;
                            else if (last == '.' || last == '..')
                                TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: refusing to remove '.' or '..' directory: skipping '${operand}'</span>`;
                            else { // -d: same as rmdir
                                const error = removeDirectory(operand);
                                if (error)
                                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: cannot remove '${operand}': ${error}</span>`;
                            }
                            continue;
                        }
                        if (last == '.' || last == '..') {
                            TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: refusing to remove '.' or '..' directory: skipping '${operand}'</span>`;
                            continue;
                        }
                        if (node === ROOT_DIR) {
                            if (no_preserve_root) { // 👀
                                self_destruct = true;
                                break;
                            }
                            TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: it is dangerous to operate recursively on '/'</span>`;
                            TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: use --no-preserve-root to override this failsafe</span>`;
                            continue;
                        }
                        const errors = [];
                        removeTree(parentDirOf(resolved.path), node, operand, errors);
                        for (const [path, reason] of errors)
                            TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: cannot remove '${path}': ${reason}</span>`;
                    }

                    if (self_destruct) {
                        if (!SUDO)
                            TERMINAL_CONSOLE.innerHTML += `<br><span>Only root may execute such a devastating command...</span>`;
                        else {
                            TERMINAL_CONSOLE.innerHTML += `<br><span><img src="../../assets/img/misc/whatmini.gif" alt=""/> DON'T DO IT!</span>`;
                            SU_TARGET = 'root';
                            PASSWORD_IN_PROGRESS = true;
                            SELF_DESTRUCT = true;
                        }
                    }
                    // the working or home directory may have just been removed
                    DIR = closestExistingDir(DIR);
                    HOME_DIR = closestExistingDir(HOME_DIR);
                }
                break;

            case 'su':
                if (command_components.includes('--help')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: does not support any option; syntax: su username</span>`;
                    break;
                }
                if (!userExists(command_components[0]))
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: user ${command_components[0]} does not exist or the user entry does not contain all the required fields</span>`;
                else {
                    PASSWORD_IN_PROGRESS = true;
                    SU_TARGET = command_components[0];
                }
                break;

            case 'adduser':
                if (command_components.includes('--help')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: does not support any option; syntax: sudo adduser username</span>`;
                    break;
                }
                if (!SUDO) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>fatal: Only root may add a user to the system.</span>`;
                }
                else if (command_components.length == 0)
                    TERMINAL_CONSOLE.innerHTML += `<br><span>adduser: Only one or two names allowed.</span>`;
                else if (command_components.length > 1)
                    TERMINAL_CONSOLE.innerHTML += `<br><span>fatal: Only one name is allowed.</span>`;
                else if (userExists(command_components[0]))
                    TERMINAL_CONSOLE.innerHTML += `<br><span>fatal: The user \`${command_components[0]}' already exists.</span>`;
                else if (/^\./.test(command_components[0]))
                    TERMINAL_CONSOLE.innerHTML += `<br><span>fatal: The name must not start with '.' character.</span>`;
                else {
                    let username = command_components[0];
                    USERS[username] = new User(username);
                    ROOT_DIR.getChildren('home').addDirectory(new Directory(username, username, '750', ROOT_DIR.getChildren('home')));
                }
                break;

            case 'deluser':
                if (command_components.includes('--help')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: does not support any option; syntax: sudo deluser username</span>`;
                    break;
                }
                if (!SUDO) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>fatal: Only root may remove a user to the system.</span>`;
                }
                else if (command_components.length == 0)
                    TERMINAL_CONSOLE.innerHTML += `<br><span>deluser: Only one or two names allowed.</span>`;
                else if (command_components[0] == 'root' && !command_components.includes('--no-preserve-root')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>fatal: WARNING: You are just about to delete the root account (uid 0). Usually this is never required as it may render the whole system unsuable. If you really want this, call deluser with parameter --no-preserve-root. Stopping now without having performed any action</span>`;
                }
                else if (command_components.includes('root') && command_components.includes('--no-preserve-root')){
                    TERMINAL_CONSOLE.innerHTML += `<br><span><img src="../../assets/img/misc/whatmini.gif" alt=""/> DON'T DO IT!</span>`;
                    SU_TARGET = 'root';
                    PASSWORD_IN_PROGRESS = true;
                    SELF_DESTRUCT = true;
                }
                else if (command_components.length > 1)
                    TERMINAL_CONSOLE.innerHTML += `<br><span>fatal: Only one name is allowed.</span>`;
                else if (!userExists(command_components[0]))
                    TERMINAL_CONSOLE.innerHTML += `<br><span>fatal: The user \`${command_components[0]}' does not exist.</span>`;
                else if (CURRENT_USER.getUsername() == command_components[0]) 
                    TERMINAL_CONSOLE.innerHTML += `<br><span>fatal: The user \`${command_components[0]}' is currently logged in.</span>`;
                else {
                    const home_dir = ROOT_DIR.getChildren('home');
                    home_dir.removeFilenode(command_components[0]);
                    delete USERS[command_components[0]];
                    if (!goToDir(DIR)) // only move if the working directory was removed along with the user
                        DIR = HOME_DIR;
                }
                break;
               
            case 'chmod':
                if (command_components.includes('--help')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: does not support any option; syntax: chmod ### filenode</span>`;
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: only one target filenode is allowed</span>`;
                    break;
                }
                else if (command_components.length > 2) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: too many arguments</span>`;
                }
                else if ((command_components.length < 2))
                    break;
                else {
                    let perm = command_components[0];
                    let filenode_name = command_components[1]
                    if (!/^[0-7]{3}$/.test(perm) || perm.length != 3) {
                        TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: invalid mode: '${perm}'</span>`;
                        break;
                    }
                    const resolved = resolvePath(filenode_name);
                    const temp_filenode = resolved.node;
                    if (temp_filenode){
                        if (temp_filenode.getParent() == null || temp_filenode.getName() == 'root') {
                            TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: changing permissions of '${filenode_name}': Operation not permitted</span>`;
                            break;
                        }
                        if (!SUDO && !permissionCheck(temp_filenode.getParent(), 'w'))
                            TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: changing permissions of '${filenode_name}': Operation not permitted</span>`;
                        else {
                            temp_filenode.setPermission(perm);
                            if (temp_filenode instanceof Directory) { // keep the '.' and '..' entries in sync, ls -la reads them
                                temp_filenode.getChildren('.')?.setPermission(perm);
                                for (const child of temp_filenode.getChildren()) {
                                    if (child instanceof Directory && child.getName() != '.' && child.getName() != '..')
                                        child.getChildren('..')?.setPermission(perm);
                                }
                            }
                        }
                    }
                    else 
                        TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: cannot access '${filenode_name}': ${pathErrorMessage(resolved.error)}</span>`;
                }
                
                break;

            case 'clear':
                if (command_components.includes('--help')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: does not support any options; syntax: clear</span>`;
                    break;
                }
                else if (command.length > command_name.length) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: extra operand '${command_components[0]}'</span>`;
                    break;
                }
                TERMINAL_CONSOLE.innerHTML = '';
                CURSOR_POS = 0;
                break;

            case 'history':
                if (command_components[0] == '--help') {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: option supported -c, ##; syntax: history -c|##</span>`;
                }
                else if (command_components[0] == '-c') { // delete history 👀
                    HISTORY_COMMAND = [];
                }
                else if (Number(command_components[0]) || command_components[0] == 0) { // print a fixed amount of lines from the most recent
                    if (command_components[0] < 0) 
                        TERMINAL_CONSOLE.innerHTML += `<br><span>bash: ${command_name}: ${command_components[0]}: invalid option</span>`;
                    else
                        printHistory(command_components[0]);
                }
                else if (command.length == command_name.length) // just 'history'
                    printHistory();
                else 
                    TERMINAL_CONSOLE.innerHTML += `<br><span>bash: ${command_name}: ${command_components[0]}: numeric argument required</span>`;
                break;

            case 'pwd':
                if (command_components[0] == '--help') {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: does not support any options; syntax: pwd</span>`;
                }
                else
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${DIR}</span>`;
                break;

            case 'whoami':
                if (command_components.includes('--help')) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: does not support any options</span>`;
                    break;
                }
                else if (command.length > command_name.length) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: extra operand '${command_components[1]}'</span>`;
                    break;
                }
                TERMINAL_CONSOLE.innerHTML += `<br><span>${CURRENT_USER.getUsername()}</span>`;
                break;

            case 'umask':
                if (command_components[0] == '--help') {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: does not support any options; syntax: umask</span>`;
                    break;
                }
                else if (command.length > command_name.length) {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>bash: ${command_name}: '${command_components[0][0]}': invalid symbolic mode operator</span>`;
                    break;
                }
                TERMINAL_CONSOLE.innerHTML += `<br><span>${UMASK}</span>`;
                break;
                
            case 'man':
                if (command_components[0] == '--help') {
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: does not support any options; syntax: man command_name</span>`;
                    break;
                }
                else if (command_components == 'command') {
                    let manual = allAvailableSupportedCommands();
                    for (let i = 0; i < manual.length; i++) {
                        const man = manual[i];
                        const comm = Object.keys(man)[0];
                        const info = man[comm];
                        TERMINAL_CONSOLE.innerHTML += info;
                    }
                }
                else {
                    let manual = allAvailableSupportedCommands();
                    for (let i = 0; i < command_components.length; i++) {
                        let found = false;
                        for (let j = 0; j < manual.length; j++) {
                            const man = manual[j];
                            const comm = Object.keys(man)[0];
                            const info = man[comm];
                            if (comm == command_components[i]) {
                                TERMINAL_CONSOLE.innerHTML += info;
                                found = true;
                                break
                            }
                        }
                        if (!found)
                            TERMINAL_CONSOLE.innerHTML += `<br><span>No manual entry for ${command_components[i]}</span>`;
                    }
                }
                break;

            default:
                if (SUDO)
                    TERMINAL_CONSOLE.innerHTML += `<br><span>sudo: ${command_name}: command not found</span>`;
                else
                    TERMINAL_CONSOLE.innerHTML += `<br><span>${command_name}: command not found</span>`;
                break;
        }
        
        // COMMAND HELPER //

        // ls //
        function printFileNodeName(cur_dir, option='') {
            var stringHTML = '';
            for (let i = 0; i < cur_dir.getChildren().length; i++) {
                const filenode = cur_dir.getChildren()[i];
                if (!option.includes('a') && filenode.getName()[0] == ".") continue
                if (filenode instanceof File) {
                    if (/x$/.test(octalToReadable(filenode.getPermission())))
                        stringHTML += `<span class="terminal-file-exec">${filenode.getName()}</span><span>  </span>`;
                    else
                        stringHTML += `<span>${filenode.getName()}</span><span>  </span>`;
                }
                else if (filenode instanceof Directory)
                    stringHTML += `<span class="terminal-directory">${filenode.getName()}</span><span>  </span>`;
            }
            if (stringHTML) {
                TERMINAL_CONSOLE.innerHTML += '<br>';
            }
            TERMINAL_CONSOLE.innerHTML += stringHTML;
        }
        //ls MAIN
        // implicit: the operand is the '.' of a bare 'ls', which opens the directory without looking it up first,
        // so any permission problem reads "cannot open directory" instead of "cannot access"
        function printAnyFileNodeInfo(dir_arr, option='', implicit=false) {
            const access_errors = []; // the path itself could not be reached: missing, not a directory, no x along the way
            const open_errors = [];   // reached a directory, but no r to read what is inside
            const good_dir_obj = [];
            const good_dir_name = [];
            for (let i = 0; i < dir_arr.length; i++) {
                const resolved = resolvePath(dir_arr[i], SUDO, true);
                if (resolved.error) {
                    if (implicit && resolved.error == 'EACCES')
                        open_errors.push(`ls: cannot open directory '${dir_arr[i]}': Permission denied`);
                    else
                        access_errors.push(`ls: cannot access '${dir_arr[i]}': ${pathErrorMessage(resolved.error)}`);
                }
                // a file only needs x on the directories leading to it (already checked), a directory needs r to be listed
                else if (resolved.node instanceof File || SUDO || permissionCheck(resolved.node, 'r'))
                    good_dir_obj.push(resolved.node), good_dir_name.push((dir_arr[i] == '~') ? HOME_DIR : dir_arr[i]);
                else
                    open_errors.push(`ls: cannot open directory '${dir_arr[i]}': Permission denied`);
            }
            for (const error of access_errors.concat(open_errors))
                TERMINAL_CONSOLE.innerHTML += `<br><span>${error}</span>`;
            const bad_dir = access_errors.concat(open_errors); // any failed operand means the others get a 'name:' header

            let flag_file = true;
            for (let i = 0; i < good_dir_obj.length; i++) { // loop only File objects
                if (good_dir_obj[i] instanceof File)  {
                    if (flag_file ) TERMINAL_CONSOLE.innerHTML += `<br>`;
                    if (!option.includes('l')) {
                        TERMINAL_CONSOLE.innerHTML += `<span>${good_dir_name[i]}  </span>`;
                    }
                    else 
                        TERMINAL_CONSOLE.innerHTML += `<span>${printFilenodeInfo(good_dir_obj[i], good_dir_name[i])}</span><br>`;
                    flag_file = false;
                }
            }
                
            let flag_dir = (good_dir_obj.length > 1);
            for (let i = 0; i < good_dir_obj.length; i++) {
                if (good_dir_obj[i] instanceof Directory) {
                    if (!option.includes('l')) {
                        if (flag_file && bad_dir.length == 0 && good_dir_obj.length > 1 && i == 0) 
                            TERMINAL_CONSOLE.innerHTML += `<br><span>${good_dir_name[i]}:</span>`;
                        else if (flag_dir || bad_dir.length > 0) 
                            TERMINAL_CONSOLE.innerHTML += `<br><br><span>${good_dir_name[i]}:</span>`;
                        
                        printFileNodeName(good_dir_obj[i], option);
                    }
                    else {
                        if (flag_dir || bad_dir.length > 0)
                            TERMINAL_CONSOLE.innerHTML += `<br><span>${good_dir_name[i]}:`;
                        // entries are shown as name_typed/entry in the errors, a bare 'ls' shows just the entry
                        const prefix = (implicit) ? '' : stripTrailingSlashes(good_dir_name[i]).replace(/\/$/, '') + '/';
                        printFilenodeInfoList(good_dir_obj[i], option, prefix);
                    }
                }
            }
        }
        //ls
        function printFilenodeInfo(filenode, customized_name=''){
            let maxUsername_length = 0;
            for (let username in USERS) {
                if (USERS.hasOwnProperty(username)) {
                    if (username.length > maxUsername_length) 
                        maxUsername_length = username.length;
                }
            }
            let stringHTML = '';
            stringHTML = (filenode instanceof Directory) ? 'd' : '-'; // file type '-' for file, 'd' for directory
            stringHTML += octalToReadable(filenode.getPermission());
            if (filenode.getName() == "..") 
                stringHTML += " " + "?".toString().padStart(3, ' ');  // I'm so done with this hardlink bs for '..'
            else
                stringHTML += " " + filenode.getHardlink().toString().padStart(3, ' ');
            stringHTML += " " + filenode.getOwner().padEnd(maxUsername_length, ' ');
            stringHTML += " " + filenode.getSize().toString().padStart(4, ' ');
            if (filenode instanceof Directory)
                stringHTML += ` <span class="terminal-directory">${filenode.getName()}</span>`;
            else {
                if (/x$/.test(octalToReadable(filenode.getPermission())))
                    (customized_name) ? stringHTML += ` <span class="terminal-file-exec">${customized_name}</span>` : stringHTML += ` <span class="terminal-file-exec">${filenode.getName()}</span>`;
                else
                    (customized_name) ? stringHTML += ` ${customized_name}` : stringHTML += ` ${filenode.getName()}`;

            }
            return stringHTML;
        }
        //ls -l in a directory without x: only the name and the type (directory or not) are known
        function printUnknownFilenodeInfo(filenode) {
            const maxUsername_length = Math.max(...Object.keys(USERS).map(username => username.length));
            let stringHTML = (filenode instanceof Directory) ? 'd' : '-';
            stringHTML += '?????????';
            stringHTML += ' ' + '?'.padStart(3, ' ');
            stringHTML += ' ' + '?'.padEnd(maxUsername_length, ' ');
            stringHTML += ' ' + '?'.padStart(4, ' ');
            if (filenode instanceof Directory)
                stringHTML += ` <span class="terminal-directory">${filenode.getName()}</span>`;
            else
                stringHTML += ` ${filenode.getName()}`;
            return stringHTML;
        }
        //ls
        function printFilenodeInfoList(cur_dir, option, prefix='') {
            let stringHTML = '';
            if (!SUDO && !permissionCheck(cur_dir, 'x')) {
                // r without x: the names can be read, but none of the entries can be looked at for their details
                for (const filenode of cur_dir.getChildren()) {
                    if (filenode.getName()[0] != '.' || option.includes('a'))
                        TERMINAL_CONSOLE.innerHTML += `<br><span>ls: cannot access '${prefix}${filenode.getName()}': Permission denied</span>`;
                }
                TERMINAL_CONSOLE.innerHTML += `<br><span>total 0</span><br>`;
                for (const filenode of cur_dir.getChildren()) {
                    if (filenode.getName()[0] != '.' || option.includes('a'))
                        stringHTML += `<span>${printUnknownFilenodeInfo(filenode)}</span><br>`;
                }
                TERMINAL_CONSOLE.innerHTML += stringHTML;
                return;
            }
            let total_size = 0;
            for (let i = 0; i < cur_dir.getChildren().length; i++) {
                const filenode = cur_dir.getChildren()[i];
                if (filenode.getName()[0] != '.' || option.includes('a')) {
                    total_size += filenode.getSize();
                }
            }

            TERMINAL_CONSOLE.innerHTML += `<br><span>total ${Math.floor(total_size/1024)}</span><br>`;
            for (let i = 0; i < cur_dir.getChildren().length; i++) {
                const filenode = cur_dir.getChildren()[i];
                if (filenode.getName()[0] != '.' || option.includes('a')) {
                    stringHTML += `<span>${printFilenodeInfo(filenode)}</span><br>`;
                }
            }
            TERMINAL_CONSOLE.innerHTML += stringHTML;
        }

        function printHistory(line=HISTORY_COMMAND.length) {
            let span = HISTORY_COMMAND.length.toString().length;
            for (let i = Math.max(HISTORY_COMMAND.length - line, 0); i < HISTORY_COMMAND.length; i++) { // asking for more lines than exist just prints them all
                TERMINAL_CONSOLE.innerHTML += `<br><span>  ${(i+1).toString().padStart(span, ' ')}  ${escapeHTML(HISTORY_COMMAND[i])}</span>`;
            }
        }
    }

    // INITIALIZE //
    function InitUser() {
        return {'root': new User('root'), 'vuila9': new User('vuila9'), 'ptkv': new User('ptkv')};
    }

    function InitFileSystem() {
        const root = new Directory('/', 'root', DEFAULT_DIR_PERMISSION);
        root.addDirectory(new Directory('.', 'root', DEFAULT_DIR_PERMISSION, root));
        root.addDirectory(new Directory('..', 'root', DEFAULT_DIR_PERMISSION, root));
        root.addDirectory(new Directory('bin', 'root', DEFAULT_DIR_PERMISSION, root));
        root.addDirectory(new Directory('home', 'root', DEFAULT_DIR_PERMISSION, root));
        root.addDirectory(new Directory('home', 'root', DEFAULT_DIR_PERMISSION, root)); // would not add
        root.addDirectory(new Directory('src', 'root', DEFAULT_DIR_PERMISSION, root));
        root.getChildren('src').addDirectory(new Directory('.?', 'root', DEFAULT_DIR_PERMISSION, root.getChildren('src')));
        root.getChildren('src').getChildren('.?').addFile(new File('trust_me_bro', 'root', DEFAULT_DIR_PERMISSION, root.getChildren('src').getChildren('.?')));
        root.getChildren('src').getChildren('.?').getChildren('trust_me_bro').setFileContent('trust him bro');

        const home = root.getChildren('home');
        home.addDirectory(new Directory('vuila9', 'vuila9', DEFAULT_DIR_PERMISSION, home));
        home.addDirectory(new Directory('ptkv', 'ptkv', DEFAULT_DIR_PERMISSION, home));

        const vuila9 = home.getChildren('vuila9');
        vuila9.addDirectory(new Directory('code', 'vuila9', DEFAULT_DIR_PERMISSION, vuila9));
        vuila9.addDirectory(new Directory('this', 'vuila9', DEFAULT_DIR_PERMISSION, vuila9));
        vuila9.addDirectory(new Directory('fun', 'vuila9', DEFAULT_DIR_PERMISSION, vuila9));
        vuila9.addDirectory(new Directory('...is', 'vuila9', DEFAULT_DIR_PERMISSION, vuila9));
        vuila9.addDirectory(new Directory('just', 'vuila9', DEFAULT_DIR_PERMISSION, vuila9));
        vuila9.addDirectory(new Directory('..for', 'vuila9', DEFAULT_DIR_PERMISSION, vuila9));
        vuila9.addDirectory(new Directory('.-.for', 'vuila9', DEFAULT_DIR_PERMISSION, vuila9));
        vuila9.addDirectory(new Directory('.testing', 'vuila9', DEFAULT_DIR_PERMISSION, vuila9));
        vuila9.addDirectory(new Directory('I', 'vuila9', DEFAULT_DIR_PERMISSION, vuila9));
        vuila9.addDirectory(new Directory('.will', 'vuila9', DEFAULT_DIR_PERMISSION, vuila9));
        vuila9.addDirectory(new Directory('.delete', 'vuila9', DEFAULT_DIR_PERMISSION, vuila9));
        vuila9.addFile(new File('later', 'vuila9', DEFAULT_FILE_PERMISSION, vuila9));
        vuila9.addFile(new File('GitHub', 'vuila9', '007', vuila9));
        vuila9.getChildren('GitHub').setFileContent("https://vuila9.github");
        vuila9.getChildren('GitHub').setFileContent(".io/", 'a');
        vuila9.addFile(new File('.hidden', 'vuila9', DEFAULT_FILE_PERMISSION, vuila9));
        vuila9.getChildren('.hidden').setFileContent("you cant possibly read this, or can you 👀");

        const ptkv = home.getChildren('ptkv');
        ptkv.addDirectory(new Directory('ex', 'ptkv', DEFAULT_DIR_PERMISSION, ptkv));
        ptkv.getChildren('ex').addDirectory(new Directory('me', 'ptkv', DEFAULT_DIR_PERMISSION, ptkv.getChildren('ex')));
        ptkv.addFile(new File('MKNQ', 'ptkv', DEFAULT_FILE_PERMISSION, ptkv));
        ptkv.getChildren('MKNQ').setFileContent("still a mystery...");

        const code = vuila9.getChildren('code');
        code.addDirectory(new Directory('is', 'vuila9', DEFAULT_DIR_PERMISSION, code));
        code.addDirectory(new Directory('is', 'vuila9', DEFAULT_DIR_PERMISSION, code));  // would not add
        code.getChildren('is').addFile(new File('fun', 'vuila9', DEFAULT_FILE_PERMISSION, code.getChildren('is')));
        code.getChildren('is').getChildren('fun').setFileContent("code is fun");

        code.addFile(new File('goal', 'vuila9', DEFAULT_FILE_PERMISSION, code));
        code.addFile(new File('goal', 'vuila9', DEFAULT_FILE_PERMISSION, code));         // would not add
        code.getChildren('goal').setFileContent("need to get a job.");

        return root;
    }
}
