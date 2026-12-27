(async () => {
    const list = document.getElementById("sharedList");
    const rows = await api("/api/shared");
    const active = rows.filter(r => !r.expired);
    document.getElementById("withMe").textContent = active.length;
    document.getElementById("secureCount").textContent =
        active.filter(r => r.permission === "view").length;
    document.getElementById("expiredCount").textContent = rows.length - active.length;
    document.getElementById("sharedEmpty").hidden = rows.length > 0;

    rows.forEach(r => {
        const cell = addRow(list, [r.name, r.sharedBy,
            r.permission === "view" ? "View only" : "Download", formatDate(r.expires)]);
        if (r.expired) {
            cell.textContent = "Expired";
            return;
        }
        addButton(cell, "View", () => window.open(`/api/shared/${r.id}/view`, "_blank"));
        if (r.permission === "download")
            addButton(cell, "Download", () => location.href = `/api/shared/${r.id}/download`);
    });
    filterRows(document.getElementById("sharedSearch"), list);
})();
