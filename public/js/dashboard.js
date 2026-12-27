(async () => {
    const [files, shared] = await Promise.all([api("/api/files"), api("/api/shared")]);
    document.getElementById("totalFiles").textContent = files.length;
    document.getElementById("sharedCount").textContent = shared.filter(s => !s.expired).length;
    document.getElementById("storageUsed").textContent =
        formatSize(files.reduce((sum, f) => sum + Number(f.size), 0));
    if (files.length) {
        const list = document.getElementById("recentFiles");
        list.textContent = "";
        files.slice(0, 5).forEach(f => {
            const line = document.createElement("div");
            line.textContent = `${f.name} (${formatSize(f.size)}, ${formatDate(f.date)})`;
            list.appendChild(line);
        });
    }
})();
