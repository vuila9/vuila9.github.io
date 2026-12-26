// ---------------------------------------------------------------------------
// Console-style text selection, shared by the About page and the CMD/Terminal Simulator.
//
// A browser only colours the text itself, leaving gaps at line ends and on blank
// lines. The real CMD and Ubuntu Terminal fill whole rows: from the first selected
// character to the right edge, every row in between, then up to the last selected
// character.
//
// So that shape is painted as a background of the console (cmd_selection.css has the
// colour and turns the browser's own highlight off). Nothing is added to the page,
// because the simulator rewrites its console's HTML on every key press.
//
// Needs a #cmd-body or #terminal-body inside a #command-console, plus cmd_selection.css.
// ---------------------------------------------------------------------------
(function () {
    const CONSOLE = "#cmd-body, #terminal-body";    // only one of them is on the page at a time
    const CURSOR = ".cursor, #cmd-cursor, #terminal-cursor";    // never part of a selection
    const READY_CLASS = "has-block-selection";

    // Every selected piece of text in the terminal, in reading order, with its
    // position measured from the top left of the terminal's (scrollable) content.
    // Line breaks count as pieces without a width, because a <br> can be a blank row.
    function getSelectedPieces(terminal, range) {
        const origin = terminal.getBoundingClientRect();
        const walker = document.createTreeWalker(terminal, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        const pieces = [];
        while (walker.nextNode()) {
            const node = walker.currentNode;
            const isLineBreak = node.nodeName === "BR";
            if (!isLineBreak && node.nodeType !== Node.TEXT_NODE) continue;
            if (!range.intersectsNode(node) || node.parentElement.closest(CURSOR)) continue;

            const part = document.createRange();
            part.selectNodeContents(node);
            if (node === range.startContainer) part.setStart(node, range.startOffset);
            if (node === range.endContainer) part.setEnd(node, range.endOffset);
            if (part.collapsed && !isLineBreak) continue;

            // Text and row heights differ, and the browser rounds the gap above the text
            // down to a whole pixel, so the row's top is worked out the same way.
            const rowHeight = parseFloat(getComputedStyle(node.parentElement).lineHeight);
            for (const rect of (isLineBreak ? node : part).getClientRects()) {
                if (!rect.width && !isLineBreak) continue;
                const gapAbove = Math.floor((rowHeight - rect.height) / 2);
                const top = rect.top - gapAbove - origin.top + terminal.scrollTop;
                // The far edges round down (0.01 absorbs float errors), or the block would
                // peek out as a thin line around the Ubuntu Terminal's coloured highlights.
                pieces.push({
                    left: rect.left - origin.left,
                    right: Math.floor(rect.right - origin.left + 0.01),
                    top: Math.round(top),
                    bottom: Math.floor(top + rowHeight + 0.01)
                });
            }
        }
        return pieces;
    }

    // The boxes that make up the block. They overlap on purpose, so no thin line can
    // show between two of them when the page is zoomed.
    function getBoxes(first, last) {
        const start = first.left < 2 ? 0 : first.left;    // text sits 1px in from the edge
        if (last.top < (first.top + first.bottom) / 2) {  // same row; bold text can sit 1px off
            return [{ x: `left ${start}px`, y: first.top, width: `${last.right - start}px`, height: first.bottom - first.top }];
        }
        return [
            { x: "right 0px", y: first.top, width: `calc(100% - ${start}px)`, height: last.top - first.top },
            { x: "left 0px", y: first.bottom, width: "100%", height: last.top - first.bottom },
            { x: "left 0px", y: first.bottom, width: `${last.right}px`, height: last.bottom - first.bottom }
        ];
    }

    function drawSelection() {
        const terminal = document.querySelector(CONSOLE);
        if (!terminal) return;

        const selection = window.getSelection();
        const pieces = selection.rangeCount && !selection.isCollapsed
            ? getSelectedPieces(terminal, selection.getRangeAt(0))
            : [];
        // The class stays on: Chrome doesn't repaint line breaks if it is switched on late.
        terminal.classList.add(READY_CLASS);
        if (!pieces.length) {
            terminal.style.backgroundSize = "0 0";
            return;
        }

        const boxes = getBoxes(pieces[0], pieces[pieces.length - 1]);
        // The stylesheet always paints three boxes; a one-row selection repeats its only one.
        while (boxes.length < 3) boxes.push(boxes[0]);
        terminal.style.backgroundPosition = boxes.map(box => `${box.x} top ${box.y}px`).join(", ");
        terminal.style.backgroundSize = boxes.map(box => `${box.width} ${box.height}px`).join(", ");
    }

    document.addEventListener("DOMContentLoaded", function () {
        drawSelection();
        document.addEventListener("selectionchange", drawSelection);
        window.addEventListener("resize", drawSelection);    // the text wraps differently
        // Typing in the simulator or switching language replaces the selected text.
        new MutationObserver(drawSelection).observe(document.getElementById("command-console"),
            { childList: true, characterData: true, subtree: true });
    });
})();
