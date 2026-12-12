/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
if (!window.__AE_IMG_EXT__) {
  window.__AE_IMG_EXT__ = true;

  const btn = document.createElement("button");
  btn.textContent = "Images";
  btn.className = "ae-btn";
  document.body.appendChild(btn);

  const overlay = document.createElement("div");
  overlay.className = "ae-overlay";
  overlay.innerHTML = `
    <div class="ae-panel">
      <div class="ae-header">
        <span>Images</span>
        <button class="ae-close">x</button>
      </div>
      <div class="ae-grid"></div>
    </div>
  `;
  document.body.appendChild(overlay);

  const grid = overlay.querySelector(".ae-grid");

  btn.onclick = () => {
    grid.innerHTML = "";

    const images = [...document.querySelectorAll(".slider--img--kD4mIg7 img")]
      .map((image) => image.src.replace(/_220x220.*$/, "_960x960q75.jpg_.avif"));

    images.forEach((url) => {
      const img = document.createElement("img");
      img.src = url;
      img.onclick = () => {
        chrome.runtime.sendMessage({
          type: "DOWNLOAD_ONE",
          url
        });
      };
      grid.appendChild(img);
    });

    overlay.classList.add("show");
  };

  overlay.querySelector(".ae-close").onclick = () => {
    overlay.classList.remove("show");
  };
}

})();
