const CAPTURE_URL = "http://localhost:8765/capture";
const LOOKUP_URL = "http://localhost:8765/lookup";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "add-to-external-brain",
    title: "Add to External Brain",
    contexts: ["selection"]
  });

  chrome.contextMenus.create({
    id: "lookup-in-external-brain",
    title: "Lookup in External Brain",
    contexts: ["selection"]
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) {
    return;
  }

  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: collectSelectionContext
    });

    const pageContext = result?.result || {};
    const selectedTerm = (pageContext.selectedText || info.selectionText || "").trim();

    if (!selectedTerm) {
      return;
    }

    if (info.menuItemId === "add-to-external-brain") {
      const payload = {
        term: selectedTerm,
        source_url: tab.url || info.pageUrl || "",
        source_title: tab.title || "",
        surrounding_text: pageContext.surroundingText || "",
        created_at: new Date().toISOString()
      };

      const response = await fetch(CAPTURE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const saved = await response.json();
      await showExternalBrainMessage(tab.id, `Saved "${saved.term}"`);
      return;
    }

    if (info.menuItemId === "lookup-in-external-brain") {
      const response = await fetch(`${LOOKUP_URL}?q=${encodeURIComponent(selectedTerm)}`);
      const lookup = await response.json();
      const message = lookup.found
        ? `${lookup.term.term}: ${lookup.term.meaning || "needs definition"}`
        : `No External Brain match for "${selectedTerm}"`;

      await showExternalBrainMessage(tab.id, message);
    }
  } catch (error) {
    console.error("External Brain capture failed:", error);
    await showExternalBrainMessage(tab.id, "External Brain server is not reachable.");
  }
});

function collectSelectionContext() {
  const selection = window.getSelection();
  const selectedText = selection ? selection.toString() : "";
  let surroundingText = "";

  if (selection && selection.rangeCount > 0) {
    let node = selection.getRangeAt(0).commonAncestorContainer;

    if (node.nodeType === Node.TEXT_NODE) {
      node = node.parentElement;
    }

    const paragraph = node?.closest?.("p, li, blockquote, article, section, main, div");
    surroundingText = (paragraph?.innerText || node?.innerText || "").trim();
  }

  return {
    selectedText,
    surroundingText: surroundingText.slice(0, 4000)
  };
}

async function showExternalBrainMessage(tabId, message) {
  await chrome.scripting.executeScript({
    target: { tabId },
    func: text => {
      const existing = document.getElementById("external-brain-toast");
      if (existing) {
        existing.remove();
      }

      const toast = document.createElement("div");
      toast.id = "external-brain-toast";
      toast.textContent = text;
      toast.style.position = "fixed";
      toast.style.zIndex = "2147483647";
      toast.style.right = "18px";
      toast.style.bottom = "18px";
      toast.style.maxWidth = "420px";
      toast.style.padding = "14px 16px";
      toast.style.borderRadius = "8px";
      toast.style.background = "#19201d";
      toast.style.color = "#fffefb";
      toast.style.boxShadow = "0 12px 28px rgba(0, 0, 0, 0.25)";
      toast.style.font = "14px/1.4 system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      toast.style.whiteSpace = "pre-wrap";
      document.body.appendChild(toast);
      window.setTimeout(() => toast.remove(), 6500);
    },
    args: [message]
  });
}
