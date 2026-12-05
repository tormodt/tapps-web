(() => {
  const AD_CLIENT = "ca-pub-8464341784962850";
  const SIDE_SLOT = "5160590540";   // tapps-game-side (Vertical)
  const BOTTOM_SLOT = "3087739780"; // tapps-game-bottom (Horizontal)

  function createAdIns(slotId, format, styleText) {
    const ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.cssText = styleText;
    ins.setAttribute("data-ad-client", AD_CLIENT);
    ins.setAttribute("data-ad-slot", slotId);
    ins.setAttribute("data-ad-format", format);
    ins.setAttribute("data-full-width-responsive", "false");
    return ins;
  }

  function pushAd(el) {
    try {
      if (!el || el.offsetWidth === 0 || el.offsetHeight === 0) return;
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (_) {
      // AdSense script not loaded yet or blocked — fail silently without touching gameplay
    }
  }

  function mountShell() {
    if (document.body.classList.contains("tapps-ad-shell")) return;

    const existingNodes = Array.from(document.body.childNodes).filter(
      (n) => !(n.nodeType === 1 && n.tagName === "SCRIPT")
    );

    const leftRail = document.createElement("aside");
    leftRail.className = "tapps-ad-rail tapps-ad-rail-left";
    leftRail.setAttribute("aria-label", "Advertisement");
    const leftIns = createAdIns(SIDE_SLOT, "vertical", "display:inline-block;width:160px;height:600px");
    leftRail.appendChild(leftIns);

    const center = document.createElement("div");
    center.className = "tapps-game-center";

    const gameContent = document.createElement("div");
    gameContent.className = "tapps-game-content";
    existingNodes.forEach((n) => gameContent.appendChild(n));

    const bottomBar = document.createElement("footer");
    bottomBar.className = "tapps-ad-bottom";
    bottomBar.setAttribute("aria-label", "Advertisement");
    const isDesktop = window.innerWidth >= 768 && window.innerHeight >= 640;
    const bottomStyle = isDesktop
      ? "display:inline-block;width:728px;height:90px"
      : "display:inline-block;width:320px;height:50px";
    const bottomIns = createAdIns(BOTTOM_SLOT, "horizontal", bottomStyle);
    bottomBar.appendChild(bottomIns);

    center.appendChild(gameContent);
    center.appendChild(bottomBar);

    const rightRail = document.createElement("aside");
    rightRail.className = "tapps-ad-rail tapps-ad-rail-right";
    rightRail.setAttribute("aria-label", "Advertisement");
    const rightIns = createAdIns(SIDE_SLOT, "vertical", "display:inline-block;width:160px;height:600px");
    rightRail.appendChild(rightIns);

    document.body.classList.add("tapps-ad-shell");
    document.body.prepend(rightRail);
    document.body.prepend(center);
    document.body.prepend(leftRail);

    // Let game canvases adapt cleanly to the new center stage dimensions
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"));
      pushAd(leftIns);
      pushAd(rightIns);
      pushAd(bottomIns);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountShell, { once: true });
  } else {
    mountShell();
  }
})();
