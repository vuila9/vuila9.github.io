// A script made to add project dynamically with ease. Only need to add to 'articlesData' for this to work.
// index.html holds a static copy of the tiles (for search engines and no-JS); keep both in sync.
document.addEventListener("DOMContentLoaded", function() {
    // Get the section where the articles will be added
    const section = document.querySelector("#main .inner .tiles");

    // Data for the articles.
    // To put a corner badge on a tile, add `badge: "New update"` to its entry
    // and a matching .tile-badge span to its static tile in index.html.
    const articlesData = [
        // {
        //     imageSrc: "assets/img/pic08.jpg",
        //     title: "Project name",
        //     desc: "Short description",
        //     link: "projects/Project_name/Project_name.html"
        // },
        {
            imageSrc: "assets/img/program_icons/scenery_tile.png",
            title: "Scenery",
            desc: "A moonlit mountain palace in 2.5D, painted entirely in code. Release sky lanterns and set off fireworks.",
            link: "projects/Scenery/Scenery.html"
        },
        {
            imageSrc: "projects/3D_Tree/apple-touch-icon.png",
            title: "3D Tree",
            desc: "A 3D tree created with Meshy AI. Post your memes and messages right onto it for everyone to see.",
            link: "projects/3D_Tree/3D_Tree.html"
        },
        {
            imageSrc: "projects/Talk2Me/Talk2Me_icon.svg",
            title: "Talk2Me",
            desc: "A live chat room embedded from its own domain - message me and I reply in real time from Discord.",
            link: "projects/Talk2Me/Talk2Me.html"
        },
        {
            imageSrc: "assets/img/program_icons/stream_simulator_tile.jpg",
            title: "Stream Simulator",
            desc: "A streaming simulator that lets you role-play as a streamer with any audience size.",
            link: "projects/Stream_Simulator/Stream_Simulator.html"
        },
        {
            imageSrc: "assets/img/program_icons/snake_tile.jpg",
            title: "Snake Game",
            desc: "Snake game made using HTML, CSS, JS",
            link: "projects/Snake/Snake.html"
        },
        {
            imageSrc: "projects/Games/Games_icon.svg",
            title: "Games",
            desc: "A small collection of classic games recreated for the browser.",
            link: "projects/Games/Games.html"
        },
        {
            imageSrc: "assets/img/program_icons/paint_tile.jpg",
            title: "Paint",
            desc: "A paint program that allows users to draw.",
            link: "projects/MS_Paint/MS_Paint.html"
        },
        {
            imageSrc: "assets/img/program_icons/cube_tile.jpg",
            title: "Cube",
            desc: "A program featuring a 3D object created using Three.js and Blender.",
            link: "projects/Cube/Cube.html"
        },
        {
            imageSrc: "assets/img/program_icons/terminal_tile.jpg",
            title: "Terminal Simulator",
            desc: "A simulator for Windows CMD and Ubuntu Terminal command consoles.",
            link: "projects/CMD_Terminal_Simulator/CMD_Terminal_Simulator.html"
        },
        {
            // Hub page grouping Save File Decoder + Many mini-tools (like Games).
            imageSrc: "projects/Tools/Tools_icon.svg",
            title: "Tools",
            desc: "Handy browser utilities: a save file decoder for game saves, plus a set of mini-tools.",
            link: "projects/Tools/Tools.html"
        },
        {
            imageSrc: "assets/img/program_icons/sudoku_tile.jpg",
            title: "Sudoku Game (v2)",
            desc: "A Sudoku game with built-in solver, featuring a fully implemented GUI using JavaScript, HTML, and CSS.",
            link: "projects/Sudoku_JS/Sudoku_JS.html"
        },
        // {
        //     imageSrc: "assets/img/pic03.jpg",
        //     title: "Sudoku Game",
        //     desc: "A Python-based Sudoku game with a built-in solver, featuring a fully implemented GUI using Tkinter.",
        //     link: "projects/Sudoku_Solver/Sudoku_Solver.html"
        // },
        {
            imageSrc: "assets/img/program_icons/restaurant_tile.jpg",
            title: "Web-based Restaurant",
            desc: "A web-based online restaurant using MongoDB for storing order database and Node.js for server hosting.",
            link: "projects/Web-based_Restaurant/Web-based_Restaurant.html"
        },
        {
            imageSrc: "assets/img/program_icons/storeapp_tile.jpg",
            title: "Store Application",
            desc: "A Java-based application with a graphical user interface (GUI).",
            link: "projects/Store_Application/Store_Application.html"
        }
    ];

    // Build all the project tiles, replacing the static copy.
    function renderTiles() {
        section.innerHTML = "";
        articlesData.forEach(data => {
            const tile_size = '225px';

            // Create the article element
            const article = document.createElement("article");
            article.style.width = tile_size;
            article.style.height = tile_size;
            //article.className = "style8";

            // Create the span with the image
            const span = document.createElement("span");
            span.className = "image";
            span.style.width = tile_size;
            span.style.height = tile_size;
            //span.style.overflow = 'hidden';

            const img = document.createElement("img");
            img.src = data.imageSrc;
            img.style.width = '100%';
            img.style.height = '100%';
            img.style.objectFit = 'fill';
            span.appendChild(img);

            // Create the anchor tag
            const anchor = document.createElement("a");
            anchor.href = data.link;
            // The ".content" description overlay's hover max-height (15em, from
            // main.css) is taller than this fixed 225px tile, so on hover it used
            // to bleed a sliver of text past the tile's actual box — visible, but
            // outside the real hoverable area, which flickered the hover state
            // on/off right at/below the edge. Clipping just this anchor (not the
            // whole article) fixes that without hard-cutting the ".image" blur
            // bloom, which still needs to bleed past its own box for a soft edge.
            anchor.style.overflow = "hidden";

            // Create the h2 element for the title
            const h2 = document.createElement("h2");
            h2.className = 'program_title';
            h2.textContent = data.title;

            // Create the div with the paragraph for the description
            const contentDiv = document.createElement("div");
            contentDiv.className = "content";

            const paragraph = document.createElement("p");
            paragraph.textContent = data.desc;
            contentDiv.appendChild(h2);
            contentDiv.appendChild(paragraph);

            // Append everything together
            anchor.appendChild(contentDiv);
            article.appendChild(span);
            article.appendChild(anchor);

            // Optional "New update"-style corner badge
            if (data.badge) {
                const badge = document.createElement("span");
                badge.className = "tile-badge";
                badge.textContent = data.badge;
                article.appendChild(badge);
            }

            // Append the article to the section
            section.appendChild(article);
        });
    }

    renderTiles();

    // Touch devices can't hover, so a long-press on a tile normally just
    // triggers the browser's default hold behavior (callout menu / text or
    // image selection). Replace that with the same hover reveal desktop gets:
    // toggle a "touch-hover" class while the finger is held down (see the
    // body.is-touch.touch-hover rules in home_page_style.css). Delegated on
    // the section, so it works for every tile renderTiles() adds.
    //
    // A touch only counts as a "hold" (and shows the preview) once it has
    // been down for HOLD_DELAY without moving. A touch released before that
    // is a normal tap and is left alone so it still navigates into the
    // project as usual; a touch that *did* cross into hold territory has its
    // release preventDefault()-ed so lifting the finger off the preview
    // closes it instead of also firing the link's navigation.
    const HOLD_DELAY = 350; // ms
    const MOVE_TOLERANCE = 12; // px a real finger can drift without counting as a scroll
    const touchState = new WeakMap(); // article -> { timer, isHold, startX, startY }

    section.addEventListener("touchstart", (e) => {
        const article = e.target.closest("article");
        if (!article) return;
        const touch = e.changedTouches[0];
        const state = { isHold: false, timer: null, startX: touch.clientX, startY: touch.clientY };
        state.timer = window.setTimeout(() => {
            state.isHold = true;
            article.classList.add("touch-hover");
        }, HOLD_DELAY);
        touchState.set(article, state);
    }, { passive: true });

    section.addEventListener("touchmove", (e) => {
        const article = e.target.closest("article");
        const state = article && touchState.get(article);
        if (!state) return;
        const touch = e.changedTouches[0];
        const dx = touch.clientX - state.startX;
        const dy = touch.clientY - state.startY;
        // A real finger never stays perfectly still, so ignore small jitter and
        // only treat this as an actual scroll/drag past MOVE_TOLERANCE.
        if (Math.hypot(dx, dy) <= MOVE_TOLERANCE) return;
        clearTimeout(state.timer);
        article.classList.remove("touch-hover");
        touchState.delete(article);
    }, { passive: true });

    section.addEventListener("touchend", (e) => {
        const article = e.target.closest("article");
        const state = article && touchState.get(article);
        if (!state) return;
        clearTimeout(state.timer);
        article.classList.remove("touch-hover");
        if (state.isHold) e.preventDefault();
        touchState.delete(article);
    });

    section.addEventListener("touchcancel", (e) => {
        const article = e.target.closest("article");
        const state = article && touchState.get(article);
        if (!state) return;
        clearTimeout(state.timer);
        article.classList.remove("touch-hover");
        touchState.delete(article);
    });

    // Suppress the native long-press callout (iOS "Open/Copy/Share" menu, etc.).
    section.addEventListener("contextmenu", (e) => {
        if (e.target.closest("article")) e.preventDefault();
    });
});

window.onbeforeunload = function() {
    localStorage.setItem("scrollPosition", window.scrollY);
};

// Restore scroll position on page load
window.onload = function() {
    const scrollPosition = localStorage.getItem("scrollPosition");
    if (scrollPosition) {
        window.scrollTo(0, 0);
    }
};
