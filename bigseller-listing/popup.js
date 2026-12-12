const TABS = [
  {
    id: "price-updater",
    label: "Harga",
    src: "features/price-updater/popup.html",
  },
  {
    id: "title-editor",
    label: "Judul",
    src: "features/title-editor/popup.html",
  },
];

// Lebar tetap = konten terlebar (Price Updater 580px). Popup Chrome tidak
// selalu resize saat tab berganti, jadi iframe jangan ikut mengecil.
const WIDTH = 580;
const FRAME_HEIGHT = 540;

const tabsEl = document.getElementById("tabs");
const frame = document.getElementById("frame");

tabsEl.style.width = WIDTH + "px";
frame.style.width = WIDTH + "px";
frame.style.height = FRAME_HEIGHT + "px";

// Halaman fitur yang lebih sempit (mis. Title Editor 360px) tetap di tengah.
frame.addEventListener("load", () => {
  try {
    const doc = frame.contentDocument;
    if (!doc || !doc.head) return;
    const style = doc.createElement("style");
    const background = doc.defaultView
      .getComputedStyle(doc.body)
      .backgroundColor.replace(/\s+/g, " ");
    const pageBackground =
      background === "rgba(0, 0, 0, 0)" || background === "transparent"
        ? "#ffffff"
        : background;
    style.textContent =
      `html { background: ${pageBackground}; } ` +
      "html, body { margin-left: auto !important; margin-right: auto !important; }";
    doc.head.appendChild(style);
  } catch (error) {
    console.warn("Tidak bisa menyisipkan style ke popup fitur", error);
  }
});

function selectTab(tab) {
  frame.src = tab.src;

  for (const button of tabsEl.querySelectorAll(".tab")) {
    button.setAttribute(
      "aria-selected",
      button.dataset.tab === tab.id ? "true" : "false"
    );
  }
}

for (const tab of TABS) {
  const button = document.createElement("button");
  button.className = "tab";
  button.type = "button";
  button.setAttribute("role", "tab");
  button.dataset.tab = tab.id;
  button.textContent = tab.label;
  button.addEventListener("click", () => selectTab(tab));
  tabsEl.appendChild(button);
}

selectTab(TABS[0]);
