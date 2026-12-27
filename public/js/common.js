async function api(url, options = {}) {
    if (options.body && !(options.body instanceof FormData)) {
        options.headers = { "Content-Type": "application/json" };
        options.body = JSON.stringify(options.body);
    }
    const res = await fetch(url, options);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && url !== "/api/login") location.href = "login.html";
    if (!res.ok) throw new Error(data.message || "Something went wrong");
    return data;
}

const formatSize = bytes => bytes < 1024 ? bytes + " B"
    : bytes < 1048576 ? (bytes / 1024).toFixed(1) + " KB"
    : (bytes / 1048576).toFixed(2) + " MB";

const formatDate = value => value ? new Date(value).toLocaleDateString("en-IN") : "Never";

// textContent use panrom, so file name-la HTML irundhalum run aagadhu
function addRow(tbody, values) {
    const tr = tbody.insertRow();
    values.forEach(v => tr.insertCell().textContent = v);
    return tr.insertCell();
}

function addButton(parent, text, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.onclick = onClick;
    parent.appendChild(button);
}

function filterRows(input, tbody) {
    input.addEventListener("input", () => {
        const q = input.value.toLowerCase();
        for (const tr of tbody.rows)
            tr.hidden = !tr.cells[0].textContent.toLowerCase().includes(q);
    });
}

const profile = document.querySelector(".profile");
if (profile) {
    api("/api/me").then(({ user }) => profile.lastChild.textContent = " " + user.name);
    document.querySelector('.sidebar a[href="login.html"]').addEventListener("click", async e => {
        e.preventDefault();
        await api("/api/logout", { method: "POST" });
        location.href = "login.html";
    });
}
