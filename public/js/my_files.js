const fileList = document.getElementById("fileList");
const fileInput = document.getElementById("fileInput");
const search = document.getElementById("search");
const dialog = document.getElementById("shareDialog");
const shareMessage = document.getElementById("shareMessage");
let currentId;

async function loadFiles() {
    const files = await api("/api/files");
    fileList.textContent = "";
    document.getElementById("emptyMessage").hidden = files.length > 0;
    files.forEach(f => {
        const cell = addRow(fileList, [f.name, formatSize(f.size), formatDate(f.date)]);
        addButton(cell, "Download", () => location.href = `/api/files/${f.id}/download`);
        addButton(cell, "Share", () => openShare(f));
        addButton(cell, "Delete", async () => {
            if (!confirm(`Delete "${f.name}"?`)) return;
            await api(`/api/files/${f.id}`, { method: "DELETE" });
            loadFiles();
        });
    });
    search.dispatchEvent(new Event("input"));
}

fileInput.addEventListener("change", async () => {
    const errors = [];
    for (const file of fileInput.files) {
        const body = new FormData();
        body.append("file", file);
        try {
            await api("/api/files", { method: "POST", body });
        } catch (err) {
            errors.push(`${file.name}: ${err.message}`);
        }
    }
    fileInput.value = "";
    await loadFiles();
    if (errors.length) alert(errors.join("\n"));
});

async function loadShares() {
    const shares = await api(`/api/files/${currentId}/shares`);
    const list = document.getElementById("shareList");
    list.textContent = "";
    shares.forEach(s => {
        const line = document.createElement("div");
        line.textContent = `${s.email} | ${s.permission} | expiry: ${formatDate(s.expires)} `;
        addButton(line, "Remove", async () => {
            await api(`/api/shares/${s.id}`, { method: "DELETE" });
            loadShares();
        });
        list.appendChild(line);
    });
}

function openShare(file) {
    currentId = file.id;
    document.getElementById("shareForm").reset();
    document.getElementById("shareName").textContent = file.name;
    shareMessage.textContent = "";
    loadShares();
    dialog.showModal();
}

document.getElementById("shareForm").addEventListener("submit", async e => {
    e.preventDefault();
    try {
        await api(`/api/files/${currentId}/share`, {
            method: "POST",
            body: {
                email: document.getElementById("shareEmail").value,
                permission: document.getElementById("sharePermission").value,
                days: document.getElementById("shareDays").value
            }
        });
        shareMessage.textContent = "Shared!";
        loadShares();
    } catch (err) {
        shareMessage.textContent = err.message;
    }
});
document.getElementById("shareClose").onclick = () => dialog.close();

filterRows(search, fileList);
loadFiles();
