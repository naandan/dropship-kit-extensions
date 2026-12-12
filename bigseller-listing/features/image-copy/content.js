/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
(function () {
    "use strict";

    function createButton(img) {
        const btn = document.createElement("button");
        btn.className = "copy-image-url-btn";
        btn.textContent = "Salin";

        Object.assign(btn.style, {
            position: "absolute",
            top: "4px",
            right: "4px",
            zIndex: "999",
            padding: "2px 8px",
            height: "24px",
            border: "1px solid #dcdfe6",
            borderRadius: "4px",
            background: "#ffffff",
            color: "#606266",
            fontSize: "12px",
            fontFamily: "Poppins, sans-serif",
            cursor: "pointer",
            boxShadow: "0 1px 3px rgba(0,0,0,.12)"
        });

        btn.onmouseenter = () => {
            btn.style.background = "#409EFF";
            btn.style.color = "#fff";
        };

        btn.onmouseleave = () => {
            btn.style.background = "#fff";
            btn.style.color = "#606266";
        };

        btn.onclick = async (e) => {
            e.preventDefault();
            e.stopPropagation();

            try {
                await navigator.clipboard.writeText(img.src);

                const old = btn.textContent;
                btn.textContent = "Tersalin";

                setTimeout(() => {
                    btn.textContent = old;
                }, 1000);

            } catch (err) {
                console.error(err);
            }
        };

        return btn;
    }

    function inject() {
        document.querySelectorAll(".variation_images .images_item").forEach(item => {

            if (item.querySelector(".copy-image-url-btn")) return;

            const img = item.querySelector("img");
            const imageBox = item.querySelector(".item_image");

            if (!img || !imageBox) return;

            imageBox.style.position = "relative";
            imageBox.appendChild(createButton(img));
        });
    }

    inject();

    new MutationObserver(() => {
        inject();
    }).observe(document.body, {
        childList: true,
        subtree: true
    });

})();
})();
